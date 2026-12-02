"use client";

import { useRef, useState } from "react";
import { ErrorNote } from "@/components/error-note";
import { ReferenceImages, type LocalReference } from "@/components/reference-images";
import { ImageControls } from "@/components/image-controls";
import { GenerationOptions } from "@/components/generation-options";
import { useImageSettings, writeImageSettings } from "@/lib/image-settings-store";
import { IMAGE_PROVIDER_IDS } from "@/lib/image-providers";
import { ImageGrid, type Picture } from "@/components/image-card";
import { useApi, useKeyStatus } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pollSeedreamJobs } from "@/lib/atlascloud/queue";
import { DEFAULT_ATLAS_TIMEOUT_MS } from "@/lib/atlascloud/timeout";
import type { AspectRatio } from "@/lib/gemini/models";

type ImagesResponse = {
  images?: Picture[];
  jobs?: { id: string; prompt: string }[];
  notice?: string;
  error?: { message?: string };
};

export function ImageGenerator() {
  const api = useApi();
  const { config } = useKeyStatus();
  const settings = useImageSettings();
  const [prompt, setPrompt] = useState("");
  const [references, setReferences] = useState<LocalReference[]>([]);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [count, setCount] = useState(1);
  const [images, setImages] = useState<Picture[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Seedream edits an image you supply, so a reference is mandatory there.
  const needsReference = settings.provider === "atlascloud" && references.length === 0;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || loading || needsReference) return;

    setLoading(true);
    setError("");
    setNotice("");
    setImages([]);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await api("/api/images", {
        method: "POST",
        body: JSON.stringify({
          provider: settings.provider,
          prompt: trimmed,
          aspectRatio,
          count,
          imageModel: settings.gemini.model,
          imageSize: settings.gemini.size,
          thinkingLevel: settings.gemini.thinking,
          googleSearch: settings.gemini.googleSearch,
          imageSearch: settings.gemini.imageSearch,
          ...(settings.provider === "atlascloud" ? { seedream: settings.atlascloud } : {}),
          references: references.map(({ mimeType, data }) => ({ mimeType, data })),
        }),
        signal: controller.signal,
      });
      const data = (await response.json()) as ImagesResponse;
      if (!response.ok) {
        setError(data.error?.message ?? "The image request failed.");
        return;
      }

      // AtlasCloud returns ids; the pictures arrive over the following polls.
      if (data.jobs?.length) {
        const results = await pollSeedreamJobs({
          api,
          jobs: data.jobs,
          outputFormat: settings.atlascloud.outputFormat,
          budgetMs: config?.atlasTimeoutMs ?? DEFAULT_ATLAS_TIMEOUT_MS,
          signal: controller.signal,
          onProgress: (jobs) =>
            setImages(jobs.flatMap((job) => (job.image ? [job.image] : []))),
        });

        const failed = results.filter((job) => job.status === "failed");
        if (!results.some((job) => job.image)) {
          setError(failed[0]?.error ?? "The model finished without an image.");
          return;
        }
        setNotice(
          failed.length > 0
            ? `${failed.length} of ${results.length} variations failed. The rest are shown below.`
            : (data.notice ?? ""),
        );
        return;
      }

      setImages(data.images ?? []);
      setNotice(data.notice ?? "");
      if (!data.images?.length) setError("The model finished without an image.");
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") {
        setNotice("Stopped waiting. AtlasCloud may still finish the job.");
      } else if (caught instanceof TypeError) {
        setError("The image request failed before a response arrived.");
      } else {
        setError(caught instanceof Error ? caught.message : "The image request failed.");
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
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
            showAspectRatio={settings.provider === "gemini"}
          />
          <ImageControls
            settings={settings}
            onChange={writeImageSettings}
            providers={IMAGE_PROVIDER_IDS}
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                disabled={loading || !prompt.trim() || needsReference}
                className="h-10 px-5"
              >
                {loading ? "Generating…" : "Generate"}
              </Button>
              {loading ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10"
                  onClick={() => abortRef.current?.abort()}
                >
                  Stop waiting
                </Button>
              ) : null}
            </div>
            {needsReference ? (
              <p className="text-xs text-muted-foreground">
                Attach at least one reference image to use Seedream.
              </p>
            ) : null}
          </div>
        </div>
      </form>

      <div className="mt-6 space-y-4">
        {error ? <ErrorNote message={error} /> : null}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
        {loading ? (
          <div className="space-y-2">
            <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
              {Array.from({ length: count }, (_, index) => (
                <div key={index} className="h-64 animate-pulse rounded-2xl bg-muted" />
              ))}
            </div>
            {settings.provider === "atlascloud" ? (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                Seedream can take a few minutes at large sizes. Finished variations appear here as
                they arrive.
              </p>
            ) : null}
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
