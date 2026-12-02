import { DEFAULT_IMAGE_MODEL } from "./models";

/** Wire values for `config.imageConfig.imageSize` in `@google/genai`. */
export const IMAGE_SIZES = ["512", "1K", "2K", "4K"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

/**
 * Wire values for `config.thinkingConfig.thinkingLevel`.
 * The image docs name these minimal / medium / high. The JS SDK enum sends
 * MINIMAL, MEDIUM, and HIGH.
 */
export const THINKING_LEVELS = ["MINIMAL", "MEDIUM", "HIGH"] as const;
export type ImageThinkingLevel = (typeof THINKING_LEVELS)[number];

export type ImageModelCapability = {
  id: string;
  label: string;
  sizes: readonly ImageSize[];
  defaultSize: ImageSize;
  /** Null when the model does not accept a thinking level. */
  thinking: readonly ImageThinkingLevel[] | null;
  defaultThinking: ImageThinkingLevel | null;
  /** Grounding with Google Search (`tools: [{ googleSearch: {} }]`). */
  googleSearch: boolean;
  /** Image search inside that tool (`googleSearch.searchTypes.imageSearch`). */
  imageSearch: boolean;
};

/**
 * Capabilities checked against the image generation guide:
 * https://ai.google.dev/gemini-api/docs/image-generation
 *
 * Thinking levels: Nano Banana 2.1 supports minimal, medium, high.
 * Gemini 3.1 Flash Image and Flash Lite Image support minimal and high.
 * 512px is only on Gemini 3.1 Flash Image.
 * Google Search grounding is not supported on gemini-3.1-flash-lite-image.
 * Image search is only Nano Banana 2.1 and Gemini 3.1 Flash Image.
 */
export const IMAGE_MODELS: readonly ImageModelCapability[] = [
  {
    id: "gemini-nano-banana-2.1",
    label: "Nano Banana 2.1",
    sizes: ["1K", "2K", "4K"],
    defaultSize: "1K",
    thinking: ["MINIMAL", "MEDIUM", "HIGH"],
    defaultThinking: "MEDIUM",
    googleSearch: true,
    imageSearch: true,
  },
  {
    id: "gemini-3.1-flash-image",
    label: "Nano Banana 2",
    sizes: ["512", "1K", "2K", "4K"],
    defaultSize: "1K",
    thinking: ["MINIMAL", "HIGH"],
    defaultThinking: "MINIMAL",
    googleSearch: true,
    imageSearch: true,
  },
  {
    id: "gemini-3.1-flash-lite-image",
    label: "Nano Banana 2 Lite",
    sizes: ["1K", "2K", "4K"],
    defaultSize: "1K",
    thinking: ["MINIMAL", "HIGH"],
    defaultThinking: "MINIMAL",
    googleSearch: false,
    imageSearch: false,
  },
  {
    id: "gemini-3-pro-image",
    label: "Nano Banana Pro",
    sizes: ["1K", "2K", "4K"],
    defaultSize: "1K",
    thinking: null,
    defaultThinking: null,
    googleSearch: true,
    imageSearch: false,
  },
  {
    id: "gemini-2.5-flash-image",
    label: "Nano Banana",
    sizes: ["1K"],
    defaultSize: "1K",
    thinking: null,
    defaultThinking: null,
    googleSearch: true,
    imageSearch: false,
  },
];

export type ImageRequest = {
  model: string;
  size: ImageSize;
  thinking: ImageThinkingLevel | null;
  googleSearch: boolean;
  imageSearch: boolean;
};

export function imageModelCapability(id: string): ImageModelCapability | undefined {
  return IMAGE_MODELS.find((model) => model.id === id);
}

export function knownImageModel(id: string | undefined, fallback = DEFAULT_IMAGE_MODEL): string {
  if (id && imageModelCapability(id)) return id;
  if (imageModelCapability(fallback)) return fallback;
  return DEFAULT_IMAGE_MODEL;
}

/** Chat text models in this app can use Grounding with Google Search. Image search is image-model only. */
export function textModelSupportsGoogleSearch(id: string): boolean {
  return /^gemini-[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(id) && !/(image|live|tts|transcribe|embed|audio|banana)/.test(id);
}

export function coerceImageRequest(
  input: Partial<ImageRequest> & { model?: string },
  fallbackModel = DEFAULT_IMAGE_MODEL,
): ImageRequest {
  const model = knownImageModel(input.model, fallbackModel);
  const capability = imageModelCapability(model)!;
  const size = capability.sizes.includes(input.size as ImageSize)
    ? (input.size as ImageSize)
    : capability.defaultSize;
  const thinking =
    capability.thinking && capability.thinking.includes(input.thinking as ImageThinkingLevel)
      ? (input.thinking as ImageThinkingLevel)
      : capability.defaultThinking;
  return {
    model,
    size,
    thinking,
    googleSearch: capability.googleSearch ? Boolean(input.googleSearch) : false,
    imageSearch: capability.imageSearch ? Boolean(input.imageSearch) : false,
  };
}

export function validateImageRequest(
  input: Partial<ImageRequest> & { model?: string },
  fallbackModel = DEFAULT_IMAGE_MODEL,
): ImageRequest {
  const model = input.model?.trim() || fallbackModel;
  const capability = imageModelCapability(model);
  if (!capability) {
    throw new Error(`Unknown image model.`);
  }
  if (input.size && !capability.sizes.includes(input.size)) {
    throw new Error(`${capability.label} does not support ${input.size}.`);
  }
  if (input.thinking && !capability.thinking?.includes(input.thinking)) {
    throw new Error(`${capability.label} does not support thinking level ${input.thinking}.`);
  }
  if (input.googleSearch && !capability.googleSearch) {
    throw new Error(`${capability.label} does not support Grounding with Google Search.`);
  }
  if (input.imageSearch && !capability.imageSearch) {
    throw new Error(`${capability.label} does not support image search grounding.`);
  }
  return coerceImageRequest(input, fallbackModel);
}
