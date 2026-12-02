import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { mockEnabledFrom, renderPreviewPng } from "./mock";

test("mock mode is development-only", () => {
  assert.equal(mockEnabledFrom({ NODE_ENV: "development", GEMINI_MOCK: "true" }), true);
  assert.equal(mockEnabledFrom({ NODE_ENV: "production", GEMINI_MOCK: "true" }), false);
  assert.equal(mockEnabledFrom({ NODE_ENV: "development", GEMINI_MOCK: "false" }), false);
});

test("preview png has a valid signature and size", () => {
  const bytes = Buffer.from(renderPreviewPng(32, 16, 2), "base64");
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(bytes.subarray(12, 16).toString("ascii"), "IHDR");
  assert.equal(bytes.readUInt32BE(16), 32);
  assert.equal(bytes.readUInt32BE(20), 16);
  const idatStart = bytes.indexOf(Buffer.from("IDAT"));
  assert.ok(idatStart > 0);
  const length = bytes.readUInt32BE(idatStart - 4);
  const compressed = bytes.subarray(idatStart + 4, idatStart + 4 + length);
  const raw = inflateSync(compressed);
  assert.equal(raw.length, (32 * 3 + 1) * 16);
});
