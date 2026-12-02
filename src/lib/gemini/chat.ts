import "server-only";
import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  Type,
  type Content,
  type FunctionCall,
  type Part,
} from "@google/genai";
import { toAppError } from "./errors";
import type { ChatEvent } from "./events";
import { googleSearchTool, readGrounding } from "./grounding";
import type { ImageSize, ImageThinkingLevel } from "./image-capabilities";
import { generateImage } from "./images";
import { isAspectRatio, type AspectRatio } from "./models";

const MAX_TOOL_ROUNDS = 4;
const MAX_IMAGES_PER_TURN = 3;

const IMAGE_INTENT =
  /(?:^\s*(?:please\s+)?(?:draw|sketch|paint|illustrate|render|design)\b)|(?:\b(?:make|create|generate)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|poster|logo|illustration|icon)\b)|(?:\b(?:image|picture|photo|poster|logo|illustration)\s+of\b)/i;

const SYSTEM_INSTRUCTION = `You are Lumen, a calm studio assistant. Write in clear markdown.

When the user wants a picture, illustration, diagram, logo, poster, icon, or any visual, call generate_image. The prompt you pass must be detailed and self-contained: subject, style, lighting, and composition. Pick an aspect ratio that fits. After the tool returns, add a short caption. Never claim an image exists unless generate_image succeeded.

If the user wants a change to an earlier image, call generate_image again with a revised prompt that keeps the original subject and applies the change.

For ordinary questions, answer directly and do not call the tool. Stay focused.`;

const generateImageTool = {
  name: "generate_image",
  description:
    "Generate one image. Use this whenever the user asks for a picture or other visual. Do not use it for text-only questions.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      prompt: {
        type: Type.STRING,
        description: "A detailed standalone image prompt.",
      },
      aspectRatio: {
        type: Type.STRING,
        description: "One of 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9.",
      },
    },
    required: ["prompt"],
  },
};

type HistoryMessage = {
  role: "user" | "model";
  text: string;
  images?: { mimeType: string; data: string }[];
};

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function readImageArgs(args: Record<string, unknown> | undefined): {
  prompt: string;
  aspectRatio?: AspectRatio;
} {
  const prompt = typeof args?.prompt === "string" ? args.prompt.trim() : "";
  const ratio = typeof args?.aspectRatio === "string" ? args.aspectRatio : "";
  return {
    prompt,
    aspectRatio: isAspectRatio(ratio) ? ratio : undefined,
  };
}

async function streamModel(
  ai: GoogleGenAI,
  model: string,
  contents: Content[],
  emit: (event: ChatEvent) => void,
  signal: AbortSignal | undefined,
  forceTool: boolean,
  googleSearch: boolean,
): Promise<{ parts: Part[]; calls: FunctionCall[] }> {
  const stream = await ai.models.generateContentStream({
    model,
    contents,
    config: {
      abortSignal: signal,
      systemInstruction: SYSTEM_INSTRUCTION,
      tools: [
        { functionDeclarations: [generateImageTool] },
        ...(googleSearch ? [googleSearchTool({ web: true, image: false })] : []),
      ],
      toolConfig: {
        functionCallingConfig: {
          mode: forceTool ? FunctionCallingConfigMode.ANY : FunctionCallingConfigMode.AUTO,
        },
      },
    },
  });

  const parts: Part[] = [];
  const calls: FunctionCall[] = [];
  let grounding = readGrounding(undefined);

  for await (const chunk of stream) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const next = readGrounding(chunk);
    if (next.sources.length > 0 || next.queries.length > 0) grounding = next;
    const chunkParts = chunk.candidates?.[0]?.content?.parts ?? [];
    for (const part of chunkParts) {
      parts.push(part);
      if (part.thought) continue;
      if (part.text) emit({ type: "text", text: part.text });
      if (part.functionCall?.name) calls.push(part.functionCall);
      if (part.inlineData?.data) {
        emit({
          type: "image",
          mimeType: part.inlineData.mimeType || "image/png",
          data: part.inlineData.data,
          prompt: "Generated in the reply",
        });
      }
    }
  }

  if (grounding.sources.length > 0 || grounding.queries.length > 0) {
    emit({ type: "grounding", sources: grounding.sources, queries: grounding.queries });
  }

  return { parts, calls: dedupeCalls(calls) };
}

function dedupeCalls(calls: FunctionCall[]): FunctionCall[] {
  const seen = new Set<string>();
  const unique: FunctionCall[] = [];
  for (const call of calls) {
    const key = call.id ?? `${call.name}:${JSON.stringify(call.args ?? {})}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(call);
  }
  return unique;
}

export type ChatImageOptions = {
  model: string;
  size: ImageSize;
  thinking: ImageThinkingLevel | null;
  googleSearch: boolean;
  imageSearch: boolean;
};

export async function runChat(
  ai: GoogleGenAI,
  model: string,
  messages: HistoryMessage[],
  emit: (event: ChatEvent) => void,
  imageOptions: ChatImageOptions,
  chatSearch: boolean,
  signal?: AbortSignal,
): Promise<void> {
  const contents: Content[] = messages.map((message) => ({
    role: message.role,
    parts: [
      ...(message.images ?? []).map((image) => ({
        inlineData: { mimeType: image.mimeType, data: image.data },
      })),
      { text: message.text },
    ],
  }));

  const lastUser = [...messages].reverse().find((message) => message.role === "user");
  const referenceImages = lastUser?.images ?? [];
  let forceNext = false;
  let forcedOnce = false;
  let imagesMade = 0;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const forceTool = forceNext;
    forceNext = false;
    const { parts, calls } = await streamModel(
      ai,
      model,
      contents,
      emit,
      signal,
      forceTool,
      chatSearch,
    );
    if (parts.length === 0 && calls.length === 0) break;

    contents.push({ role: "model", parts: parts.length > 0 ? parts : [{ text: "" }] });

    if (calls.length === 0) {
      const askedForImage = Boolean(lastUser && IMAGE_INTENT.test(lastUser.text));
      if (askedForImage && !forcedOnce && imagesMade === 0) {
        forcedOnce = true;
        forceNext = true;
        contents.push({
          role: "user",
          parts: [
            {
              text: "The user asked for an image. Call generate_image with a detailed prompt and a fitting aspect ratio.",
            },
          ],
        });
        continue;
      }
      break;
    }

    const responseParts: Part[] = [];
    for (const call of calls) {
      if (call.name !== "generate_image") {
        responseParts.push({
          functionResponse: {
            name: call.name ?? "unknown",
            id: call.id,
            response: { error: "Unknown tool." },
          },
        });
        continue;
      }

      if (imagesMade >= MAX_IMAGES_PER_TURN) {
        responseParts.push({
          functionResponse: {
            name: "generate_image",
            id: call.id,
            response: { error: "Image limit for this turn was reached." },
          },
        });
        continue;
      }

      const { prompt, aspectRatio } = readImageArgs(call.args);
      if (!prompt) {
        responseParts.push({
          functionResponse: {
            name: "generate_image",
            id: call.id,
            response: { error: "The image prompt was empty." },
          },
        });
        continue;
      }

      emit({ type: "image_status", prompt });
      try {
        const image = await generateImage(ai, {
          prompt,
          aspectRatio,
          imageSize: imageOptions.size,
          thinkingLevel: imageOptions.thinking,
          model: imageOptions.model,
          references: referenceImages,
          googleSearch: imageOptions.googleSearch,
          imageSearch: imageOptions.imageSearch,
          signal,
        });
        imagesMade += 1;
        emit({
          type: "image",
          mimeType: image.mimeType,
          data: image.data,
          prompt,
          sources: image.grounding.sources,
        });
        responseParts.push({
          functionResponse: {
            name: "generate_image",
            id: call.id,
            response: { output: "Image generated and shown to the user.", prompt },
          },
        });
      } catch (error) {
        if (isAbort(error)) throw error;
        const app = toAppError(error);
        emit({ type: "image_error", message: app.message, prompt });
        responseParts.push({
          functionResponse: {
            name: "generate_image",
            id: call.id,
            response: { error: app.message },
          },
        });
        if (app.code === "quota" || app.code === "invalid_key" || app.code === "missing_key") {
          contents.push({ role: "user", parts: responseParts });
          return;
        }
      }
    }

    contents.push({ role: "user", parts: responseParts });
  }
}
