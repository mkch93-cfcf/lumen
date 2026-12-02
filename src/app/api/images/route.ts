import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { AppError, errorBody, toAppError } from "@/lib/gemini/errors";
import { keyFromRequest, mockEnabled, imageModel } from "@/lib/gemini/env";
import { generateImage, type ReferenceImage } from "@/lib/gemini/images";
import {
  IMAGE_SIZES,
  THINKING_LEVELS,
  validateImageRequest,
} from "@/lib/gemini/image-capabilities";
import { mockImages } from "@/lib/gemini/mock";
import { ASPECT_RATIOS, MAX_IMAGE_COUNT } from "@/lib/gemini/models";

export const maxDuration = 60;

const referenceSchema = z.object({
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  data: z.string().min(1).max(1_500_000),
});

const bodySchema = z.object({
  prompt: z.string().min(1).max(8000).optional(),
  prompts: z.array(z.string().min(1).max(8000)).min(1).max(MAX_IMAGE_COUNT).optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  count: z.number().int().min(1).max(MAX_IMAGE_COUNT).optional(),
  imageModel: z.string().min(1).max(80).optional(),
  imageSize: z.enum(IMAGE_SIZES).optional(),
  thinkingLevel: z.enum(THINKING_LEVELS).nullable().optional(),
  googleSearch: z.boolean().optional(),
  imageSearch: z.boolean().optional(),
  references: z.array(referenceSchema).max(4).optional(),
});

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

    const prompts = (parsed.data.prompts ?? (parsed.data.prompt ? [parsed.data.prompt] : []))
      .map((prompt) => prompt.trim())
      .filter(Boolean);
    const count = parsed.data.prompts ? prompts.length : (parsed.data.count ?? 1);
    const jobs = parsed.data.prompts
      ? prompts
      : Array.from({ length: count }, () => prompts[0] ?? "");
    if (jobs.length === 0 || jobs.some((prompt) => !prompt)) {
      throw new AppError("bad_request", 400, "Enter a prompt.");
    }
    if (jobs.length > MAX_IMAGE_COUNT) {
      throw new AppError("bad_request", 400, `Generate up to ${MAX_IMAGE_COUNT} images at a time.`);
    }

    let settings;
    try {
      settings = validateImageRequest(
        {
          model: parsed.data.imageModel,
          size: parsed.data.imageSize,
          thinking: parsed.data.thinkingLevel,
          googleSearch: parsed.data.googleSearch,
          imageSearch: parsed.data.imageSearch,
        },
        imageModel(),
      );
    } catch (error) {
      throw new AppError(
        "bad_request",
        400,
        error instanceof Error ? error.message : "Those image settings are not supported.",
      );
    }

    const references: ReferenceImage[] = parsed.data.references ?? [];
    const aspectRatio = parsed.data.aspectRatio;

    if (mockEnabled()) {
      return Response.json({
        images: mockImages(jobs, {
          googleSearch: settings.googleSearch,
          imageSearch: settings.imageSearch,
          references: references.length,
        }),
      });
    }

    const decision = keyFromRequest(request);
    if (!decision.ok) throw decision.error;
    apiKey = decision.apiKey;
    const ai = new GoogleGenAI({ apiKey });

    const settled = await Promise.all(
      jobs.map((prompt) =>
        generateImage(ai, {
          prompt,
          aspectRatio,
          imageSize: settings.size,
          thinkingLevel: settings.thinking,
          model: settings.model,
          references,
          googleSearch: settings.googleSearch,
          imageSearch: settings.imageSearch,
          signal: request.signal,
        }).then(
          (image) => ({ ok: true as const, image, prompt }),
          (error: unknown) => ({ ok: false as const, error }),
        ),
      ),
    );

    const images = settled.flatMap((result) =>
      result.ok
        ? [
            {
              mimeType: result.image.mimeType,
              data: result.image.data,
              prompt: result.prompt,
              sources: result.image.grounding.sources,
              queries: result.image.grounding.queries,
            },
          ]
        : [],
    );
    if (images.length === 0) {
      const first = settled.find((result) => !result.ok);
      throw first && !first.ok ? first.error : new AppError("empty", 502);
    }

    const failed = settled.length - images.length;
    return Response.json({
      images,
      notice:
        failed > 0
          ? `${failed} of ${settled.length} variations failed. The rest are shown below.`
          : undefined,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    const app = toAppError(error, apiKey ? [apiKey] : []);
    console.error("image route failed", { code: app.code, status: app.status });
    return Response.json(errorBody(app), { status: app.status });
  }
}
