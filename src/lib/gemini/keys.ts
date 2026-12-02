/**
 * The decision logic is provider-agnostic and lives in `lib/key-decision.ts`.
 * It is re-exported here so existing Gemini call sites and tests keep working.
 */
export { decideKey, type KeyDecision, type KeyMessages } from "../key-decision";

export { USER_KEY_HEADER } from "./user-key";
