import assert from "node:assert/strict";
import test from "node:test";
import { formatLocalStamp, nextDownloadFilename } from "./download";

test("formats the browser-local timestamp", () => {
  const date = new Date(2026, 11, 2, 16, 56, 12);
  assert.equal(formatLocalStamp(date), "20261202165612");
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getHours(), 16);
});

test("names the first file without a suffix and the next ones -2, -3", () => {
  const used = new Set<string>();
  const now = new Date(2026, 11, 2, 16, 56, 12);
  assert.equal(nextDownloadFilename("image/png", now, used), "lumen-20261202165612.png");
  assert.equal(nextDownloadFilename("image/png", now, used), "lumen-20261202165612-2.png");
  assert.equal(nextDownloadFilename("image/jpeg", now, used), "lumen-20261202165612.jpg");
  assert.equal(nextDownloadFilename("image/jpeg", now, used), "lumen-20261202165612-2.jpg");
  assert.equal(nextDownloadFilename("image/png", now, used), "lumen-20261202165612-3.png");
  assert.equal(nextDownloadFilename("image/webp", new Date(2026, 0, 3, 1, 2, 3), used), "lumen-20260103010203.webp");
});
