import assert from "node:assert/strict";
import test from "node:test";
import { extractPlaceholders, fillTemplate } from "./placeholders";

test("extracts unique placeholders in order", () => {
  assert.deepEqual(
    extractPlaceholders("A {style} of {subject} in {style}. Skip {1bad} and { spaced }."),
    ["style", "subject"],
  );
});

test("fills known placeholders and leaves blanks", () => {
  const prompt = "A {style} portrait of {subject}";
  assert.equal(fillTemplate(prompt, { style: " ink drawing ", subject: "" }), "A ink drawing portrait of {subject}");
});
