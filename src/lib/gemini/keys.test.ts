import assert from "node:assert/strict";
import test from "node:test";
import { decideKey } from "./keys";

const USER = "AIzaUserKeyValue1234567890abcd";
const SERVER = "server-key-value-1234567890";

test("uses a visitor key and ignores the server key", () => {
  const decision = decideKey({
    userKeyHeader: `  ${USER}  `,
    serverKey: SERVER,
    requireUserKey: false,
  });
  assert.equal(decision.ok, true);
  if (decision.ok) {
    assert.equal(decision.source, "user");
    assert.equal(decision.apiKey, USER);
  }
});

test("does not fall back when the visitor key is malformed", () => {
  const decision = decideKey({
    userKeyHeader: "short key",
    serverKey: SERVER,
    requireUserKey: false,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) {
    assert.equal(decision.error.code, "invalid_user_key");
    assert.equal(decision.error.message.includes(SERVER), false);
    assert.equal(decision.error.message.includes("short"), false);
  }
});

test("requires a visitor key when the flag is set", () => {
  const decision = decideKey({
    userKeyHeader: null,
    serverKey: SERVER,
    requireUserKey: true,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.error.code, "user_key_required");
});

test("uses the server key only when no visitor key is present", () => {
  const decision = decideKey({
    userKeyHeader: "   ",
    serverKey: SERVER,
    requireUserKey: false,
  });
  assert.equal(decision.ok, true);
  if (decision.ok) {
    assert.equal(decision.source, "server");
    assert.equal(decision.apiKey, SERVER);
  }
});

test("reports a missing key when nothing is configured", () => {
  const decision = decideKey({
    userKeyHeader: null,
    serverKey: "  ",
    requireUserKey: false,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.error.code, "missing_key");
});
