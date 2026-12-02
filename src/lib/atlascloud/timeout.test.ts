import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_ATLAS_TIMEOUT_MS,
  MAX_ATLAS_TIMEOUT_MS,
  MIN_ATLAS_TIMEOUT_MS,
  describeTimeout,
  resolveAtlasCloudTimeoutMs,
} from "./timeout";

test("defaults to ten minutes when unset or unreadable", () => {
  assert.equal(resolveAtlasCloudTimeoutMs(undefined), DEFAULT_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs(""), DEFAULT_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("   "), DEFAULT_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("soon"), DEFAULT_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("0"), DEFAULT_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("-5000"), DEFAULT_ATLAS_TIMEOUT_MS);
});

test("keeps a configured value inside the allowed window", () => {
  assert.equal(resolveAtlasCloudTimeoutMs("150000"), 150_000);
  assert.equal(resolveAtlasCloudTimeoutMs(" 150000 "), 150_000);
  assert.equal(resolveAtlasCloudTimeoutMs("1000"), MIN_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("99999999"), MAX_ATLAS_TIMEOUT_MS);
  assert.equal(resolveAtlasCloudTimeoutMs("150000.6"), 150_001);
});

test("describes the window in minutes", () => {
  assert.equal(describeTimeout(60_000), "about 1 minute");
  assert.equal(describeTimeout(240_000), "about 4 minutes");
  assert.equal(describeTimeout(600_000), "about 10 minutes");
});
