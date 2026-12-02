export const USER_KEY_HEADER = "x-gemini-api-key";

/** Printable ASCII, no spaces. Long enough to be a real key, short enough to reject payloads. */
const USER_KEY_PATTERN = /^[\x21-\x7E]{20,200}$/;

export function isPlausibleUserKey(value: string): boolean {
  return USER_KEY_PATTERN.test(value.trim());
}

export function normalizeUserKey(header: string | null): string {
  return header?.trim() ?? "";
}
