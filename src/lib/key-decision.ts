import { isPlausibleUserKey, normalizeUserKey } from "./api-key";
import { AppError } from "./gemini/errors";

export type KeyDecision =
  | { ok: true; apiKey: string; source: "user" | "server" }
  | { ok: false; error: AppError };

/** Copy that a provider can override so the message names its own service. */
export type KeyMessages = {
  invalid_user_key: string;
  user_key_required: string;
  missing_key: string;
};

/**
 * A visitor key, when present, is used exclusively. A rejected visitor key
 * must not fall through to the server key and spend the owner's quota.
 *
 * Shared by every provider so Gemini and AtlasCloud behave identically.
 */
export function decideKey(input: {
  userKeyHeader: string | null;
  serverKey: string | undefined;
  requireUserKey: boolean;
  messages?: Partial<KeyMessages>;
}): KeyDecision {
  const userKey = normalizeUserKey(input.userKeyHeader);
  if (userKey) {
    if (!isPlausibleUserKey(userKey)) {
      return {
        ok: false,
        error: new AppError("invalid_user_key", 400, input.messages?.invalid_user_key),
      };
    }
    return { ok: true, apiKey: userKey, source: "user" };
  }

  if (input.requireUserKey) {
    return {
      ok: false,
      error: new AppError("user_key_required", 401, input.messages?.user_key_required),
    };
  }

  const serverKey = input.serverKey?.trim() ?? "";
  if (!serverKey) {
    return { ok: false, error: new AppError("missing_key", 503, input.messages?.missing_key) };
  }

  return { ok: true, apiKey: serverKey, source: "server" };
}
