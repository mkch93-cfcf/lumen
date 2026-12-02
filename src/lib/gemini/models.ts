/**
 * Model ids verified against the Gemini API model docs
 * (https://ai.google.dev/gemini-api/docs/models) and the image generation guide
 * (https://ai.google.dev/gemini-api/docs/image-generation).
 *
 * Chat uses Gemini 4 Hydrogen: function calling is supported, native image
 * output is not. Pictures are produced by a generate_image tool that calls
 * Nano Banana 2.1 (`gemini-nano-banana-2.1`), the current primary image model.
 * `gemini-2.5-flash-image` is the legacy Nano Banana model. Imagen is shut down.
 */
export const DEFAULT_TEXT_MODEL = "gemini-4-hydrogen";
export const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-2.1";

export const ASPECT_RATIOS = [
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
  "21:9",
] as const;

export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export const MAX_IMAGE_COUNT = 4;

export function isAspectRatio(value: string): value is AspectRatio {
  return (ASPECT_RATIOS as readonly string[]).includes(value);
}
