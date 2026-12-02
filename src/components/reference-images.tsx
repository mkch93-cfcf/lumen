"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { HeadshotPicker } from "@/components/headshot-picker";
import { planReferenceAdds, REFERENCE_LIMIT } from "@/lib/references";

export type LocalReference = {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  data: string;
  name: string;
};

export function ReferenceImages({
  images,
  onChange,
  children,
  showHeadshots = false,
}: {
  images: LocalReference[];
  onChange: (images: LocalReference[]) => void;
  children?: React.ReactNode;
  showHeadshots?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const dragDepth = useRef(0);

  async function addFiles(fileList: FileList | File[] | null) {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;
    const plan = planReferenceAdds(
      images.length,
      files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
    );
    const next = [...images];
    for (const index of plan.accepted) {
      const file = files[index];
      if (!file) continue;
      const mimeType = file.type;
      if (mimeType !== "image/png" && mimeType !== "image/jpeg" && mimeType !== "image/webp") continue;
      const data = await fileToBase64(file);
      next.push({ mimeType, data, name: file.name || `image ${next.length + 1}` });
    }
    setErrors(plan.errors);
    if (next.length !== images.length) onChange(next);
  }

  function onPaste(event: React.ClipboardEvent) {
    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    if (files.length === 0) return;
    event.preventDefault();
    void addFiles(files);
  }

  return (
    <div
      className={`space-y-2 rounded-2xl border border-dashed p-3 transition-colors ${
        dragging ? "border-primary bg-primary/10" : "border-border bg-background/40"
      }`}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        dragDepth.current = 0;
        void addFiles(event.dataTransfer.files);
      }}
      onPaste={onPaste}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {dragging ? "Drop to attach" : "Drop images here, paste, or browse"}
        </p>
        <label className="cursor-pointer text-sm underline underline-offset-2">
          Add images
          <input
            className="sr-only"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={(event) => {
              void addFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {showHeadshots ? <HeadshotPicker images={images} onChange={onChange} /> : null}
      </div>
      <p className="text-xs text-muted-foreground">
        PNG, JPEG, or WebP, up to 1 MB each. Sent in order as image 1, image 2, and so on. Up to{" "}
        {REFERENCE_LIMIT}.
      </p>
      {children}
      {errors.length > 0 ? (
        <ul className="space-y-1 text-sm text-destructive" role="alert">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      {images.length > 0 ? (
        <ul className="flex flex-wrap gap-3">
          {images.map((image, index) => (
            <li key={`${image.name}-${index}`} className="w-24 space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={`Image ${index + 1}: ${image.name}`}
                src={`data:${image.mimeType};base64,${image.data}`}
                className="h-24 w-24 rounded-xl border border-border object-cover"
              />
              <p className="truncate text-xs">Image {index + 1}</p>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === 0}
                  onClick={() => onChange(moveReference(images, index, -1))}
                >
                  Earlier
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={index === images.length - 1}
                  onClick={() => onChange(moveReference(images, index, 1))}
                >
                  Later
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange(images.filter((_, item) => item !== index))}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function moveReference(images: LocalReference[], index: number, delta: number): LocalReference[] {
  const target = index + delta;
  if (target < 0 || target >= images.length) return images;
  const next = [...images];
  const [item] = next.splice(index, 1);
  if (!item) return images;
  next.splice(target, 0, item);
  return next;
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
