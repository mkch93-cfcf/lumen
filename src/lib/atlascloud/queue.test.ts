import assert from "node:assert/strict";
import test from "node:test";
import {
  SEEDREAM_POLL_INTERVAL_MS,
  SEEDREAM_SLOW_AFTER_MS,
  SEEDREAM_SLOW_POLL_INTERVAL_MS,
  pollIntervalFor,
  pollSeedreamJobs,
  type ApiFetch,
} from "./queue";

type Answer = Record<string, Record<string, unknown>>;

/** Answers one status request without any network or waiting. */
function fakeApi(respond: (ids: string[], call: number) => Answer) {
  let count = 0;
  const api: ApiFetch = async (path, init) => {
    assert.equal(path, "/api/images/status", "the queue only talks to the status route");
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      jobs?: { id: string; prompt: string }[];
      outputFormat?: string;
    };
    const ids = (body.jobs ?? []).map((job) => job.id);
    const answers = respond(ids, count);
    count += 1;
    return new Response(
      JSON.stringify({
        jobs: ids.map((id) => ({ id, prompt: "p", ...(answers[id] ?? { status: "pending" }) })),
      }),
      { status: 200 },
    );
  };
  return { api, calls: () => count };
}

test("polls quickly early and backs off after a minute", () => {
  assert.equal(pollIntervalFor(0), SEEDREAM_POLL_INTERVAL_MS);
  assert.equal(pollIntervalFor(SEEDREAM_SLOW_AFTER_MS - 1), SEEDREAM_POLL_INTERVAL_MS);
  assert.equal(pollIntervalFor(SEEDREAM_SLOW_AFTER_MS), SEEDREAM_SLOW_POLL_INTERVAL_MS);
  assert.equal(pollIntervalFor(SEEDREAM_SLOW_AFTER_MS * 10), SEEDREAM_SLOW_POLL_INTERVAL_MS);
});

test("stops as soon as every job is done", async () => {
  const { api, calls } = fakeApi(() => ({
    a: { status: "completed", image: { mimeType: "image/png", data: "AAA" } },
  }));
  const progress: string[] = [];

  const results = await pollSeedreamJobs({
    api,
    jobs: [{ id: "a", prompt: "a lighthouse" }],
    outputFormat: "png",
    budgetMs: 10 * SEEDREAM_POLL_INTERVAL_MS,
    intervalMs: () => 0,
    onProgress: (jobs) => progress.push(jobs.map((job) => job.status).join(",")),
  });

  assert.equal(calls(), 1);
  assert.equal(results[0]?.status, "completed");
  assert.equal(results[0]?.image?.data, "AAA");
  assert.equal(results[0]?.image?.prompt, "a lighthouse");
  assert.deepEqual(progress, ["pending", "completed"]);
});

test("keeps asking while a job is pending, and only reports changes", async () => {
  const { api, calls } = fakeApi((ids, call): Answer =>
    call < 2
      ? {}
      : { a: { status: "completed", image: { mimeType: "image/jpeg", data: "BBB" } } },
  );
  const progress: string[] = [];

  const results = await pollSeedreamJobs({
    api,
    jobs: [{ id: "a", prompt: "p" }],
    outputFormat: "jpeg",
    budgetMs: 10 * SEEDREAM_POLL_INTERVAL_MS,
    intervalMs: () => 0,
    onProgress: (jobs) => progress.push(jobs.map((job) => job.status).join(",")),
  });

  assert.equal(calls(), 3);
  assert.equal(results[0]?.status, "completed");
  assert.deepEqual(progress, ["pending", "completed"]);
});

test("keeps the good variations when one fails", async () => {
  const { api } = fakeApi(() => ({
    a: { status: "completed", image: { mimeType: "image/png", data: "OK" } },
    b: { status: "failed", error: "Blocked by policy" },
  }));

  const results = await pollSeedreamJobs({
    api,
    jobs: [
      { id: "a", prompt: "first" },
      { id: "b", prompt: "second" },
    ],
    outputFormat: "png",
    budgetMs: 10 * SEEDREAM_POLL_INTERVAL_MS,
    intervalMs: () => 0,
  });

  assert.equal(results[0]?.status, "completed");
  assert.equal(results[0]?.prompt, "first");
  assert.equal(results[1]?.status, "failed");
  assert.equal(results[1]?.error, "Blocked by policy");
  assert.equal(results[1]?.index, 1);
});

test("gives up once the budget is spent", async () => {
  const { api } = fakeApi(() => ({}));

  await assert.rejects(
    () =>
      pollSeedreamJobs({
        api,
        jobs: [{ id: "a", prompt: "p" }],
        outputFormat: "jpeg",
        budgetMs: 0,
        intervalMs: () => 0,
      }),
    /did not finish within about 1 minute/,
  );
});

test("surfaces a rejected status check", async () => {
  const api: ApiFetch = async () =>
    new Response(JSON.stringify({ error: { message: "AtlasCloud rejected the API key." } }), {
      status: 401,
    });

  await assert.rejects(
    () =>
      pollSeedreamJobs({
        api,
        jobs: [{ id: "a", prompt: "p" }],
        outputFormat: "jpeg",
        budgetMs: 10 * SEEDREAM_POLL_INTERVAL_MS,
        intervalMs: () => 0,
      }),
    /rejected the API key/,
  );
});
