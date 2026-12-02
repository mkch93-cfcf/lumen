import "server-only";
import { AppError, toAppError } from "../gemini/errors";
import type { SeedreamOutputFormat, SeedreamRequest } from "./seedream";

const BASE_URL = "https://api.atlascloud.ai/api/v1";
const MAX_ERROR_LENGTH = 500;

const COMPLETED = new Set(["completed", "succeeded", "success"]);
const FAILED = new Set(["failed", "error", "canceled", "cancelled"]);
/** Errors worth giving up on: no amount of polling will fix a bad key or no quota. */
const FATAL_CODES = new Set(["invalid_key", "missing_key", "user_key_required", "invalid_user_key", "quota"]);

export type SeedreamReference = {
  mimeType: string;
  data: string;
};

type Prediction = {
  id?: unknown;
  status?: unknown;
  outputs?: unknown;
  error?: unknown;
};

function readJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function readPrediction(payload: unknown): Prediction {
  if (typeof payload !== "object" || payload === null) return {};
  const data = (payload as { data?: unknown }).data;
  if (typeof data === "object" && data !== null) return data as Prediction;
  return payload as Prediction;
}

function readOutputs(prediction: Prediction): string[] {
  if (!Array.isArray(prediction.outputs)) return [];
  return prediction.outputs.filter(
    (item): item is string => typeof item === "string" && item.length > 0,
  );
}

function readStatus(prediction: Prediction): string {
  return typeof prediction.status === "string" ? prediction.status.toLowerCase() : "";
}

function readErrorText(prediction: Prediction): string {
  const error = prediction.error;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

function mimeFor(format: SeedreamOutputFormat): string {
  return format === "png" ? "image/png" : "image/jpeg";
}

/**
 * AtlasCloud errors are mapped through the shared error table so the browser
 * sees the same fixed wording Gemini errors get. The key is scrubbed either way.
 */
function atlasFailure(status: number, body: string, apiKey: string): AppError {
  const reason = body.trim().slice(0, MAX_ERROR_LENGTH) || `AtlasCloud returned ${status}.`;
  return toAppError(Object.assign(new Error(reason), { status }), [apiKey]);
}

/** Starts one prediction. Returns as soon as AtlasCloud has queued it. */
export async function submitSeedreamJob(options: {
  apiKey: string;
  model: string;
  prompt: string;
  references: SeedreamReference[];
  settings: SeedreamRequest;
  signal?: AbortSignal;
}): Promise<string> {
  const prompt = options.prompt.trim();
  if (!prompt) throw new AppError("bad_request", 400, "Enter a prompt.");
  if (options.references.length === 0) {
    throw new AppError(
      "bad_request",
      400,
      "Seedream edits an image you supply. Attach at least one reference image.",
    );
  }

  const body = {
    model: options.model,
    prompt,
    // AtlasCloud accepts data URIs directly, so nothing is uploaded separately.
    images: options.references.map((image) => `data:${image.mimeType};base64,${image.data}`),
    size: options.settings.size,
    output_format: options.settings.outputFormat,
    background: "opaque",
    thinking: options.settings.thinking,
    prompt_optimization_mode: options.settings.promptOptimizationMode,
  };

  try {
    const response = await fetch(`${BASE_URL}/model/generateImage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });

    const text = await response.text();
    if (!response.ok) throw atlasFailure(response.status, text, options.apiKey);

    const id = readPrediction(readJson(text)).id;
    if (typeof id !== "string" || !id) {
      throw new AppError("upstream", 502, "AtlasCloud accepted the request but returned no job id.");
    }
    return id;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw toAppError(error, [options.apiKey]);
  }
}

export type SeedreamJobRead =
  | { status: "pending" }
  | { status: "completed"; image: { mimeType: string; data: string } }
  | { status: "failed"; error: AppError };

/**
 * One status check. Never waits: a pending answer means "ask again later".
 * Transport hiccups come back as `pending` so the next poll can retry; only
 * errors that polling cannot fix are raised.
 */
export async function readSeedreamJob(options: {
  apiKey: string;
  id: string;
  outputFormat: SeedreamOutputFormat;
  signal?: AbortSignal;
}): Promise<SeedreamJobRead> {
  const url = `${BASE_URL}/model/prediction/${encodeURIComponent(options.id)}`;

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${options.apiKey}` },
      signal: options.signal,
      cache: "no-store",
    });

    const text = await response.text();
    if (!response.ok) {
      if (response.status === 404 || response.status === 410) {
        return {
          status: "failed",
          error: new AppError("upstream", 502, "AtlasCloud no longer knows about that job."),
        };
      }
      throw atlasFailure(response.status, text, options.apiKey);
    }

    const prediction = readPrediction(readJson(text));
    const status = readStatus(prediction);

    if (COMPLETED.has(status)) {
      const [output] = readOutputs(prediction);
      if (!output) {
        return {
          status: "failed",
          error: new AppError("empty", 502, "AtlasCloud finished without an image. Try a different prompt."),
        };
      }
      return { status: "completed", image: await decodeOutput(output, options.outputFormat, options.signal) };
    }

    if (FAILED.has(status)) {
      const reason = readErrorText(prediction);
      const error = reason
        ? toAppError(Object.assign(new Error(reason), { status: 502 }), [options.apiKey])
        : new AppError("upstream", 502, "AtlasCloud could not finish this image. Try again.");
      return { status: "failed", error };
    }

    return { status: "pending" };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    const app = error instanceof AppError ? error : toAppError(error, [options.apiKey]);
    if (FATAL_CODES.has(app.code)) throw app;
    return { status: "pending" };
  }
}

/**
 * AtlasCloud returns a URL, which is downloaded here. A data URI or a bare
 * base64 string is also accepted in case that ever changes.
 */
async function decodeOutput(
  output: string,
  format: SeedreamOutputFormat,
  signal?: AbortSignal,
): Promise<{ mimeType: string; data: string }> {
  if (output.startsWith("data:")) {
    const comma = output.indexOf(",");
    if (comma !== -1) {
      const mimeType = output.slice(5, comma).split(";")[0] || mimeFor(format);
      return { mimeType, data: output.slice(comma + 1) };
    }
  }

  if (/^https?:\/\//i.test(output)) {
    const response = await fetch(output, { cache: "no-store", signal });
    if (!response.ok) {
      throw new AppError("upstream", 502, "AtlasCloud returned an image that could not be downloaded.");
    }
    const type = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0) {
      throw new AppError("empty", 502, "AtlasCloud returned an empty image.");
    }
    return {
      mimeType: type.startsWith("image/") ? type : mimeFor(format),
      data: buffer.toString("base64"),
    };
  }

  return { mimeType: mimeFor(format), data: output };
}
