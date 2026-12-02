import {
  createLocalStorageTemplateRepository,
  ensureStarterTemplates,
} from "./storage";
import type { PromptTemplate } from "./types";

const listeners = new Set<() => void>();
const empty: PromptTemplate[] = [];
let snapshot = empty;
let loaded = false;

function emit() {
  for (const listener of listeners) listener();
}

function read(): PromptTemplate[] {
  const storage = window.localStorage;
  return ensureStarterTemplates(createLocalStorageTemplateRepository(storage), storage).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
}

export function subscribeTemplates(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTemplatesSnapshot() {
  if (!loaded) {
    snapshot = read();
    loaded = true;
  }
  return snapshot;
}

export function getTemplatesServerSnapshot() {
  return empty;
}

export function saveStoredTemplate(template: PromptTemplate) {
  createLocalStorageTemplateRepository(window.localStorage).save(template);
  snapshot = read();
  loaded = true;
  emit();
}

export function removeStoredTemplate(id: string) {
  createLocalStorageTemplateRepository(window.localStorage).remove(id);
  snapshot = read();
  loaded = true;
  emit();
}
