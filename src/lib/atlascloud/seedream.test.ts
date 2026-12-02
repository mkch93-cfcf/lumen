import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SEEDREAM_REQUEST,
  SEEDREAM_SIZE_GROUPS,
  SEEDREAM_SIZES,
  coerceSeedreamRequest,
  seedreamReferenceError,
  seedreamSize,
  seedreamSizeLabel,
  validateSeedreamRequest,
} from "./seedream";

const TWO_K_MIN_PIXELS = 2_610_000;

test("lists every documented size with an approximate ratio", () => {
  assert.equal(SEEDREAM_SIZES.length, 14);
  assert.deepEqual(
    SEEDREAM_SIZES.map((size) => size.value),
    [
      "2048*2048",
      "2368*1776",
      "1776*2368",
      "2816*1584",
      "1584*2816",
      "2496*1664",
      "1664*2496",
      "3136*1344",
      "1024*1024",
      "1536*1536",
      "1776*1328",
      "1328*1776",
      "2048*1152",
      "1152*2048",
    ],
  );
  for (const size of SEEDREAM_SIZES) {
    assert.match(size.ratio, /^\d+:\d+$/);
    assert.equal(size.value, `${size.width}*${size.height}`);
  }
});

test("assigns billing tiers by output pixel count", () => {
  for (const size of SEEDREAM_SIZES) {
    const expected = size.width * size.height <= TWO_K_MIN_PIXELS ? "1.5K" : "2K";
    assert.equal(size.tier, expected, size.value);
  }
  assert.deepEqual(
    SEEDREAM_SIZE_GROUPS.map((group) => group.tier),
    ["2K", "1.5K"],
  );
  const grouped = SEEDREAM_SIZE_GROUPS.flatMap((group) => group.sizes);
  assert.equal(grouped.length, SEEDREAM_SIZES.length);
});

test("labels a size with its ratio and exact pixels", () => {
  const size = seedreamSize("2048*1152");
  assert.ok(size);
  assert.equal(size.ratio, "16:9");
  assert.equal(size.tier, "1.5K");
  assert.equal(seedreamSizeLabel(size), "16:9 · 2048 × 1152");
});

test("falls back to the default request for unknown values", () => {
  assert.deepEqual(coerceSeedreamRequest(null), DEFAULT_SEEDREAM_REQUEST);
  assert.deepEqual(
    coerceSeedreamRequest({
      size: "999*999",
      thinking: "maybe" as never,
      promptOptimizationMode: "turbo" as never,
      outputFormat: "gif" as never,
    }),
    DEFAULT_SEEDREAM_REQUEST,
  );
});

test("requires at least one reference image", () => {
  assert.match(seedreamReferenceError(0) ?? "", /at least one reference image/);
  assert.equal(seedreamReferenceError(1), null);
  assert.throws(
    () => validateSeedreamRequest({}, { referenceCount: 0 }),
    /at least one reference image/,
  );
});

test("rejects a size outside the preset list", () => {
  assert.throws(() => validateSeedreamRequest({ size: "1234*5678" }, { referenceCount: 1 }), /Seedream sizes/);
});

test("accepts a supported request", () => {
  const settings = validateSeedreamRequest(
    {
      size: "2368*1776",
      thinking: "disabled",
      promptOptimizationMode: "fast",
      outputFormat: "png",
    },
    { referenceCount: 2 },
  );
  assert.deepEqual(settings, {
    size: "2368*1776",
    thinking: "disabled",
    promptOptimizationMode: "fast",
    outputFormat: "png",
  });
});
