import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { runChat } from "@/lib/gemini/chat";
import { AppError, toAppError } from "@/lib/gemini/errors";
import type { ChatEvent } from "@/lib/gemini/events";
import { keyFromRequest, mockEnabled, textModel, imageModel } from "@/lib/gemini/env";
import {
  IMAGE_SIZES,
  THINKING_LEVELS,
  textModelSupportsGoogleSearch,
  validateImageRequest,
} from "@/lib/gemini/image-capabilities";
import { resolveChatModel } from "@/lib/gemini/list-models";
import { mockChat } from "@/lib/gemini/mock";

export const maxDuration = 60;

const referenceSchema = z.object({
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  data: z.string().min(1).max(1_500_000),
});

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().max(12000),
        images: z.array(referenceSchema).max(4).optional(),
      }),
    )
    .min(1)
    .max(40),
  model: z.string().min(1).max(80).optional(),
  googleSearch: z.boolean().optional(),
  imageModel: z.string().min(1).max(80).optional(),
  imageSize: z.enum(IMAGE_SIZES).optional(),
  thinkingLevel: z.enum(THINKING_LEVELS).nullable().optional(),
  imageGoogleSearch: z.boolean().optional(),
  imageImageSearch: z.boolean().optional(),
});

function sse(event: ChatEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(request: Request) {
  const encoder = new TextEncoder();
  let apiKey = "";

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => {
        controller.enqueue(encoder.encode(sse(event)));
      };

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

        const messages = parsed.data.messages.map((message) => ({
          role: message.role,
          text: message.text.trim() || (message.images?.length ? "Use the attached reference images." : ""),
          images: message.role === "user" ? (message.images ?? []) : [],
        }));
        if (messages.some((message) => message.text.length === 0)) {
          throw new AppError("bad_request", 400, "Messages cannot be empty.");
        }
        if (messages[messages.length - 1]?.role !== "user") {
          throw new AppError("bad_request", 400, "The latest message must be from you.");
        }

        if (mockEnabled()) {
          const model = await resolveChatModel(parsed.data.model, textModel(), null);
          await mockChat(messages, send, model, Boolean(parsed.data.googleSearch));
        } else {
          const decision = keyFromRequest(request);
          if (!decision.ok) throw decision.error;
          apiKey = decision.apiKey;
          const ai = new GoogleGenAI({ apiKey });
          const model = await resolveChatModel(parsed.data.model, textModel(), ai, apiKey);
          if (parsed.data.googleSearch && !textModelSupportsGoogleSearch(model)) {
            throw new AppError("bad_request", 400, "That chat model does not support Google Search grounding.");
          }
          let imageSettings;
          try {
            imageSettings = validateImageRequest(
              {
                model: parsed.data.imageModel,
                size: parsed.data.imageSize,
                thinking: parsed.data.thinkingLevel,
                googleSearch: parsed.data.imageGoogleSearch,
                imageSearch: parsed.data.imageImageSearch,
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
          await runChat(
            ai,
            model,
            messages,
            send,
            {
              model: imageSettings.model,
              size: imageSettings.size,
              thinking: imageSettings.thinking,
              googleSearch: imageSettings.googleSearch,
              imageSearch: imageSettings.imageSearch,
            },
            Boolean(parsed.data.googleSearch),
            request.signal,
          );
        }

        send({ type: "done" });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        const app = toAppError(error, apiKey ? [apiKey] : []);
        console.error("chat route failed", { code: app.code, status: app.status });
        send({ type: "error", code: app.code, message: app.message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
