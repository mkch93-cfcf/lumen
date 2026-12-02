"use client";

import { cn } from "cn";
import { ASPECT_RATIOS, MAX_IMAGE_COUNT, type AspectRatio } from "@/lib/gemini/models";

export function GenerationOptions({
  aspectRatio,
  count,
  onAspectRatio,
  onCount,
  showAspectRatio = true,
}: {
  aspectRatio: AspectRatio;
  count: number;
  onAspectRatio: (value: AspectRatio) => void;
  onCount: (value: number) => void;
  /** Seedream sizes already imply an aspect ratio, so the picker is hidden there. */
  showAspectRatio?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {showAspectRatio ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Aspect ratio</legend>
          <div className="flex flex-wrap gap-1.5">
            {ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio}
                type="button"
                aria-pressed={aspectRatio === ratio}
                onClick={() => onAspectRatio(ratio)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors",
                  aspectRatio === ratio
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-foreground hover:bg-muted",
                )}
              >
                {ratio}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Variations</legend>
        <div className="flex gap-1.5" role="group" aria-label="Number of images">
          {Array.from({ length: MAX_IMAGE_COUNT }, (_, index) => index + 1).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={count === value}
              onClick={() => onCount(value)}
              className={cn(
                "size-8 rounded-full border text-sm transition-colors",
                count === value
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Each variation is a separate generation.</p>
      </fieldset>
    </div>
  );
}
