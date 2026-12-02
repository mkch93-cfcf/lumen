import { coerceSeedreamRequest, type SeedreamRequest } from "./atlascloud/seedream";
import { coerceImageRequest, type ImageRequest } from "./gemini/image-capabilities";
import { DEFAULT_IMAGE_MODEL } from "./gemini/models";
import { isImageProviderId, type ImageProviderId } from "./image-providers";
/**
 * Image settings are kept per provider so switching providers never loses the
 * other side's choices. The selected provider decides which block is sent.
 */
export type ImageSettings = {
  provider: ImageProviderId;
  gemini: ImageRequest;
  atlascloud: SeedreamRequest;
};

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  provider: "gemini",
  gemini: coerceImageRequest({ model: DEFAULT_IMAGE_MODEL }),
  atlascloud: coerceSeedreamRequest(null),
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/** The v1 shape was a single flat ImageRequest. */
function isLegacyRequest(record: Record<string, unknown>): boolean {
  return !("gemini" in record) && ("model" in record || "size" in record || "thinking" in record);
}

export function coerceImageSettings(raw: unknown): ImageSettings {
  const record = asRecord(raw);
  if (!record) return DEFAULT_IMAGE_SETTINGS;

  const legacy = isLegacyRequest(record);
  const gemini = asRecord(record.gemini) ?? (legacy ? record : null);
  const atlascloud = asRecord(record.atlascloud);

  return {
    provider: isImageProviderId(record.provider) ? record.provider : DEFAULT_IMAGE_SETTINGS.provider,
    gemini: coerceImageRequest((gemini ?? {}) as Partial<ImageRequest>, DEFAULT_IMAGE_MODEL),
    atlascloud: coerceSeedreamRequest(atlascloud as Partial<SeedreamRequest> | null),
  };
}

export function withProvider(settings: ImageSettings, provider: ImageProviderId): ImageSettings {
  return { ...settings, provider };
}

export function patchGemini(settings: ImageSettings, patch: Partial<ImageRequest>): ImageSettings {
  return { ...settings, gemini: { ...settings.gemini, ...patch } };
}

export function patchSeedream(settings: ImageSettings, patch: Partial<SeedreamRequest>): ImageSettings {
  return { ...settings, atlascloud: { ...settings.atlascloud, ...patch } };
}
