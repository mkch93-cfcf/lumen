import assert from "node:assert/strict";
import test from "node:test";
import { AppError, redactSecrets, toAppError } from "./errors";
import { MESSAGES } from "./messages";

test("redacts API keys from error text", () => {
  const secret = "AIzaSyExampleKeyValue1234567890";
  const redacted = redactSecrets(`request failed for ${secret}`, [secret]);
  assert.equal(redacted.includes(secret), false);
  assert.match(redacted, /\[redacted\]/);
});

test("maps quota and invalid keys to fixed messages", () => {
  const quota = toAppError(Object.assign(new Error("Quota exceeded for AIzaSySecretKeyValue1234567890"), { status: 429 }), [
    "AIzaSySecretKeyValue1234567890",
  ]);
  assert.equal(quota.code, "quota");
  assert.equal(quota.message, MESSAGES.quota);
  assert.equal(quota.message.includes("AIza"), false);

  const invalid = toAppError(Object.assign(new Error("API key not valid"), { status: 400 }));
  assert.equal(invalid.code, "invalid_key");
});

test("maps safety blocks without passing the upstream text through", () => {
  const safety = toAppError(new Error("Request blocked by SAFETY filters"));
  assert.equal(safety.code, "safety");
  assert.equal(safety.message, MESSAGES.safety);
});

test("passes AppError through unchanged", () => {
  const original = new AppError("missing_key", 503);
  assert.equal(toAppError(original), original);
});
