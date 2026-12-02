"use client";

import { useState } from "react";
import { ErrorNote } from "@/components/error-note";
import { ReferenceImages, type LocalReference } from "@/components/reference-images";
import { ImageControls } from "@/components/image-controls";
import { GenerationOptions } from "@/components/generation-options";
import { useImageSettings, writeImageSettings } from "@/lib/image-settings-store";
import { ImageGrid, type Picture } from "@/components/image-card";
import { useApi } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AspectRatio } from "@/lib/gemini/models";

export function ImageGenerator() {
  const api = useApi();
  const settings = useImageSettings();
  const [prompt, setPrompt] = useState("");
  const [references, setReferences] = useState<LocalReference[]>([]);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [count, setCount] = useState(1);
  const [images, setImages] = useState<Picture[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await api("/api/images", {
        method: "POST",
        body: JSON.stringify({
          prompt: trimmed,
          aspectRatio,
          count,
          imageModel: settings.model,
          imageSize: settings.size,
          thinkingLevel: settings.thinking,
          googleSearch: settings.googleSearch,
          imageSearch: settings.imageSearch,
          references: references.map(({ mimeType, data }) => ({ mimeType, data })),
        }),
      });
      const data = (await response.json()) as {
        images?: Picture[];
        notice?: string;
        error?: { message?: string };
      };
      if (!response.ok) {
        setImages([]);
        setError(data.error?.message ?? "The image request failed.");
        return;
      }
      setImages(data.images ?? []);
      setNotice(data.notice ?? "");
      if (!data.images?.length) setError("The model finished without an image.");
    } catch {
      setError("The image request failed before a response arrived.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto h-full min-h-0 w-full max-w-6xl overflow-y-auto px-4 py-6 md:px-8">
      <div className="max-w-2xl">
        <h1 className="font-heading text-4xl tracking-tight">Image generator</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Describe a picture. The selected image model draws it.
        </p>
      </div>

      <form
        onSubmit={(event) => void onSubmit(event)}
        className="mt-6 space-y-5 rounded-3xl border border-border bg-card p-4 shadow-sm md:p-6"
      >
        <ReferenceImages images={references} onChange={setReferences} showHeadshots>
          <div className="space-y-2">
            <Label htmlFor="image-prompt">Prompt</Label>
            <Textarea
              id="image-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="A sunlit pottery studio, dust in the air, one unfinished bowl on the wheel"
              className="min-h-28 bg-background"
            />
          </div>
        </ReferenceImages>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <GenerationOptions
            aspectRatio={aspectRatio}
            count={count}
            onAspectRatio={setAspectRatio}
            onCount={setCount}
          />
          <ImageControls settings={settings} onChange={(patch) => writeImageSettings({ ...settings, ...patch })} />
          <Button type="submit" disabled={loading || !prompt.trim()} className="h-10 px-5">
            {loading ? "Generating…" : "Generate"}
          </Button>
        </div>
      </form>

      <div className="mt-6 space-y-4">
        {error ? <ErrorNote message={error} /> : null}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
            {Array.from({ length: count }, (_, index) => (
              <div key={index} className="h-64 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        ) : null}
        {!loading && images.length > 0 ? <ImageGrid images={images} /> : null}
        {!loading && images.length === 0 && !error ? (
          <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center">
            <p className="font-heading text-2xl">Nothing on the table yet</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Try a still life, a poster, or a place you miss. Results show up here with a download
              button.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
