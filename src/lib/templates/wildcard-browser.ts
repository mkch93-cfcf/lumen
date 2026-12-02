"use client";

import {
  createLocalStorageWildcardRepository,
  ensureDefaultWildcards,
  resetDefaultWildcards,
} from "./wildcard-storage";
import type { Wildcard } from "./wildcard-types";

const listeners = new Set<() => void>();
const empty: Wildcard[] = [];
let snapshot = empty;
let loaded = false;

function emit() {
  for (const listener of listeners) listener();
}

function read(): Wildcard[] {
  const storage = window.localStorage;
  return ensureDefaultWildcards(createLocalStorageWildcardRepository(storage), storage);
}

export function subscribeWildcards(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getWildcardsSnapshot() {
  if (!loaded) {
    snapshot = read();
    loaded = true;
  }
  return snapshot;
}

export function getWildcardsServerSnapshot() {
  return empty;
}

function refresh() {
  snapshot = read();
  loaded = true;
  emit();
}

export function saveStoredWildcard(wildcard: Wildcard) {
  createLocalStorageWildcardRepository(window.localStorage).save(wildcard);
  refresh();
}

export function removeStoredWildcard(id: string) {
  createLocalStorageWildcardRepository(window.localStorage).remove(id);
  refresh();
}

export function resetStoredWildcardDefaults() {
  resetDefaultWildcards(createLocalStorageWildcardRepository(window.localStorage));
  refresh();
}
