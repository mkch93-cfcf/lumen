"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Toaster } from "@/components/ui/sonner";
import {
  clearStoredUserKey,
  getUserKeyServerSnapshot,
  getUserKeySnapshot,
  saveStoredUserKey,
  subscribeUserKey,
} from "@/lib/gemini/key-store";
import { USER_KEY_HEADER, isPlausibleUserKey } from "@/lib/gemini/user-key";
import { clientReady, serverNotReady, subscribeToNothing } from "@/lib/hydration";

export type PublicConfig = {
  requireUserKey: boolean;
  serverKeyAvailable: boolean;
  mock: boolean;
  textModel: string;
  imageModel: string;
};

type KeyContextValue = {
  ready: boolean;
  userKey: string;
  config: PublicConfig | null;
  saveUserKey: (key: string) => void;
  clearUserKey: () => void;
};

const KeyContext = createContext<KeyContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const userKey = useSyncExternalStore(
    subscribeUserKey,
    getUserKeySnapshot,
    getUserKeyServerSnapshot,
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
    saveStoredUserKey(key);
  }, []);

  const clearUserKey = useCallback(() => {
    clearStoredUserKey();
  }, []);

  const value = useMemo(
    () => ({ ready, userKey, config, saveUserKey, clearUserKey }),
    [ready, userKey, config, saveUserKey, clearUserKey],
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
  const { userKey } = useKeyStatus();
  return useCallback(
    (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (userKey && isPlausibleUserKey(userKey)) {
        headers.set(USER_KEY_HEADER, userKey);
      }
      if (init.body && !headers.has("content-type")) {
        headers.set("content-type", "application/json");
      }
      return fetch(path, { ...init, headers });
    },
    [userKey],
  );
}
