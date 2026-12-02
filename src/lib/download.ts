const issuedNames = new Set<string>();

export function extensionFor(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return "jpg";
  if (mimeType.includes("webp")) return "webp";
  return "png";
}

/** Local date and time, zero-padded, 24-hour: yyyyMMddHHmmss. */
export function formatLocalStamp(date: Date): string {
  const part = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${part(date.getMonth() + 1)}${part(date.getDate())}${part(date.getHours())}${part(date.getMinutes())}${part(date.getSeconds())}`;
}

/**
 * lumen-yyyyMMddHHmmss.ext in local time. A second file in the same second
 * becomes lumen-yyyyMMddHHmmss-2.ext, then -3, and so on.
 */
export function nextDownloadFilename(
  mimeType: string,
  now = new Date(),
  used: Set<string> = issuedNames,
): string {
  const extension = extensionFor(mimeType);
  const stamp = formatLocalStamp(now);
  const base = `lumen-${stamp}.${extension}`;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  let name = `lumen-${stamp}-${suffix}.${extension}`;
  while (used.has(name)) {
    suffix += 1;
    name = `lumen-${stamp}-${suffix}.${extension}`;
  }
  used.add(name);
  return name;
}

export function downloadBase64(mimeType: string, base64: string) {
  const filename = nextDownloadFilename(mimeType);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
