"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { HEADSHOTS, headshotSrc } from "@/lib/headshots";
import { planReferenceAdds, REFERENCE_LIMIT } from "@/lib/references";
import type { LocalReference } from "@/components/reference-images";

export function HeadshotPicker({
  images,
  onChange,
}: {
  images: LocalReference[];
  onChange: (images: LocalReference[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");

  const already = new Set(images.map((image) => image.name));

  async function addPicked() {
    const chosen = HEADSHOTS.filter((shot) => picked.includes(shot.id) && !already.has(shot.file));
    const files = await Promise.all(
      chosen.map(async (shot) => {
        const response = await fetch(headshotSrc(shot.file));
        if (!response.ok) throw new Error(`Could not load ${shot.file}.`);
        const blob = await response.blob();
        return new File([blob], shot.file, { type: "image/jpeg" });
      }),
    );
    const plan = planReferenceAdds(
      images.length,
      files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
    );
    if (plan.errors.length > 0) setError(plan.errors[0] ?? "");
    const next = [...images];
    for (const index of plan.accepted) {
      const file = files[index];
      if (!file) continue;
      next.push({
        mimeType: "image/jpeg",
        data: await fileToBase64(file),
        name: file.name,
      });
    }
    onChange(next);
    if (plan.accepted.length > 0 && plan.errors.length === 0) {
      setPicked([]);
      setOpen(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setPicked([]);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Choose from headshots
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Headshots</DialogTitle>
          <DialogDescription>
            Click one or more faces. They are added in list order as the next reference images, up to{" "}
            {REFERENCE_LIMIT}.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid max-h-[60vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {HEADSHOTS.map((shot) => {
            const selected = picked.includes(shot.id);
            const added = already.has(shot.file);
            return (
              <li key={shot.id}>
                <button
                  type="button"
                  aria-pressed={selected || added}
                  disabled={added}
                  onClick={() =>
                    setPicked((current) =>
                      current.includes(shot.id)
                        ? current.filter((id) => id !== shot.id)
                        : [...current, shot.id],
                    )
                  }
                  className={`w-full overflow-hidden rounded-xl border text-left ${
                    selected ? "border-foreground ring-2 ring-foreground" : "border-border"
                  } ${added ? "opacity-50" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={headshotSrc(shot.file)} alt={shot.id} className="aspect-square w-full object-cover" />
                  <span className="block px-1 py-1 text-[10px]">{added ? "Added" : shot.id}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="button" onClick={() => void addPicked()} disabled={picked.length === 0}>
          Add {picked.length === 0 ? "selected" : picked.length} headshot{picked.length === 1 ? "" : "s"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      const comma = value.indexOf(",");
      resolve(comma === -1 ? value : value.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
}
