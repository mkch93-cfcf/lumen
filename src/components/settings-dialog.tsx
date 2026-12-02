"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKeyStatus } from "@/components/providers";
import { isPlausibleUserKey } from "@/lib/api-key";

export function keyStatusLabel(input: {
  userKey: string;
  requireUserKey: boolean;
  serverKeyAvailable: boolean;
  mock: boolean;
}): string {
  if (input.mock) return "Preview";
  if (input.userKey) return "Your key";
  if (input.requireUserKey || !input.serverKeyAvailable) return "Add key";
  return "Server key";
}

function lastFour(key: string): string {
  return key.slice(-4);
}

export function SettingsDialog() {
  const { userKey, atlasKey, config, saveUserKey, clearUserKey, saveAtlasKey, clearAtlasKey } =
    useKeyStatus();
  const [open, setOpen] = useState(false);

  const label = keyStatusLabel({
    userKey,
    requireUserKey: config?.requireUserKey ?? false,
    serverKeyAvailable: config?.serverKeyAvailable ?? false,
    mock: config?.mock ?? false,
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-8">
          <KeyRound data-icon="inline-start" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">API keys</DialogTitle>
          <DialogDescription>
            Keys stay in this browser. Each request sends the key it needs to this app so the
            server can call the provider, then drops it. It is not written to a database or to
            server logs.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <KeySection
            id="gemini-key"
            title="Gemini"
            storedKey={userKey}
            placeholder="AIza…"
            status={
              config?.mock
                ? "Local preview is on. Gemini is mocked, so no key is sent."
                : userKey
                  ? `Chat and Gemini images use your key, ending in ${lastFour(userKey)}.`
                  : config?.requireUserKey
                    ? "This deployment requires your own Gemini key. The server key is off for visitors."
                    : config?.serverKeyAvailable
                      ? "No browser key yet. Gemini calls use the server key until you add one."
                      : "No Gemini key is configured. Add yours to chat and generate images."
            }
            help={{ href: "https://aistudio.google.com/apikey", label: "Google AI Studio" }}
            saveLabel="Save key"
            onSave={saveUserKey}
            onClear={clearUserKey}
          />
          <KeySection
            id="atlascloud-key"
            title="AtlasCloud"
            storedKey={atlasKey}
            placeholder="Paste your AtlasCloud key"
            status={
              config?.atlasMock
                ? "Local preview is on. AtlasCloud is mocked, so no key is sent."
                : atlasKey
                  ? `Seedream uses your AtlasCloud key, ending in ${lastFour(atlasKey)}.`
                  : config?.requireUserKey
                    ? "This deployment requires your own AtlasCloud key. The server key is off for visitors."
                    : config?.serverAtlasKeyAvailable
                      ? "No browser key yet. AtlasCloud calls use the server key until you add one."
                      : "No AtlasCloud key yet. Add one to generate or edit with Seedream."
            }
            help={{ href: "https://console.atlascloud.ai", label: "AtlasCloud console" }}
            saveLabel="Save key"
            onSave={saveAtlasKey}
            onClear={clearAtlasKey}
          />
        </div>

        <DialogFooter className="sm:justify-start">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function KeySection({
  id,
  title,
  storedKey,
  placeholder,
  status,
  help,
  saveLabel,
  onSave,
  onClear,
}: {
  id: string;
  title: string;
  storedKey: string;
  placeholder: string;
  status: string;
  help: { href: string; label: string };
  saveLabel: string;
  onSave: (key: string) => void;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  function save() {
    const next = draft.trim();
    if (!isPlausibleUserKey(next)) {
      setError("Paste a key with no spaces. A real key is at least 20 characters.");
      return;
    }
    onSave(next);
    setDraft("");
    setVisible(false);
    setError("");
    toast.success(`${title} key saved in this browser`);
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-sm font-semibold">
          {title} key
        </Label>
        <button
          type="button"
          className="text-xs text-muted-foreground underline-offset-2 hover:underline"
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">{status}</p>
      <div className="space-y-2">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          value={draft}
          placeholder={storedKey ? "Key saved — paste a new one to replace it" : placeholder}
          onChange={(event) => {
            setDraft(event.target.value);
            setError("");
          }}
          className="h-10"
          aria-invalid={Boolean(error)}
        />
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {storedKey ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onClear();
                setDraft("");
                toast(`${title} key removed`);
              }}
            >
              Clear
            </Button>
          ) : null}
          <Button type="button" onClick={save} className="h-9 px-4">
            {saveLabel}
          </Button>
        </div>
        <a
          className="text-xs text-muted-foreground underline underline-offset-2"
          href={help.href}
          target="_blank"
          rel="noreferrer"
        >
          {help.label}
        </a>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        A browser key is used instead of the server key. A rejected key does not fall back to the
        server.
      </p>
    </section>
  );
}
