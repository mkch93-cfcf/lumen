import "server-only";
import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import { AppError, toAppError } from "./errors";
import { imageModel } from "./env";
import { googleSearchTool, readGrounding, type GroundingInfo } from "./grounding";
import type { ImageSize, ImageThinkingLevel } from "./image-capabilities";
import type { AspectRatio } from "./models";

const BLOCKED = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "IMAGE_SAFETY",
  "BLOCKLIST",
  "SPII",
]);

const THINKING: Record<ImageThinkingLevel, ThinkingLevel> = {
  MINIMAL: ThinkingLevel.MINIMAL,
  MEDIUM: ThinkingLevel.MEDIUM,
  HIGH: ThinkingLevel.HIGH,
};

export type ReferenceImage = {
  mimeType: string;
  data: string;
};

function blocked(response: GenerateContentResponse): boolean {
  const promptBlock = response.promptFeedback?.blockReason;
  if (promptBlock) return true;
  const reason = response.candidates?.[0]?.finishReason;
  return Boolean(reason && BLOCKED.has(String(reason)));
}

export async function generateImage(
  ai: GoogleGenAI,
  options: {
    prompt: string;
    aspectRatio?: AspectRatio;
    imageSize: ImageSize;
    thinkingLevel: ImageThinkingLevel | null;
    model?: string;
    references?: ReferenceImage[];
    googleSearch?: boolean;
    imageSearch?: boolean;
    signal?: AbortSignal;
  },
): Promise<{ mimeType: string; data: string; text: string; grounding: GroundingInfo }> {
  const trimmed = options.prompt.trim();
  if (!trimmed) throw new AppError("bad_request", 400, "Enter a prompt.");

  const references = options.references ?? [];
  let response: GenerateContentResponse;
  try {
    response = await ai.models.generateContent({
      model: options.model || imageModel(),
      contents: [
        {
          role: "user",
          parts: [
            ...references.map((image) => ({
              inlineData: { mimeType: image.mimeType, data: image.data },
            })),
            { text: trimmed },
          ],
        },
      ],
      config: {
        abortSignal: options.signal,
        responseModalities: ["TEXT", "IMAGE"],
        imageConfig: {
          aspectRatio: options.aspectRatio ?? "1:1",
          imageSize: options.imageSize,
        },
        ...(options.thinkingLevel
          ? { thinkingConfig: { thinkingLevel: THINKING[options.thinkingLevel] } }
          : {}),
        ...(options.googleSearch || options.imageSearch
          ? {
              tools: [
                googleSearchTool({
                  web: Boolean(options.googleSearch),
                  image: Boolean(options.imageSearch),
                }),
              ],
            }
          : {}),
      },
    });
  } catch (error) {
    throw toAppError(error);
  }

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  let text = "";
  let image: { mimeType: string; data: string } | null = null;
  for (const part of parts) {
    if (part.thought) continue;
    if (part.text) text += part.text;
    if (!image && part.inlineData?.data) {
      image = {
        mimeType: part.inlineData.mimeType || "image/png",
        data: part.inlineData.data,
      };
    }
  }

  if (!image && blocked(response)) throw new AppError("safety", 400);
  if (!image) throw new AppError("empty", 502, text.trim() || undefined);
  return { ...image, text: text.trim(), grounding: readGrounding(response) };
}
