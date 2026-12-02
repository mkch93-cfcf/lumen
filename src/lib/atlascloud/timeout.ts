/**
 * How long the browser keeps asking whether a Seedream job finished.
 *
 * AtlasCloud queues jobs and can take several minutes, so the window is wide by
 * default. `ATLASCLOUD_TIMEOUT_MS` overrides it. Because the wait now happens
 * across several short requests, this is no longer bounded by the host's
 * per-request function limit.
 */

export const DEFAULT_ATLAS_TIMEOUT_MS = 600_000;
export const MIN_ATLAS_TIMEOUT_MS = 10_000;
export const MAX_ATLAS_TIMEOUT_MS = 1_800_000;

export function resolveAtlasCloudTimeoutMs(raw: string | undefined): number {
  const parsed = Number(raw?.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_ATLAS_TIMEOUT_MS;
  return Math.min(MAX_ATLAS_TIMEOUT_MS, Math.max(MIN_ATLAS_TIMEOUT_MS, Math.round(parsed)));
}

/** `about 10 minutes` — for the message a visitor actually reads. */
export function describeTimeout(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `about ${minutes} minute${minutes === 1 ? "" : "s"}`;
}
