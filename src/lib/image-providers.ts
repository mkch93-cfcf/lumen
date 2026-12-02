export const IMAGE_PROVIDERS = [
  {
    id: "gemini",
    label: "Gemini",
    detail: "Uses your Google AI Studio key.",
  },
  {
    id: "atlascloud",
    label: "AtlasCloud",
    detail: "Seedream v5.0 Pro Edit, using your AtlasCloud key.",
  },
] as const;

export type ImageProviderId = (typeof IMAGE_PROVIDERS)[number]["id"];

/** Every selectable provider, ready to pass to a `providers` prop. */
export const IMAGE_PROVIDER_IDS: readonly ImageProviderId[] = IMAGE_PROVIDERS.map(
  (provider) => provider.id,
);

export function isImageProviderId(value: unknown): value is ImageProviderId {
  return IMAGE_PROVIDERS.some((provider) => provider.id === value);
}

export function imageProviderLabel(id: ImageProviderId): string {
  return IMAGE_PROVIDERS.find((provider) => provider.id === id)?.label ?? id;
}
