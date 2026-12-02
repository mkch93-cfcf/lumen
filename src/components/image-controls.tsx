"use client";

import { cn } from "cn";
import {
  SEEDREAM_OUTPUT_FORMATS,
  SEEDREAM_PROMPT_MODES,
  SEEDREAM_SIZE_GROUPS,
  SEEDREAM_THINKING,
  seedreamSize,
  seedreamSizeLabel,
  type SeedreamRequest,
} from "@/lib/atlascloud/seedream";
import {
  IMAGE_MODELS,
  imageModelCapability,
  type ImageRequest,
  type ImageSize,
  type ImageThinkingLevel,
} from "@/lib/gemini/image-capabilities";
import { IMAGE_PROVIDERS, type ImageProviderId } from "@/lib/image-providers";
import {
  patchGemini,
  patchSeedream,
  withProvider,
  type ImageSettings,
} from "@/lib/image-settings";

const THINKING_LABEL: Record<ImageThinkingLevel, string> = {
  MINIMAL: "Minimal",
  MEDIUM: "Medium",
  HIGH: "High",
};

const SEEDREAM_THINKING_LABEL = { enabled: "Enabled", disabled: "Disabled" } as const;
const SEEDREAM_PROMPT_MODE_LABEL = { standard: "Standard", fast: "Fast" } as const;
const SEEDREAM_FORMAT_LABEL = { jpeg: "JPEG", png: "PNG" } as const;

/** Chat still paints with Gemini, so it offers no provider switch. */
const GEMINI_ONLY: readonly ImageProviderId[] = ["gemini"];

export function ImageControls({
  settings,
  onChange,
  providers = GEMINI_ONLY,
}: {
  settings: ImageSettings;
  onChange: (next: ImageSettings) => void;
  providers?: readonly ImageProviderId[];
}) {
  const selectable = IMAGE_PROVIDERS.filter((provider) => providers.includes(provider.id));
  const active = selectable.some((provider) => provider.id === settings.provider)
    ? settings.provider
    : (selectable[0]?.id ?? "gemini");

  return (
    <div className="space-y-4">
      {selectable.length > 1 ? (
        <label className="block space-y-2">
          <span className="text-sm font-medium">Provider</span>
          <select
            value={active}
            onChange={(event) => onChange(withProvider(settings, event.target.value as ImageProviderId))}
            className="h-9 w-full max-w-xs rounded-full border border-border bg-card px-3 text-sm"
          >
            {selectable.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
          <span className="block text-xs text-muted-foreground">
            {selectable.find((provider) => provider.id === active)?.detail}
          </span>
        </label>
      ) : null}

      {active === "atlascloud" ? (
        <SeedreamControls
          settings={settings.atlascloud}
          onChange={(patch) => onChange(patchSeedream(settings, patch))}
        />
      ) : (
        <GeminiControls
          settings={settings.gemini}
          onChange={(patch) => onChange(patchGemini(settings, patch))}
        />
      )}
    </div>
  );
}

function GeminiControls({
  settings,
  onChange,
}: {
  settings: ImageRequest;
  onChange: (patch: Partial<ImageRequest>) => void;
}) {
  const capability = imageModelCapability(settings.model) ?? IMAGE_MODELS[0];

  return (
    <div className="space-y-4">
      <label className="block space-y-2">
        <span className="text-sm font-medium">Image model</span>
        <select
          value={settings.model}
          onChange={(event) => onChange({ model: event.target.value })}
          className="h-9 w-full max-w-xs rounded-full border border-border bg-card px-3 text-sm"
        >
          {IMAGE_MODELS.map((model) => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Resolution</legend>
        <div className="flex flex-wrap gap-1.5">
          {capability.sizes.map((size) => (
            <Choice
              key={size}
              pressed={settings.size === size}
              onClick={() => onChange({ size: size as ImageSize })}
            >
              {size}
            </Choice>
          ))}
        </div>
      </fieldset>
      {capability.thinking ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Thinking</legend>
          <div className="flex flex-wrap gap-1.5">
            {capability.thinking.map((level) => (
              <Choice
                key={level}
                pressed={settings.thinking === level}
                onClick={() => onChange({ thinking: level })}
              >
                {THINKING_LABEL[level]}
              </Choice>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="text-xs text-muted-foreground">This image model does not take a thinking level.</p>
      )}
      <div className="flex flex-wrap gap-4">
        <Toggle
          label="Google Search"
          checked={settings.googleSearch}
          disabled={!capability.googleSearch}
          hint={capability.googleSearch ? undefined : "Not supported by this image model"}
          onChange={(googleSearch) => onChange({ googleSearch })}
        />
        <Toggle
          label="Image search"
          checked={settings.imageSearch}
          disabled={!capability.imageSearch}
          hint={capability.imageSearch ? undefined : "Not supported by this image model"}
          onChange={(imageSearch) => onChange({ imageSearch })}
        />
      </div>
    </div>
  );
}

/**
 * Seedream sizes are fixed `WIDTH*HEIGHT` presets, so the picker lists the
 * approximate aspect ratio next to each one and groups the billing tiers.
 */
function SeedreamControls({
  settings,
  onChange,
}: {
  settings: SeedreamRequest;
  onChange: (patch: Partial<SeedreamRequest>) => void;
}) {
  const size = seedreamSize(settings.size);

  return (
    <div className="space-y-4">
      <label className="block space-y-2">
        <span className="text-sm font-medium">Size</span>
        <select
          value={settings.size}
          onChange={(event) => onChange({ size: event.target.value })}
          className="h-9 w-full max-w-sm rounded-full border border-border bg-card px-3 text-sm"
        >
          {SEEDREAM_SIZE_GROUPS.map((group) => (
            <optgroup key={group.tier} label={`${group.tier} tier`}>
              {group.sizes.map((option) => (
                <option key={option.value} value={option.value}>
                  {seedreamSizeLabel(option)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {size ? (
          <span className="block text-xs text-muted-foreground">
            {size.ratio} at {size.width} × {size.height} pixels · {size.megapixels} MP · billed at
            the {size.tier} tier
          </span>
        ) : null}
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Thinking</legend>
        <div className="flex flex-wrap gap-1.5">
          {SEEDREAM_THINKING.map((value) => (
            <Choice
              key={value}
              pressed={settings.thinking === value}
              onClick={() => onChange({ thinking: value })}
            >
              {SEEDREAM_THINKING_LABEL[value]}
            </Choice>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Off skips the deep-thinking prompt pass. Editing latency barely changes either way.
        </p>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Prompt optimization</legend>
        <div className="flex flex-wrap gap-1.5">
          {SEEDREAM_PROMPT_MODES.map((value) => (
            <Choice
              key={value}
              pressed={settings.promptOptimizationMode === value}
              onClick={() => onChange({ promptOptimizationMode: value })}
            >
              {SEEDREAM_PROMPT_MODE_LABEL[value]}
            </Choice>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Fast returns sooner with slightly lower prompt quality. Billing is the same.
        </p>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Output format</legend>
        <div className="flex flex-wrap gap-1.5">
          {SEEDREAM_OUTPUT_FORMATS.map((value) => (
            <Choice
              key={value}
              pressed={settings.outputFormat === value}
              onClick={() => onChange({ outputFormat: value })}
            >
              {SEEDREAM_FORMAT_LABEL[value]}
            </Choice>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted-foreground">
        Seedream v5.0 Pro Edit modifies the images you attach, so at least one reference image is
        required.
      </p>
    </div>
  );
}

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-xs",
        pressed
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({
  label,
  checked,
  disabled,
  hint,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-2 text-sm ${disabled ? "text-muted-foreground" : ""}`} title={hint}>
      <input
        type="checkbox"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
