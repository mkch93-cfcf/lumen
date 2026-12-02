"use client";

import { useSyncExternalStore } from "react";
import { coerceImageRequest, type ImageRequest } from "@/lib/gemini/image-capabilities";
import { DEFAULT_IMAGE_MODEL } from "@/lib/gemini/models";

const IMAGE_KEY = "lumen.imageSettings.v1";
const CHAT_SEARCH_KEY = "lumen.chatGoogleSearch";

const listeners = new Set<() => void>();
const serverSnapshot = coerceImageRequest({ model: DEFAULT_IMAGE_MODEL });
let imageSnapshot: ImageRequest = serverSnapshot;
let chatSearchSnapshot = false;

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeImageSettings(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readRaw(): Partial<ImageRequest> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(IMAGE_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as Partial<ImageRequest>) : {};
  } catch {
    return {};
  }
}

export function readImageSettings(): ImageRequest {
  const next = coerceImageRequest(readRaw(), DEFAULT_IMAGE_MODEL);
  if (JSON.stringify(next) !== JSON.stringify(imageSnapshot)) imageSnapshot = next;
  return imageSnapshot;
}

export function writeImageSettings(next: ImageRequest) {
  imageSnapshot = coerceImageRequest(next, next.model);
  window.localStorage.setItem(IMAGE_KEY, JSON.stringify(imageSnapshot));
  emit();
}

export function useImageSettings(): ImageRequest {
  return useSyncExternalStore(subscribeImageSettings, readImageSettings, () => serverSnapshot);
}

export function readChatGoogleSearch(): boolean {
  const next = window.localStorage.getItem(CHAT_SEARCH_KEY) === "1";
  chatSearchSnapshot = next;
  return chatSearchSnapshot;
}

export function writeChatGoogleSearch(enabled: boolean) {
  chatSearchSnapshot = enabled;
  window.localStorage.setItem(CHAT_SEARCH_KEY, enabled ? "1" : "0");
  emit();
}

export function useChatGoogleSearch(): boolean {
  return useSyncExternalStore(subscribeImageSettings, readChatGoogleSearch, () => false);
}
