"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { clientReady, serverNotReady, subscribeToNothing } from "@/lib/hydration";
import {
  getWildcardsServerSnapshot,
  getWildcardsSnapshot,
  removeStoredWildcard,
  resetStoredWildcardDefaults,
  saveStoredWildcard,
  subscribeWildcards,
} from "@/lib/templates/wildcard-browser";
import type { Wildcard } from "@/lib/templates/wildcard-types";

const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;

export function WildcardManager() {
  const ready = useSyncExternalStore(subscribeToNothing, clientReady, serverNotReady);
  const wildcards = useSyncExternalStore(
    subscribeWildcards,
    getWildcardsSnapshot,
    getWildcardsServerSnapshot,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draft, setDraft] = useState<{ name: string; items: string } | null>(null);
  const [error, setError] = useState("");

  const selected = wildcards.find((wildcard) => wildcard.id === selectedId) ?? wildcards[0] ?? null;
  const active = isNew ? null : selected;
  const shown = draft ?? {
    name: active?.name ?? "",
    items: active?.items.join("\n") ?? "",
  };

  if (!ready) {
    return <p className="px-4 py-8 text-sm text-muted-foreground">Loading wildcards…</p>;
  }

  function select(wildcard: Wildcard) {
    setIsNew(false);
    setSelectedId(wildcard.id);
    setDraft(null);
    setError("");
  }

  function edit(next: { name: string; items: string }) {
    setDraft(next);
  }

  function save() {
    const nextName = shown.name.trim();
    const items = shown.items
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!NAME.test(nextName)) {
      setError("Use a name like outfit_category. Letters, numbers, and underscores.");
      return;
    }
    if (items.length === 0) {
      setError("Add at least one item, one per line.");
      return;
    }
    if (wildcards.some((wildcard) => wildcard.name === nextName && wildcard.id !== active?.id)) {
      setError("Another wildcard already uses that name.");
      return;
    }
    const now = Date.now();
    const wildcard: Wildcard = {
      id: isNew || !active ? crypto.randomUUID() : active.id,
      name: nextName,
      items,
      createdAt: isNew || !active ? now : active.createdAt,
      updatedAt: now,
    };
    saveStoredWildcard(wildcard);
    setIsNew(false);
    setSelectedId(wildcard.id);
    setDraft(null);
    setError("");
    toast.success("Wildcard saved in this browser");
  }

  return (
    <div className="mx-auto grid h-full min-h-0 w-full max-w-6xl gap-6 overflow-y-auto px-4 py-6 md:px-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-heading text-3xl tracking-tight">Wildcards</h1>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setIsNew(true);
              setSelectedId(null);
              setDraft({ name: "", items: "" });
              setError("");
            }}
          >
            New
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          Prompts use tokens like __outfit_category__. Saved in this browser.
        </p>
        <ul className="space-y-2">
          {wildcards.map((wildcard) => {
            const pressed = !isNew && wildcard.id === (active?.id ?? "");
            return (
              <li key={wildcard.id}>
                <button
                  type="button"
                  onClick={() => select(wildcard)}
                  className={`w-full rounded-2xl border px-3 py-2 text-left ${
                    pressed ? "border-foreground bg-foreground text-background" : "border-border bg-card"
                  }`}
                >
                  <span className="block text-sm font-medium">{wildcard.name}</span>
                  <span className={`text-xs ${pressed ? "text-background/75" : "text-muted-foreground"}`}>
                    {wildcard.items.length} items
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            resetStoredWildcardDefaults();
            const outfit = getWildcardsSnapshot().find((wildcard) => wildcard.name === "outfit_category");
            if (outfit) select(outfit);
            toast.success("Restored the default outfit_category list");
          }}
        >
          Reset to defaults
        </Button>
      </aside>
      <section className="space-y-4 rounded-3xl border border-border bg-card p-4 shadow-sm md:p-6">
        <h2 className="font-heading text-2xl">{isNew ? "New wildcard" : "Edit wildcard"}</h2>
        <div className="space-y-2">
          <Label htmlFor="wildcard-name">Name</Label>
          <Input
            id="wildcard-name"
            value={shown.name}
            onChange={(event) => edit({ name: event.target.value, items: shown.items })}
            placeholder="outfit_category"
            className="h-10"
          />
          <p className="text-xs text-muted-foreground">{`Token: __${shown.name.trim() || "name"}__`}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="wildcard-items">Items, one per line</Label>
          <Textarea
            id="wildcard-items"
            value={shown.items}
            onChange={(event) => edit({ name: shown.name, items: event.target.value })}
            className="min-h-80 bg-background font-mono text-sm"
          />
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="flex gap-2">
          <Button type="button" onClick={save}>
            Save
          </Button>
          {active && !isNew ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!window.confirm(`Delete “${active.name}”?`)) return;
                removeStoredWildcard(active.id);
                setSelectedId(null);
                setDraft(null);
                toast("Wildcard deleted");
              }}
            >
              Delete
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
