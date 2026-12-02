import assert from "node:assert/strict";
import test from "node:test";
import {
  assertAllowedChatModel,
  FALLBACK_TEXT_MODELS,
  isChatTextModel,
  mergeModelLists,
} from "./text-models";

test("accepts documented text models and rejects image, speech, and junk ids", () => {
  assert.equal(isChatTextModel("gemini-4-hydrogen"), true);
  assert.equal(isChatTextModel("gemini-3.8-flash"), true);
  assert.equal(isChatTextModel("gemini-3.5-flash-lite"), true);
  assert.equal(isChatTextModel("gemini-2.5-flash-image"), false);
  assert.equal(isChatTextModel("gemini-nano-banana-2.1"), false);
  assert.equal(isChatTextModel("gemini-3.8-flash-tts"), false);
  assert.equal(isChatTextModel("gemini-3.8-live"), false);
  assert.equal(isChatTextModel("gemini-embedding-2"), false);
  assert.equal(isChatTextModel("gemini-4-hydrogen;drop"), false);
  assert.equal(isChatTextModel("../gemini-4-hydrogen"), false);
});

test("merge keeps fallback order and appends new live models", () => {
  const merged = mergeModelLists([
    { id: "gemini-3.8-flash", label: "Flash from API" },
    { id: "gemini-4-hydrogen", label: "Hydrogen from API" },
    { id: "gemini-4-new", label: "Gemini 4 New" },
  ]);
  assert.equal(merged.source, "api");
  assert.deepEqual(
    merged.models.map((model) => model.id),
    ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-4-new"],
  );
  assert.equal(merged.models[0]?.label, "Hydrogen from API");
});

test("empty live list uses the static fallback", () => {
  const merged = mergeModelLists([]);
  assert.equal(merged.source, "fallback");
  assert.equal(merged.models.length, FALLBACK_TEXT_MODELS.length);
  assert.equal(merged.models[0]?.id, "gemini-4-hydrogen");
});

test("allows fallback models without a live list and rejects unknown ids", () => {
  assert.equal(assertAllowedChatModel("gemini-4-carbon", "gemini-4-hydrogen", null), "gemini-4-carbon");
  assert.equal(assertAllowedChatModel(undefined, "gemini-4-hydrogen", null), "gemini-4-hydrogen");
  assert.equal(
    assertAllowedChatModel("gemini-4-new", "gemini-4-hydrogen", ["gemini-4-new"]),
    "gemini-4-new",
  );
  assert.throws(() => assertAllowedChatModel("gemini-4-new", "gemini-4-hydrogen", null));
  assert.throws(() => assertAllowedChatModel("gemini-2.5-flash-image", "gemini-4-hydrogen", null));
});
