import { AppError } from "./errors";
import { isPlausibleUserKey, normalizeUserKey } from "./user-key";

export { USER_KEY_HEADER } from "./user-key";

export type KeyDecision =
  | { ok: true; apiKey: string; source: "user" | "server" }
  | { ok: false; error: AppError };

/**
 * A visitor key, when present, is used exclusively. A rejected visitor key
 * must not fall through to the server key and spend the owner's quota.
 */
export function decideKey(input: {
  userKeyHeader: string | null;
  serverKey: string | undefined;
  requireUserKey: boolean;
}): KeyDecision {
  const userKey = normalizeUserKey(input.userKeyHeader);
  if (userKey) {
    if (!isPlausibleUserKey(userKey)) {
      return { ok: false, error: new AppError("invalid_user_key", 400) };
    }
    return { ok: true, apiKey: userKey, source: "user" };
  }

  if (input.requireUserKey) {
    return { ok: false, error: new AppError("user_key_required", 401) };
  }

  const serverKey = input.serverKey?.trim() ?? "";
  if (!serverKey) {
    return { ok: false, error: new AppError("missing_key", 503) };
  }

  return { ok: true, apiKey: serverKey, source: "server" };
}
