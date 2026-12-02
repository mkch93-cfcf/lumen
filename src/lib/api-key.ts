/**
 * Provider-agnostic key shape checks. This module stays free of server-only
 * imports and of the Gemini SDK so browser code can use it without pulling
 * either into the client bundle.
 */

/** Printable ASCII, no spaces. Long enough to be a real key, short enough to reject payloads. */
const API_KEY_PATTERN = /^[\x21-\x7E]{20,200}$/;

export function isPlausibleUserKey(value: string): boolean {
  return API_KEY_PATTERN.test(value.trim());
}

export function normalizeUserKey(header: string | null): string {
  return header?.trim() ?? "";
}
