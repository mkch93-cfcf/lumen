"use client";

import { cn } from "cn";
import {
  IMAGE_MODELS,
  imageModelCapability,
  type ImageRequest,
  type ImageSize,
  type ImageThinkingLevel,
} from "@/lib/gemini/image-capabilities";

const THINKING_LABEL: Record<ImageThinkingLevel, string> = {
  MINIMAL: "Minimal",
  MEDIUM: "Medium",
  HIGH: "High",
};

export function ImageControls({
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

function Choice({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: string;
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
