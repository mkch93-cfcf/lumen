import assert from "node:assert/strict";
import test from "node:test";
import { takeSseEvents } from "./sse";

test("splits complete SSE events and keeps a partial tail", () => {
  const buffer = `data: {"type":"text","text":"Hi"}\n\ndata: {"type":"done"}\n\ndata: {"type":"tex`;
  const { events, rest } = takeSseEvents(buffer);
  assert.equal(events.length, 2);
  assert.deepEqual(events[0], { type: "text", text: "Hi" });
  assert.deepEqual(events[1], { type: "done" });
  assert.equal(rest, `data: {"type":"tex`);
});
