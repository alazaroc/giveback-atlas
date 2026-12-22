"use client";
import { useSyncExternalStore } from "react";
import { ME_KEY } from "./boot";

/**
 * Who is signed in, remembered in this browser so the header knows it on the first paint (no "Sign in" flash).
 * It is only a hint for the UI: every page that needs an account still checks the session.
 */
export interface Me {
  name: string;
  slug: string;
  avatarVersion: number;
  /** The sign-in provider's photo (Google), shown until the person uploads their own. */
  providerImage: string | null;
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedValue: Me | null = null;

function read(): Me | null {
  const raw = window.localStorage.getItem(ME_KEY);
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  try {
    cachedValue = raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    cachedValue = null;
  }
  return cachedValue;
}

function notify() {
  for (const listener of listeners) listener();
}

export function rememberMe(me: Me | null): void {
  if (me) window.localStorage.setItem(ME_KEY, JSON.stringify(me));
  else window.localStorage.removeItem(ME_KEY);
  document.documentElement.dataset.auth = me ? "in" : "out";
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === ME_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** `undefined` while rendering on the server (unknown), then the remembered person or `null`. */
export function useMe(): Me | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
