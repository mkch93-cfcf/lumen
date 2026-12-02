import "server-only";
import type { KeyDecision } from "../key-decision";
import { atlascloudDecideKey } from "./keys";
import { SEEDREAM_EDIT_MODEL } from "./seedream";
import { ATLASCLOUD_KEY_HEADER } from "./user-key";

/** Local UI preview, same switch as Gemini. Ignored in production. */
export function atlascloudMockEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.ATLASCLOUD_MOCK === "true";
}

export function atlascloudModel(): string {
  return process.env.ATLASCLOUD_SEEDREAM_MODEL?.trim() || SEEDREAM_EDIT_MODEL;
}

export function requireAtlascloudUserKey(): boolean {
  return process.env.REQUIRE_USER_KEY === "true";
}

export function atlascloudServerKeyConfigured(): boolean {
  return Boolean(process.env.ATLASCLOUD_API_KEY?.trim());
}

export function atlascloudKeyFromRequest(request: Request): KeyDecision {
  return atlascloudDecideKey({
    userKeyHeader: request.headers.get(ATLASCLOUD_KEY_HEADER),
    serverKey: process.env.ATLASCLOUD_API_KEY,
    requireUserKey: requireAtlascloudUserKey(),
  });
}
