import assert from "node:assert/strict";
import test from "node:test";
import { validateImageRequest } from "./image-capabilities";

test("nano banana 2.1 accepts 2K, medium thinking, and image search", () => {
  const settings = validateImageRequest({
    model: "gemini-nano-banana-2.1",
    size: "2K",
    thinking: "MEDIUM",
    googleSearch: true,
    imageSearch: true,
  });
  assert.equal(settings.size, "2K");
  assert.equal(settings.thinking, "MEDIUM");
  assert.equal(settings.imageSearch, true);
});

test("rejects resolution and grounding the image model does not support", () => {
  assert.throws(() =>
    validateImageRequest({ model: "gemini-nano-banana-2.1", size: "512" }),
  );
  assert.throws(() =>
    validateImageRequest({
      model: "gemini-3.1-flash-lite-image",
      imageSearch: true,
      googleSearch: true,
    }),
  );
  assert.throws(() =>
    validateImageRequest({ model: "gemini-3-pro-image", thinking: "MEDIUM" }),
  );
});
