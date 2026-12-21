'use client';

import { useSyncExternalStore } from 'react';

// Who a visitor is on gift lists. They have no account, so the first time this browser marks a
// card as bought it makes up an id and a secret and keeps them here. Anyone with the link can
// mark a card; only the browser holding the secret can undo that mark.
//
// The id is sent when a shared list is read, so the page can show which marks are this
// browser's. It is not a secret. The secret is only ever sent with a mark or an undo.
export interface GiftMarker {
  markerId: string;
  markerSecret: string;
}

export const GIFT_MARKER_KEY = 'mtgcb_gift_marker';
export const GIFT_MARKER_ID_PATTERN = /^[0-9a-f]{32}$/;
export const GIFT_MARKER_SECRET_PATTERN = /^[0-9a-f]{64}$/;
const CHANGE_EVENT = 'mtgcb-gift-marker-change';

// Anything in storage that is not exactly a marker is treated as no marker.
export const parseGiftMarker = (raw: string | null | undefined): GiftMarker | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    const { markerId, markerSecret } = value ?? {};
    if (typeof markerId !== 'string' || typeof markerSecret !== 'string') return null;
    if (!GIFT_MARKER_ID_PATTERN.test(markerId) || !GIFT_MARKER_SECRET_PATTERN.test(markerSecret)) return null;
    return { markerId, markerSecret };
  } catch {
    return null;
  }
};

const randomHex = (bytes: number): string =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );

export const newGiftMarker = (): GiftMarker => ({ markerId: randomHex(16), markerSecret: randomHex(32) });

// Where storage is blocked (some private windows) the marker lasts until the page is closed, so
// a mark can still be undone straight away.
let unsavedMarker: GiftMarker | null = null;

const readRaw = (): string | null => {
  try {
    return window.localStorage.getItem(GIFT_MARKER_KEY);
  } catch {
    return null;
  }
};

export const readGiftMarker = (): GiftMarker | null =>
  typeof window === 'undefined' ? null : (parseGiftMarker(readRaw()) ?? unsavedMarker);

// The marker to send with a mark or an undo. Made on first use, not on first visit.
export const giftMarkerForMarking = (): GiftMarker => {
  const stored = typeof window === 'undefined' ? null : parseGiftMarker(readRaw());
  if (stored) return stored;
  const marker = unsavedMarker ?? newGiftMarker();
  unsavedMarker = marker;
  try {
    window.localStorage.setItem(GIFT_MARKER_KEY, JSON.stringify(marker));
  } catch {
    // Kept in memory only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return marker;
};

const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};

const getSnapshot = (): string | null => readGiftMarker()?.markerId ?? null;
const getServerSnapshot = (): string | null => null;

// This browser's marker id, or undefined when it has never marked a card.
export const useGiftMarkerId = (): string | undefined =>
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) ?? undefined;
