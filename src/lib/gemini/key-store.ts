const GEMINI_KEY = "lumen.geminiApiKey";
const ATLASCLOUD_KEY = "lumen.atlascloudApiKey";

type KeyStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string;
  getServerSnapshot: () => string;
  save: (key: string) => void;
  clear: () => void;
};

/** One localStorage-backed store per provider, all with the same shape. */
function createKeyStore(storageKey: string): KeyStore {
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => window.localStorage.getItem(storageKey) ?? "",
    getServerSnapshot: () => "",
    save: (key) => {
      window.localStorage.setItem(storageKey, key);
      emit();
    },
    clear: () => {
      window.localStorage.removeItem(storageKey);
      emit();
    },
  };
}

export const geminiKeyStore = createKeyStore(GEMINI_KEY);
export const atlascloudKeyStore = createKeyStore(ATLASCLOUD_KEY);
