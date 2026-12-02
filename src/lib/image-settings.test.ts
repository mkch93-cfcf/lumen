import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_IMAGE_SETTINGS,
  coerceImageSettings,
  patchGemini,
  patchSeedream,
  withProvider,
} from "./image-settings";

test("defaults to Gemini with a valid request", () => {
  const settings = coerceImageSettings(null);
  assert.equal(settings.provider, "gemini");
  assert.equal(settings.gemini.size, DEFAULT_IMAGE_SETTINGS.gemini.size);
  assert.equal(settings.atlascloud.size, "2048*2048");
  assert.equal(settings.atlascloud.thinking, "enabled");
});

test("migrates the flat v1 shape into the Gemini block", () => {
  const settings = coerceImageSettings({
    model: "gemini-nano-banana-2.1",
    size: "2K",
    thinking: "HIGH",
    googleSearch: true,
    imageSearch: false,
  });
  assert.equal(settings.provider, "gemini");
  assert.equal(settings.gemini.model, "gemini-nano-banana-2.1");
  assert.equal(settings.gemini.size, "2K");
  assert.equal(settings.gemini.thinking, "HIGH");
  assert.equal(settings.gemini.googleSearch, true);
});

test("keeps both provider blocks when switching provider", () => {
  const base = coerceImageSettings({
    provider: "atlascloud",
    gemini: { model: "gemini-3-pro-image" },
    atlascloud: { size: "2048*1152", outputFormat: "png" },
  });
  const switched = withProvider(base, "gemini");
  assert.equal(switched.provider, "gemini");
  assert.equal(switched.gemini.model, "gemini-3-pro-image");
  assert.equal(switched.atlascloud.size, "2048*1152");
  assert.equal(switched.atlascloud.outputFormat, "png");
});

test("patches only the block it targets", () => {
  const base = coerceImageSettings(null);
  const next = patchSeedream(patchGemini(base, { size: "4K" }), { size: "3136*1344" });
  assert.equal(next.gemini.size, "4K");
  assert.equal(next.atlascloud.size, "3136*1344");
});

test("ignores an unknown provider id", () => {
  assert.equal(coerceImageSettings({ provider: "openai" }).provider, "gemini");
});
