const STORAGE_KEY = "lumen.geminiApiKey";

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeUserKey(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getUserKeySnapshot() {
  return window.localStorage.getItem(STORAGE_KEY) ?? "";
}

export function getUserKeyServerSnapshot() {
  return "";
}

export function saveStoredUserKey(key: string) {
  window.localStorage.setItem(STORAGE_KEY, key);
  emit();
}

export function clearStoredUserKey() {
  window.localStorage.removeItem(STORAGE_KEY);
  emit();
}
