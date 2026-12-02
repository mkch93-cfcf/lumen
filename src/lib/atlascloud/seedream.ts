/**
 * AtlasCloud · ByteDance Seedream v5.0 Pro Edit.
 *
 * Wire values checked against the AtlasCloud model reference:
 * https://api.atlascloud.ai/api/v1/model/generateImage
 *
 * This model edits images: `images` is required with at least one item, so the
 * app refuses to call it without a reference image. Sizes are fixed presets in
 * `WIDTH*HEIGHT` pixels, unlike Gemini's named resolutions, so each preset
 * carries its approximate aspect ratio for the picker.
 */

export const SEEDREAM_EDIT_MODEL = "bytedance/seedream-v5.0-pro/edit";

/** The edit endpoint requires at least one input image. */
export const SEEDREAM_MIN_REFERENCES = 1;
/** AtlasCloud accepts up to 10 references; the app caps uploads at 4. */
export const SEEDREAM_MAX_REFERENCES = 10;

export const SEEDREAM_THINKING = ["enabled", "disabled"] as const;
export type SeedreamThinking = (typeof SEEDREAM_THINKING)[number];

export const SEEDREAM_PROMPT_MODES = ["standard", "fast"] as const;
export type SeedreamPromptMode = (typeof SEEDREAM_PROMPT_MODES)[number];

export const SEEDREAM_OUTPUT_FORMATS = ["jpeg", "png"] as const;
export type SeedreamOutputFormat = (typeof SEEDREAM_OUTPUT_FORMATS)[number];

export const SEEDREAM_TIERS = ["2K", "1.5K"] as const;
export type SeedreamTier = (typeof SEEDREAM_TIERS)[number];

/** AtlasCloud bills <= 2.61M output pixels at the 1.5K tier, larger sizes at 2K. */
const TWO_K_MIN_PIXELS = 2_610_000;

export type SeedreamSize = {
  /** Wire value, `WIDTH*HEIGHT`. */
  value: string;
  width: number;
  height: number;
  /** Approximate aspect ratio, for display only. */
  ratio: string;
  megapixels: number;
  tier: SeedreamTier;
};

const SIZE_DEFS: readonly { value: string; ratio: string }[] = [
  { value: "2048*2048", ratio: "1:1" },
  { value: "2368*1776", ratio: "4:3" },
  { value: "1776*2368", ratio: "3:4" },
  { value: "2816*1584", ratio: "16:9" },
  { value: "1584*2816", ratio: "9:16" },
  { value: "2496*1664", ratio: "3:2" },
  { value: "1664*2496", ratio: "2:3" },
  { value: "3136*1344", ratio: "21:9" },
  { value: "1024*1024", ratio: "1:1" },
  { value: "1536*1536", ratio: "1:1" },
  { value: "1776*1328", ratio: "4:3" },
  { value: "1328*1776", ratio: "3:4" },
  { value: "2048*1152", ratio: "16:9" },
  { value: "1152*2048", ratio: "9:16" },
];

function buildSize(def: { value: string; ratio: string }): SeedreamSize {
  const [width = 0, height = 0] = def.value.split("*").map((part) => Number(part));
  const pixels = width * height;
  return {
    value: def.value,
    width,
    height,
    ratio: def.ratio,
    megapixels: Math.round((pixels / 1_000_000) * 100) / 100,
    tier: pixels <= TWO_K_MIN_PIXELS ? "1.5K" : "2K",
  };
}

export const SEEDREAM_SIZES: readonly SeedreamSize[] = SIZE_DEFS.map(buildSize);

export const SEEDREAM_SIZE_GROUPS: readonly { tier: SeedreamTier; sizes: readonly SeedreamSize[] }[] =
  SEEDREAM_TIERS.map((tier) => ({
    tier,
    sizes: SEEDREAM_SIZES.filter((size) => size.tier === tier),
  }));

export const DEFAULT_SEEDREAM_SIZE = "2048*2048";

export type SeedreamRequest = {
  size: string;
  thinking: SeedreamThinking;
  promptOptimizationMode: SeedreamPromptMode;
  outputFormat: SeedreamOutputFormat;
};

export const DEFAULT_SEEDREAM_REQUEST: SeedreamRequest = {
  size: DEFAULT_SEEDREAM_SIZE,
  thinking: "enabled",
  promptOptimizationMode: "standard",
  outputFormat: "jpeg",
};

export function seedreamSize(value: string | undefined): SeedreamSize | undefined {
  if (!value) return undefined;
  return SEEDREAM_SIZES.find((size) => size.value === value);
}

/** `1:1 · 2048 × 2048` — the ratio is approximate, the pixels are exact. */
export function seedreamSizeLabel(size: SeedreamSize): string {
  return `${size.ratio} · ${size.width} × ${size.height}`;
}

/** Only the first string is treated as a size id; the guide lists exactly these presets. */
function normalizeSize(value: string | undefined, fallback = DEFAULT_SEEDREAM_SIZE): string {
  return seedreamSize(value)?.value ?? seedreamSize(fallback)?.value ?? DEFAULT_SEEDREAM_SIZE;
}

function includes<T extends string>(options: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

export function coerceSeedreamRequest(input: Partial<SeedreamRequest> | null | undefined): SeedreamRequest {
  const record = input ?? {};
  return {
    size: normalizeSize(record.size),
    thinking: includes(SEEDREAM_THINKING, record.thinking) ? record.thinking : "enabled",
    promptOptimizationMode: includes(SEEDREAM_PROMPT_MODES, record.promptOptimizationMode)
      ? record.promptOptimizationMode
      : "standard",
    outputFormat: includes(SEEDREAM_OUTPUT_FORMATS, record.outputFormat)
      ? record.outputFormat
      : "jpeg",
  };
}

/**
 * Returns a user-facing reason when the request cannot be sent, or null.
 * The edit endpoint rejects a call without an input image, so that case is
 * caught before a network round trip.
 */
export function seedreamReferenceError(referenceCount: number): string | null {
  if (referenceCount < SEEDREAM_MIN_REFERENCES) {
    return "Seedream edits an image you supply. Attach at least one reference image.";
  }
  if (referenceCount > SEEDREAM_MAX_REFERENCES) {
    return `Attach up to ${SEEDREAM_MAX_REFERENCES} reference images.`;
  }
  return null;
}

/** Validates a request; throws a message the route can surface as a 400. */
export function validateSeedreamRequest(
  input: Partial<SeedreamRequest> | null | undefined,
  options: { referenceCount: number },
): SeedreamRequest {
  const record = input ?? {};

  const referenceError = seedreamReferenceError(options.referenceCount);
  if (referenceError) throw new Error(referenceError);

  if (record.size && !seedreamSize(record.size)) {
    throw new Error("Pick one of the listed Seedream sizes.");
  }
  if (record.thinking && !includes(SEEDREAM_THINKING, record.thinking)) {
    throw new Error("Thinking must be enabled or disabled.");
  }
  if (record.promptOptimizationMode && !includes(SEEDREAM_PROMPT_MODES, record.promptOptimizationMode)) {
    throw new Error("Prompt optimization must be standard or fast.");
  }
  if (record.outputFormat && !includes(SEEDREAM_OUTPUT_FORMATS, record.outputFormat)) {
    throw new Error("Seedream output must be JPEG or PNG.");
  }

  return coerceSeedreamRequest(record);
}
