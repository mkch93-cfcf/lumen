"use client";

import { useSyncExternalStore } from "react";
import { coerceImageSettings, DEFAULT_IMAGE_SETTINGS, type ImageSettings } from "@/lib/image-settings";

const SETTINGS_KEY = "lumen.imageSettings.v2";
const LEGACY_SETTINGS_KEY = "lumen.imageSettings.v1";
const CHAT_SEARCH_KEY = "lumen.chatGoogleSearch";

const listeners = new Set<() => void>();
let imageSnapshot: ImageSettings = DEFAULT_IMAGE_SETTINGS;
let chatSearchSnapshot = false;

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeImageSettings(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function parse(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

/** Reads v2, falling back to the v1 flat shape so a saved choice survives. */
function readStored(): unknown {
  const current = window.localStorage.getItem(SETTINGS_KEY);
  if (current !== null) return parse(current);
  return parse(window.localStorage.getItem(LEGACY_SETTINGS_KEY));
}

export function readImageSettings(): ImageSettings {
  const next = coerceImageSettings(readStored());
  if (JSON.stringify(next) !== JSON.stringify(imageSnapshot)) imageSnapshot = next;
  return imageSnapshot;
}

export function writeImageSettings(next: ImageSettings) {
  imageSnapshot = coerceImageSettings(next);
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(imageSnapshot));
  emit();
}

export function useImageSettings(): ImageSettings {
  return useSyncExternalStore(subscribeImageSettings, readImageSettings, () => DEFAULT_IMAGE_SETTINGS);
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
