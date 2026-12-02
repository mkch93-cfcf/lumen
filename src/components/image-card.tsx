"use client";

import type { GroundingSource } from "@/lib/gemini/events";
import { Download } from "lucide-react";
import { GroundingSources } from "@/components/grounding-sources";
import { Button } from "@/components/ui/button";
import { downloadBase64 } from "@/lib/download";

export type Picture = {
  mimeType: string;
  data: string;
  prompt: string;
  sources?: GroundingSource[];
  choices?: { name: string; value: string }[];
};

export function ImageCard({
  image,
  index,
  compact = false,
}: {
  image: Picture;
  index: number;
  compact?: boolean;
}) {
  const src = `data:${image.mimeType};base64,${image.data}`;

  return (
    <figure className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label={`Generated image ${index + 1}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={image.prompt}
        className={
          compact
            ? "max-h-80 w-full bg-muted object-contain"
            : "max-h-[32rem] w-full bg-muted object-contain"
        }
      />
      <figcaption className="space-y-2 px-3 py-2.5">
        {image.choices && image.choices.length > 0 ? (
          <p className="text-xs font-medium">
            {image.choices.map((choice) => `${choice.name}: ${choice.value}`).join(" · ")}
          </p>
        ) : null}
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-3 text-xs leading-5 text-muted-foreground">{image.prompt}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadBase64(image.mimeType, image.data)}
          >
            <Download data-icon="inline-start" />
            Download
          </Button>
        </div>
        <GroundingSources sources={image.sources ?? []} />
      </figcaption>
    </figure>
  );
}

export function ImageGrid({ images, compact = false }: { images: Picture[]; compact?: boolean }) {
  if (images.length === 0) return null;
  return (
    <div className={images.length === 1 ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
      {images.map((image, index) => (
        <ImageCard key={`${index}-${image.data.slice(0, 24)}`} image={image} index={index} compact={compact} />
      ))}
    </div>
  );
}
