import type { SeedreamOutputFormat } from "./seedream";
import { describeTimeout } from "./timeout";

/**
 * Browser-side waiting for Seedream. Each status check is its own short request,
 * so a job that takes ten minutes costs no more than one that takes ten seconds
 * and no single request has to outlive a proxy or a function limit.
 *
 * `api` is the `useApi` helper from the providers context: it adds the API key
 * headers and returns a `fetch` promise.
 */

export type PolledImage = {
  mimeType: string;
  data: string;
  prompt: string;
};

export type PolledJob = {
  /** Position in the submitted batch, so callers can line results up with plans. */
  index: number;
  id: string;
  prompt: string;
  status: "pending" | "completed" | "failed";
  image?: PolledImage;
  error?: string;
};

export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>;

export const SEEDREAM_POLL_INTERVAL_MS = 2_000;
export const SEEDREAM_SLOW_POLL_INTERVAL_MS = 5_000;
export const SEEDREAM_SLOW_AFTER_MS = 60_000;

/** Poll often while the answer is close, back off once a job has sat in the queue. */
export function pollIntervalFor(elapsedMs: number): number {
  return elapsedMs < SEEDREAM_SLOW_AFTER_MS
    ? SEEDREAM_POLL_INTERVAL_MS
    : SEEDREAM_SLOW_POLL_INTERVAL_MS;
}

function abortError() {
  return new DOMException("Aborted", "AbortError");
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(abortError());
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

type StatusEntry = {
  id?: unknown;
  status?: unknown;
  image?: { mimeType?: unknown; data?: unknown };
  error?: unknown;
};

type StatusResponse = {
  jobs?: StatusEntry[];
  error?: { message?: unknown };
};

function mergeJobs(current: PolledJob[], payload: StatusResponse): PolledJob[] {
  const entries = Array.isArray(payload.jobs) ? payload.jobs : [];
  const byId = new Map<string, StatusEntry>();
  for (const entry of entries) {
    if (entry && typeof entry.id === "string") byId.set(entry.id, entry);
  }

  return current.map((job) => {
    if (job.status !== "pending") return job;
    const entry = byId.get(job.id);
    if (!entry) return job;

    if (entry.status === "completed") {
      const data = entry.image?.data;
      if (typeof data === "string" && data.length > 0) {
        return {
          ...job,
          status: "completed",
          image: {
            mimeType: typeof entry.image?.mimeType === "string" ? entry.image.mimeType : "image/jpeg",
            data,
            prompt: job.prompt,
          },
        };
      }
      return { ...job, status: "failed", error: "AtlasCloud finished without an image." };
    }

    if (entry.status === "failed") {
      return {
        ...job,
        status: "failed",
        error:
          typeof entry.error === "string" && entry.error
            ? entry.error
            : "AtlasCloud could not finish this image. Try again.",
      };
    }

    return job;
  });
}

export async function pollSeedreamJobs(options: {
  api: ApiFetch;
  jobs: { id: string; prompt: string }[];
  outputFormat: SeedreamOutputFormat;
  /** How long to keep asking, in milliseconds. */
  budgetMs: number;
  signal?: AbortSignal;
  onProgress?: (jobs: PolledJob[]) => void;
  /** Overridable so tests do not have to wait between polls. */
  intervalMs?: (elapsedMs: number) => number;
}): Promise<PolledJob[]> {
  const interval = options.intervalMs ?? pollIntervalFor;
  const started = Date.now();
  let jobs: PolledJob[] = options.jobs.map((job, index) => ({
    index,
    id: job.id,
    prompt: job.prompt,
    status: "pending",
  }));

  // Only report when a status actually changes, so the grid does not re-render
  // on every poll.
  let signature = "";
  const report = (force = false) => {
    const next = jobs.map((job) => job.status).join(",");
    if (!force && next === signature) return;
    signature = next;
    options.onProgress?.(jobs);
  };

  report(true);

  while (true) {
    if (options.signal?.aborted) throw abortError();
    if (!jobs.some((job) => job.status === "pending")) return jobs;

    const elapsed = Date.now() - started;
    const remaining = options.budgetMs - elapsed;
    if (remaining <= 0) {
      throw new Error(
        `AtlasCloud did not finish within ${describeTimeout(options.budgetMs)}. Large sizes can take a while; try again, or try a smaller size.`,
      );
    }

    await sleep(Math.min(interval(elapsed), remaining), options.signal);

    const pending = jobs.filter((job) => job.status === "pending");
    const response = await options.api("/api/images/status", {
      method: "POST",
      body: JSON.stringify({
        provider: "atlascloud",
        outputFormat: options.outputFormat,
        jobs: pending.map((job) => ({ id: job.id, prompt: job.prompt })),
      }),
      signal: options.signal,
    });

    const payload = (await response.json().catch(() => null)) as StatusResponse | null;
    if (!response.ok) {
      const message = payload?.error?.message;
      throw new Error(
        typeof message === "string" ? message : "The AtlasCloud status check failed. Try again.",
      );
    }

    jobs = mergeJobs(jobs, payload ?? {});
    report();
  }
}
