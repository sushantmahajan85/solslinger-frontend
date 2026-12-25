'use client';

import { useCallback, useSyncExternalStore } from 'react';

// Sandbox mode is each player's own switch, remembered in this browser only. It never changes what the server
// does for anyone else: a sandbox payment moves no tokens and is listed apart from real receipts.
// A sandbox Posse Pass or Pardon does take effect on the player's own account.
const KEY = 'solslinger.sandbox';
const listeners = new Set<() => void>();

const read = () => {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
  };
};

/** The sandbox switch: [on, setOn]. Always off on the server render, so the page hydrates cleanly. */
export function useSandbox(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const set = useCallback((next: boolean) => {
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      // Storage can be unavailable (private mode); the switch then lasts until the page is reloaded.
    }
    listeners.forEach((notify) => notify());
  }, []);
  return [on, set];
}
