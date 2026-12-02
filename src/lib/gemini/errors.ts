import { ApiError } from "@google/genai";
import { MESSAGES } from "./messages";

export type ErrorCode = keyof typeof MESSAGES;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, status: number, message?: string) {
    super(message ?? MESSAGES[code]);
    this.name = "AppError";
    this.code = code;
    this.status = status;
  }
}

const KEY_PATTERN = /AIza[0-9A-Za-z\-_]{10,}/g;

export function redactSecrets(message: string, secrets: string[] = []): string {
  let out = message;
  for (const secret of secrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 8) {
      out = out.split(trimmed).join("[redacted]");
    }
  }
  return out.replace(KEY_PATTERN, "[redacted]");
}

function readStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) return error.status;
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
}

export function toAppError(error: unknown, secrets: string[] = []): AppError {
  if (error instanceof AppError) return error;

  const status = readStatus(error);
  const raw = redactSecrets(
    error instanceof Error ? error.message : "Unexpected error",
    secrets,
  );
  const lower = raw.toLowerCase();

  if (
    status === 429 ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted") ||
    lower.includes("resource exhausted")
  ) {
    return new AppError("quota", 429);
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api key") ||
    lower.includes("api_key") ||
    lower.includes("unauthenticated") ||
    lower.includes("permission denied")
  ) {
    return new AppError("invalid_key", 401);
  }

  if (
    lower.includes("safety") ||
    lower.includes("prohibited") ||
    lower.includes("block_reason") ||
    lower.includes("blocked")
  ) {
    return new AppError("safety", 400);
  }

  if (status === 400) return new AppError("bad_request", 400);
  return new AppError("upstream", 502);
}

export function errorBody(error: AppError) {
  return { error: { code: error.code, message: error.message } };
}
