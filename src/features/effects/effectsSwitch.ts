'use client';

import { useSyncExternalStore } from 'react';
import { safeLocalStorage } from '@/utils/browser/safeStorage';

// Whether this browser shows effects, for every collection and every effect. It is about the
// person looking and not the account, so it stays in the browser and works logged out.
export const EFFECTS_SWITCH_KEY = 'mtgcb-effects';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

// Kept here too, so the switch works for the visit when the browser refuses storage.
let picked: boolean | null = null;
const listeners = new Set<() => void>();

export const setEffectsOn = (on: boolean) => {
  safeLocalStorage.setItem(EFFECTS_SWITCH_KEY, on ? 'on' : 'off');
  picked = on;
  listeners.forEach((listener) => listener());
};

// Until someone picks, effects are on unless the system asks for less motion.
export const areEffectsOn = (): boolean => {
  if (picked !== null) return picked;
  const saved = safeLocalStorage.getItem(EFFECTS_SWITCH_KEY);
  if (saved === 'on' || saved === 'off') return saved === 'on';
  return !window.matchMedia(REDUCED_MOTION).matches;
};

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  // Another tab changed it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== EFFECTS_SWITCH_KEY && event.key !== null) return;
    picked = null;
    listener();
  };
  listeners.add(listener);
  query.addEventListener('change', listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    query.removeEventListener('change', listener);
    window.removeEventListener('storage', onStorage);
  };
};

export const useEffectsOn = (): boolean => useSyncExternalStore(subscribe, areEffectsOn, () => false);
