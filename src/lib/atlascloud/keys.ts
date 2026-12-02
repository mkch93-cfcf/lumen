import { decideKey, type KeyDecision } from "../key-decision";
import { ATLASCLOUD_KEY_MESSAGES } from "./messages";

/**
 * Same rules as Gemini: a visitor key is used exclusively, and a rejected
 * visitor key never falls through to the server key.
 */
export function atlascloudDecideKey(input: {
  userKeyHeader: string | null;
  serverKey: string | undefined;
  requireUserKey: boolean;
}): KeyDecision {
  return decideKey({ ...input, messages: ATLASCLOUD_KEY_MESSAGES });
}
