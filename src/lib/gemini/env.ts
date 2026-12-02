import "server-only";
import { decideKey, USER_KEY_HEADER, type KeyDecision } from "./keys";
import { mockEnabledFrom } from "./mock";
import { isChatTextModel } from "./text-models";
import { DEFAULT_IMAGE_MODEL, DEFAULT_TEXT_MODEL } from "./models";

export function mockEnabled(): boolean {
  return mockEnabledFrom(process.env);
}

export function textModel(): string {
  const configured = process.env.GEMINI_TEXT_MODEL?.trim();
  if (configured && isChatTextModel(configured)) return configured;
  return DEFAULT_TEXT_MODEL;
}

export function imageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;
}

export function requireUserKey(): boolean {
  return process.env.REQUIRE_USER_KEY === "true";
}

export function serverKeyConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function keyFromRequest(request: Request): KeyDecision {
  return decideKey({
    userKeyHeader: request.headers.get(USER_KEY_HEADER),
    serverKey: process.env.GEMINI_API_KEY,
    requireUserKey: requireUserKey(),
  });
}
