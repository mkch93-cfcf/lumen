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
import { isPlausibleUserKey } from "@/lib/gemini/user-key";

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

export function SettingsDialog() {
  const { userKey, config, saveUserKey, clearUserKey } = useKeyStatus();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  const label = keyStatusLabel({
    userKey,
    requireUserKey: config?.requireUserKey ?? false,
    serverKeyAvailable: config?.serverKeyAvailable ?? false,
    mock: config?.mock ?? false,
  });

  function onSave() {
    const next = draft.trim();
    if (!isPlausibleUserKey(next)) {
      setError("Paste a key from Google AI Studio, with no spaces.");
      return;
    }
    saveUserKey(next);
    setDraft("");
    setError("");
    setOpen(false);
    toast.success("Key saved in this browser");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDraft("");
          setVisible(false);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-8">
          <KeyRound data-icon="inline-start" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Gemini API key</DialogTitle>
          <DialogDescription>
            Stored only in this browser. Each request sends it to this app so the server can
            call Gemini, then drops it. It is not written to a database or to server logs.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <StatusCopy userKey={userKey} config={config} />
          <div className="space-y-2">
            <Label htmlFor="gemini-key">Your key</Label>
            <Input
              id="gemini-key"
              type={visible ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              value={draft}
              placeholder={userKey ? "Key saved — paste a new one to replace it" : "AIza…"}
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
          <p className="text-xs leading-5 text-muted-foreground">
            Create a key in{" "}
            <a
              className="underline underline-offset-2"
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
            >
              Google AI Studio
            </a>
            . If a browser key is set, it is used instead of the server key. A rejected key does
            not fall back to the server.
          </p>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? "Hide" : "Show"}
          </Button>
          <div className="flex gap-2">
            {userKey ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  clearUserKey();
                  setDraft("");
                  toast("Browser key removed");
                }}
              >
                Clear
              </Button>
            ) : null}
            <Button type="button" onClick={onSave} className="h-9 px-4">
              Save key
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusCopy({
  userKey,
  config,
}: {
  userKey: string;
  config: ReturnType<typeof useKeyStatus>["config"];
}) {
  if (config?.mock) {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        Local preview is on. Gemini is mocked, so no key is sent.
      </p>
    );
  }
  if (userKey) {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        Requests from this browser use your key, ending in {userKey.slice(-4)}.
      </p>
    );
  }
  if (config?.requireUserKey) {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        This deployment requires your own key. The server key is turned off for visitors.
      </p>
    );
  }
  if (config?.serverKeyAvailable) {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        No browser key yet. Requests use the server key until you add one.
      </p>
    );
  }
  return (
    <p className="rounded-lg bg-muted px-3 py-2 text-sm">
      No key is configured. Add yours to chat and generate images.
    </p>
  );
}
