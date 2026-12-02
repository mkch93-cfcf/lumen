"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ATLASCLOUD_KEY_HEADER } from "@/lib/atlascloud/user-key";
import { atlascloudKeyStore, geminiKeyStore } from "@/lib/gemini/key-store";
import { USER_KEY_HEADER } from "@/lib/gemini/user-key";
import { isPlausibleUserKey } from "@/lib/api-key";
import { clientReady, serverNotReady, subscribeToNothing } from "@/lib/hydration";

export type PublicConfig = {
  requireUserKey: boolean;
  serverKeyAvailable: boolean;
  serverAtlasKeyAvailable: boolean;
  mock: boolean;
  atlasMock: boolean;
  textModel: string;
  imageModel: string;
  atlasModel: string;
  atlasTimeoutMs: number;
};

type KeyContextValue = {
  ready: boolean;
  userKey: string;
  atlasKey: string;
  config: PublicConfig | null;
  saveUserKey: (key: string) => void;
  clearUserKey: () => void;
  saveAtlasKey: (key: string) => void;
  clearAtlasKey: () => void;
};

const KeyContext = createContext<KeyContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const userKey = useSyncExternalStore(
    geminiKeyStore.subscribe,
    geminiKeyStore.getSnapshot,
    geminiKeyStore.getServerSnapshot,
  );
  const atlasKey = useSyncExternalStore(
    atlascloudKeyStore.subscribe,
    atlascloudKeyStore.getSnapshot,
    atlascloudKeyStore.getServerSnapshot,
  );
  const ready = useSyncExternalStore(subscribeToNothing, clientReady, serverNotReady);
  const [config, setConfig] = useState<PublicConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/config")
      .then((response) => response.json())
      .then((data: PublicConfig) => {
        if (!cancelled) setConfig(data);
      })
      .catch(() => {
        if (!cancelled) setConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveUserKey = useCallback((key: string) => {
    geminiKeyStore.save(key);
  }, []);

  const clearUserKey = useCallback(() => {
    geminiKeyStore.clear();
  }, []);

  const saveAtlasKey = useCallback((key: string) => {
    atlascloudKeyStore.save(key);
  }, []);

  const clearAtlasKey = useCallback(() => {
    atlascloudKeyStore.clear();
  }, []);

  const value = useMemo(
    () => ({ ready, userKey, atlasKey, config, saveUserKey, clearUserKey, saveAtlasKey, clearAtlasKey }),
    [ready, userKey, atlasKey, config, saveUserKey, clearUserKey, saveAtlasKey, clearAtlasKey],
  );

  return (
    <KeyContext.Provider value={value}>
      {children}
      <Toaster position="top-center" />
    </KeyContext.Provider>
  );
}

export function useKeyStatus() {
  const value = useContext(KeyContext);
  if (!value) throw new Error("useKeyStatus must be used within Providers");
  return value;
}

export function useApi() {
  const { userKey, atlasKey } = useKeyStatus();
  return useCallback(
    (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (userKey && isPlausibleUserKey(userKey)) {
        headers.set(USER_KEY_HEADER, userKey);
      }
      if (atlasKey && isPlausibleUserKey(atlasKey)) {
        headers.set(ATLASCLOUD_KEY_HEADER, atlasKey);
      }
      if (init.body && !headers.has("content-type")) {
        headers.set("content-type", "application/json");
      }
      return fetch(path, { ...init, headers });
    },
    [userKey, atlasKey],
  );
}
