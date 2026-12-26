"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Map<string, Set<() => void>>();

function subscribeKey(key: string, onChange: () => void) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(onChange);

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);

  return () => {
    set.delete(onChange);
    if (set.size === 0) listeners.delete(key);
    window.removeEventListener("storage", onStorage);
  };
}

function notify(key: string) {
  const set = listeners.get(key);
  if (!set) return;
  for (const listener of set) {
    listener();
  }
}

function readDraft(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeDraft(key: string, value: string) {
  try {
    if (value === "") {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or access errors.
  }
}

export function useDraft(
  key: string,
): [string, (change: string | ((old: string) => string)) => void] {
  const subscribe = useCallback(
    (onChange: () => void) => subscribeKey(key, onChange),
    [key],
  );
  const getSnapshot = useCallback(() => readDraft(key), [key]);
  const text = useSyncExternalStore(subscribe, getSnapshot, () => "");

  const setText = useCallback(
    (change: string | ((old: string) => string)) => {
      const current = readDraft(key);
      const next = typeof change === "function" ? change(current) : change;
      writeDraft(key, next);
      notify(key);
    },
    [key],
  );

  return [text, setText];
}
