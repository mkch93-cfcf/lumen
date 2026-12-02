"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ErrorNote } from "@/components/error-note";
import { GenerationOptions } from "@/components/generation-options";
import { ImageGrid, type Picture } from "@/components/image-card";
import { useApi, useKeyStatus } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AspectRatio } from "@/lib/gemini/models";
import { clientReady, serverNotReady, subscribeToNothing } from "@/lib/hydration";
import { ImageControls } from "@/components/image-controls";
import { ReferenceImages, type LocalReference } from "@/components/reference-images";
import { useImageSettings, writeImageSettings } from "@/lib/image-settings-store";
import { IMAGE_PROVIDER_IDS } from "@/lib/image-providers";
import { extractPlaceholders, fillTemplate } from "@/lib/templates/placeholders";
import { extractWildcards, resolveWildcards, type WildcardChoice } from "@/lib/templates/wildcards";
import {
  getWildcardsServerSnapshot,
  getWildcardsSnapshot,
  subscribeWildcards,
} from "@/lib/templates/wildcard-browser";
import {
  getTemplatesServerSnapshot,
  getTemplatesSnapshot,
  removeStoredTemplate,
  saveStoredTemplate,
  subscribeTemplates,
} from "@/lib/templates/browser-store";
import type { PromptTemplate } from "@/lib/templates/types";
import { pollSeedreamJobs } from "@/lib/atlascloud/queue";
import { DEFAULT_ATLAS_TIMEOUT_MS } from "@/lib/atlascloud/timeout";

const EMPTY_DRAFT = { name: "", prompt: "A {style} image of {subject}" };

export function TemplateStudio() {
  const api = useApi();
  const { config } = useKeyStatus();
  const ready = useSyncExternalStore(subscribeToNothing, clientReady, serverNotReady);
  const templates = useSyncExternalStore(
    subscribeTemplates,
    getTemplatesSnapshot,
    getTemplatesServerSnapshot,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draft, setDraft] = useState<{ name: string; prompt: string } | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [override, setOverride] = useState<string | null>(null);
  const wildcards = useSyncExternalStore(
    subscribeWildcards,
    getWildcardsSnapshot,
    getWildcardsServerSnapshot,
  );
  const settings = useImageSettings();
  const [wildcardChoices, setWildcardChoices] = useState<Record<string, WildcardChoice>>({});
  const [references, setReferences] = useState<LocalReference[]>([]);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [count, setCount] = useState(1);
  const [images, setImages] = useState<Picture[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const selected = templates.find((template) => template.id === selectedId) ?? null;
  const active = isNew ? null : (selected ?? templates[0] ?? null);
  const shown = draft ?? (active ? { name: active.name, prompt: active.prompt } : EMPTY_DRAFT);
  const names = extractPlaceholders(shown.prompt);
  const wildcardNames = extractWildcards(override ?? fillTemplate(shown.prompt, values));
  const filled = fillTemplate(shown.prompt, values);
  const promptToRun = (override ?? filled).trim();
  const dirty = isNew || !active || active.name !== shown.name || active.prompt !== shown.prompt;
  // Seedream edits an image you supply, so a reference is mandatory there.
  const needsReference = settings.provider === "atlascloud" && references.length === 0;

  function selectTemplate(template: PromptTemplate) {
    setSelectedId(template.id);
    setIsNew(false);
    setDraft(null);
    setValues({});
    setOverride(null);
    setImages([]);
    setError("");
  }

  function startNew() {
    setIsNew(true);
    setSelectedId(null);
    setDraft(EMPTY_DRAFT);
    setValues({});
    setOverride(null);
    setImages([]);
    setError("");
  }

  function save() {
    const name = shown.name.trim();
    const prompt = shown.prompt.trim();
    if (!name || name.length > 80) {
      setError("Give the template a name, up to 80 characters.");
      return;
    }
    if (!prompt || prompt.length > 8000) {
      setError("Write a prompt, up to 8000 characters.");
      return;
    }
    const now = Date.now();
    const template: PromptTemplate = {
      id: isNew || !active ? crypto.randomUUID() : active.id,
      name,
      prompt,
      createdAt: isNew || !active ? now : active.createdAt,
      updatedAt: now,
    };
    saveStoredTemplate(template);
    setSelectedId(template.id);
    setIsNew(false);
    setDraft(null);
    setError("");
    toast.success("Template saved in this browser");
  }

  function remove() {
    if (!active) return;
    if (!window.confirm(`Delete “${active.name}”?`)) return;
    const lastOne = templates.length === 1;
    removeStoredTemplate(active.id);
    setValues({});
    setOverride(null);
    setImages([]);
    if (lastOne) {
      startNew();
    } else {
      setSelectedId(null);
      setIsNew(false);
      setDraft(null);
    }
    toast("Template deleted");
  }

  async function generate() {
    if (!promptToRun || loading || needsReference) return;
    const missing = names.filter((name) => !(values[name] ?? "").trim());
    if (override === null && missing.length > 0) {
      setError(`Fill in ${missing.map((name) => name).join(", ")} before generating.`);
      return;
    }
    const catalogs = Object.fromEntries(wildcards.map((wildcard) => [wildcard.name, wildcard.items]));
    const plans = Array.from({ length: count }, () =>
      resolveWildcards(promptToRun, wildcardChoices, catalogs),
    );
    const choicesFor = (index: number) =>
      Object.entries(plans[index]?.chosen ?? {}).map(([name, value]) => ({ name, value }));

    setLoading(true);
    setError("");
    setImages([]);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await api("/api/images", {
        method: "POST",
        body: JSON.stringify({
          provider: settings.provider,
          prompts: plans.map((plan) => plan.prompt),
          aspectRatio,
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
      const data = (await response.json()) as {
        images?: Picture[];
        jobs?: { id: string; prompt: string }[];
        error?: { message?: string };
      };
      if (!response.ok) {
        setImages([]);
        setError(data.error?.message ?? "The image request failed.");
        return;
      }

      // AtlasCloud returns ids; pictures arrive over the following polls.
      if (data.jobs?.length) {
        const results = await pollSeedreamJobs({
          api,
          jobs: data.jobs,
          outputFormat: settings.atlascloud.outputFormat,
          budgetMs: config?.atlasTimeoutMs ?? DEFAULT_ATLAS_TIMEOUT_MS,
          signal: controller.signal,
          onProgress: (jobs) =>
            setImages(
              jobs.flatMap((job) =>
                job.image ? [{ ...job.image, choices: choicesFor(job.index) }] : [],
              ),
            ),
        });
        if (!results.some((job) => job.image)) {
          const failed = results.find((job) => job.status === "failed");
          setError(failed?.error ?? "The model finished without an image.");
        }
        return;
      }

      setImages(
        (data.images ?? []).map((image, index) => ({
          ...image,
          choices: choicesFor(index),
        })),
      );
      if (!data.images?.length) setError("The model finished without an image.");
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") {
        toast("Stopped waiting. AtlasCloud may still finish the job.");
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

  if (!ready) {
    return <p className="px-4 py-8 text-sm text-muted-foreground">Loading templates…</p>;
  }

  return (
    <div className="mx-auto grid h-full min-h-0 w-full max-w-6xl gap-6 overflow-y-auto px-4 py-6 md:px-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="flex min-h-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-heading text-3xl tracking-tight">Templates</h1>
          <Button type="button" variant="outline" size="sm" onClick={startNew}>
            New
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Saved in this browser. Placeholders look like {"{subject}"}.
        </p>
        {templates.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-3 py-6 text-sm text-muted-foreground">
            No templates yet.
          </p>
        ) : (
          <ul className="flex gap-2 overflow-x-auto lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto">
            {templates.map((template) => {
              const pressed = template.id === active?.id;
              return (
                <li key={template.id} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => selectTemplate(template)}
                    className={`w-full rounded-2xl border px-3 py-2 text-left lg:min-w-0 ${
                      pressed ? "border-foreground bg-foreground text-background" : "border-border bg-card"
                    }`}
                  >
                    <span className="block text-sm font-medium">{template.name}</span>
                    <span className={`mt-1 block text-xs ${pressed ? "text-background/75" : "text-muted-foreground"}`}>
                      {extractPlaceholders(template.prompt).join(", ") || "No placeholders"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="min-h-0 space-y-6 lg:overflow-y-auto lg:pr-1">
        <div className="space-y-4 rounded-3xl border border-border bg-card p-4 shadow-sm md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-2xl">{isNew || !active ? "New template" : "Edit template"}</h2>
            {dirty ? <Badge variant="secondary">Unsaved</Badge> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="template-name">Name</Label>
            <Input
              id="template-name"
              value={shown.name}
              onChange={(event) =>
                setDraft({ name: event.target.value, prompt: shown.prompt })
              }
              placeholder="Travel poster"
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="template-prompt">Prompt</Label>
            <Textarea
              id="template-prompt"
              value={shown.prompt}
              onChange={(event) => {
                setDraft({ name: shown.name, prompt: event.target.value });
                setOverride(null);
              }}
              className="min-h-32 bg-background"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {names.length === 0 ? (
              <span className="text-xs text-muted-foreground">No placeholders detected.</span>
            ) : (
              names.map((name) => (
                <Badge key={name} variant="outline">
                  {`{${name}}`}
                </Badge>
              ))
            )}
            {extractWildcards(shown.prompt).map((name) => (
              <Badge key={name} variant="secondary">
                {`__${name}__`}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={save}>
              Save
            </Button>
            {active && !isNew ? (
              <Button type="button" variant="destructive" onClick={remove}>
                Delete
              </Button>
            ) : null}
          </div>
        </div>

        <div className="space-y-4 rounded-3xl border border-border bg-card p-4 shadow-sm md:p-6">
          <div>
            <h2 className="font-heading text-2xl">Fill and generate</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Placeholders, wildcards, and reference images are filled in, then the selected image model draws.
            </p>
          </div>
          {names.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {names.map((name) => (
                <div key={name} className="space-y-2">
                  <Label htmlFor={`field-${name}`}>{name}</Label>
                  <Input
                    id={`field-${name}`}
                    value={values[name] ?? ""}
                    onChange={(event) => {
                      setValues((current) => ({ ...current, [name]: event.target.value }));
                      setOverride(null);
                    }}
                    className="h-10"
                  />
                </div>
              ))}
            </div>
          ) : null}
          {wildcardNames.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {wildcardNames.map((name) => {
                const wildcard = wildcards.find((item) => item.name === name);
                const choice = wildcardChoices[name] ?? "random";
                return (
                  <div key={name} className="space-y-2">
                    <Label htmlFor={`wild-${name}`}>{name}</Label>
                    <select
                      id={`wild-${name}`}
                      value={choice}
                      onChange={(event) =>
                        setWildcardChoices((current) => ({ ...current, [name]: event.target.value }))
                      }
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
                    >
                      <option value="random">Random</option>
                      {(wildcard?.items ?? []).map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          ) : null}
          <ReferenceImages images={references} onChange={setReferences} showHeadshots />
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="filled-prompt">Prompt to generate</Label>
              {override !== null ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                  onClick={() => setOverride(null)}
                >
                  Reset to template
                </button>
              ) : null}
            </div>
            <Textarea
              id="filled-prompt"
              value={promptToRun}
              onChange={(event) => setOverride(event.target.value)}
              className="min-h-24 bg-background"
            />
          </div>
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
          {error ? <ErrorNote message={error} /> : null}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => void generate()}
                disabled={loading || !promptToRun || needsReference}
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
          {loading ? (
            <div className="space-y-2">
              <div className="h-64 animate-pulse rounded-2xl bg-muted" />
              {settings.provider === "atlascloud" ? (
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Seedream can take a few minutes at large sizes. Finished variations appear here
                  as they arrive.
                </p>
              ) : null}
            </div>
          ) : null}
          {!loading && images.length > 0 ? <ImageGrid images={images} /> : null}
        </div>
      </section>
    </div>
  );
}
