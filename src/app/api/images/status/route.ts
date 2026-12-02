import { z } from "zod";
import { readSeedreamJob } from "@/lib/atlascloud/client";
import { atlascloudKeyFromRequest, atlascloudMockEnabled } from "@/lib/atlascloud/env";
import { SEEDREAM_OUTPUT_FORMATS } from "@/lib/atlascloud/seedream";
import { AppError, errorBody, toAppError } from "@/lib/gemini/errors";
import { mockImages } from "@/lib/gemini/mock";
import { MAX_IMAGE_COUNT } from "@/lib/gemini/models";

/**
 * One status check for a batch of Seedream jobs. Each call is short by design:
 * the browser comes back every couple of seconds until every job settles.
 */
export const maxDuration = 60;

const jobSchema = z.object({
  id: z.string().min(1).max(200),
  prompt: z.string().min(1).max(8000),
});

const bodySchema = z.object({
  provider: z.literal("atlascloud").optional(),
  outputFormat: z.enum(SEEDREAM_OUTPUT_FORMATS).optional(),
  jobs: z.array(jobSchema).min(1).max(MAX_IMAGE_COUNT),
});

const FATAL_CODES = new Set([
  "invalid_key",
  "missing_key",
  "user_key_required",
  "invalid_user_key",
  "quota",
]);

export async function POST(request: Request) {
  let apiKey = "";
  try {
    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      throw new AppError("bad_request", 400, "The request body must be JSON.");
    }

    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError(
        "bad_request",
        400,
        parsed.error.issues[0]?.message ?? "Invalid request.",
      );
    }

    const jobs = parsed.data.jobs;
    const outputFormat = parsed.data.outputFormat ?? "jpeg";

    if (atlascloudMockEnabled()) {
      const images = mockImages(jobs.map((job) => job.prompt));
      return Response.json({
        jobs: jobs.map((job, index) => ({
          id: job.id,
          prompt: job.prompt,
          status: "completed",
          image: {
            mimeType: images[index]?.mimeType ?? "image/png",
            data: images[index]?.data ?? "",
            prompt: job.prompt,
          },
        })),
      });
    }

    const decision = atlascloudKeyFromRequest(request);
    if (!decision.ok) throw decision.error;
    apiKey = decision.apiKey;
    const key = decision.apiKey;

    const results = await Promise.all(
      jobs.map(async (job) => {
        try {
          const state = await readSeedreamJob({
            apiKey: key,
            id: job.id,
            outputFormat,
            signal: request.signal,
          });
          if (state.status === "completed") {
            return {
              id: job.id,
              prompt: job.prompt,
              status: "completed" as const,
              image: { ...state.image, prompt: job.prompt },
            };
          }
          if (state.status === "failed") {
            return {
              id: job.id,
              prompt: job.prompt,
              status: "failed" as const,
              error: state.error.message,
            };
          }
          return { id: job.id, prompt: job.prompt, status: "pending" as const };
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") throw error;
          const app = toAppError(error, [key]);
          // A bad key or exhausted quota ends the whole batch, not one variation.
          if (FATAL_CODES.has(app.code)) throw app;
          return {
            id: job.id,
            prompt: job.prompt,
            status: "failed" as const,
            error: app.message,
          };
        }
      }),
    );

    return Response.json({ jobs: results });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    const app = toAppError(error, apiKey ? [apiKey] : []);
    console.error("status route failed", { code: app.code, status: app.status });
    return Response.json(errorBody(app), { status: app.status });
  }
}
