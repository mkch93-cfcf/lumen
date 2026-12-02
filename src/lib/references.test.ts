import assert from "node:assert/strict";
import test from "node:test";
import { planReferenceAdds, REFERENCE_LIMIT } from "./references";

test("accepts png jpeg and webp in order and reports the rest", () => {
  const files = [
    { name: "a.png", type: "image/png", size: 100 },
    { name: "notes.txt", type: "text/plain", size: 20 },
    { name: "b.jpg", type: "image/jpeg", size: 200 },
    { name: "huge.webp", type: "image/webp", size: 2_000_000 },
    { name: "c.webp", type: "image/webp", size: 300 },
  ];
  const plan = planReferenceAdds(0, files);
  assert.deepEqual(plan.accepted, [0, 2, 4]);
  assert.equal(plan.errors.length, 2);
});

test("stops after the reference limit", () => {
  const files = Array.from({ length: 6 }, (_, index) => ({
    name: `${index}.png`,
    type: "image/png",
    size: 10,
  }));
  const plan = planReferenceAdds(REFERENCE_LIMIT - 1, files);
  assert.deepEqual(plan.accepted, [0]);
  assert.match(plan.errors[0] ?? "", /up to 4/);
});
