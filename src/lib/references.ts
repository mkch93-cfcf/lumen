export const REFERENCE_LIMIT = 4;
export const REFERENCE_MAX_BYTES = 1_000_000;

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp"]);

export type ReferenceCandidate = {
  name: string;
  type: string;
  size: number;
};

/** Returns an error message, or null when the file can be attached. */
export function referenceFileError(file: ReferenceCandidate, existingCount: number): string | null {
  if (existingCount >= REFERENCE_LIMIT) {
    return `You can attach up to ${REFERENCE_LIMIT} reference images.`;
  }
  if (!ALLOWED.has(file.type)) {
    return `${file.name || "That file"} must be a PNG, JPEG, or WebP image.`;
  }
  if (file.size <= 0 || file.size > REFERENCE_MAX_BYTES) {
    return `${file.name || "That image"} is too large. Keep each image under 1 MB.`;
  }
  return null;
}

export function planReferenceAdds(
  existingCount: number,
  files: ReferenceCandidate[],
): { accepted: number[]; errors: string[] } {
  const accepted: number[] = [];
  const errors: string[] = [];
  let count = existingCount;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (!file) continue;
    const error = referenceFileError(file, count);
    if (error) {
      if (!errors.includes(error)) errors.push(error);
      if (count >= REFERENCE_LIMIT) break;
      continue;
    }
    accepted.push(index);
    count += 1;
  }
  return { accepted, errors };
}
