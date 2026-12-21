import { useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import type { CardListMembership, ListType } from '@/api/lists/types';
import type { RootState } from '@/redux/store';

// The list a person last added a card to, kept in this browser. It is what the Add Card to
// List dialog and the mass panel start on. It is a convenience only: the API still
// decides whether the list exists and belongs to the caller.
export interface LastList {
  userId: number;
  id: number;
  name: string;
}

export const LAST_LIST_KEY = 'mtgcb_last_list';
export const LAST_LIST_KIND_KEY = 'mtgcb_last_list_kind';
const CHANGE_EVENT = 'mtgcb-last-list-change';
const LIST_KINDS: ListType[] = ['plain', 'wishlist', 'trade'];

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

export const parseLastList = (raw: string | null | undefined): LastList | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<LastList> | null;
    if (!value || !isPositiveInteger(value.userId) || !isPositiveInteger(value.id)) return null;
    if (typeof value.name !== 'string' || value.name.length === 0) return null;
    return { userId: value.userId, id: value.id, name: value.name };
  } catch {
    return null;
  }
};

export const parseLastListKind = (raw: string | null | undefined): ListType | null =>
  LIST_KINDS.includes(raw as ListType) ? (raw as ListType) : null;

// Which list the mass panel and the Add Card to List dialog start on: the last one used, or the
// only one there is.
export const preselectedListId = (lists: { id: number }[], lastList: LastList | null): number | null => {
  if (lastList && lists.some((list) => list.id === lastList.id)) return lastList.id;
  return lists.length === 1 ? lists[0].id : null;
};

const readItem = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeItem = (key: string, value: string | null) => {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Private windows and blocked storage: the chip simply stays as "Add to list".
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

export const rememberLastList = (list: { id: number; userId: number; name: string }) =>
  writeItem(LAST_LIST_KEY, JSON.stringify({ userId: list.userId, id: list.id, name: list.name }));

// With an id, only forgets when that list is the remembered one.
export const forgetLastList = (listId?: number) => {
  const current = parseLastList(readItem(LAST_LIST_KEY));
  if (!current || (listId !== undefined && current.id !== listId)) return;
  writeItem(LAST_LIST_KEY, null);
};

export const renameLastList = (listId: number, name: string) => {
  const current = parseLastList(readItem(LAST_LIST_KEY));
  if (current && current.id === listId && current.name !== name && name) rememberLastList({ ...current, name });
};

// Keeps the remembered name right after a rename, and drops a list that no longer exists.
export const reconcileLastList = (userId: number | undefined, lists: { id: number; name: string }[]) => {
  const current = parseLastList(readItem(LAST_LIST_KEY));
  if (!current || current.userId !== userId) return;
  const match = lists.find((list) => list.id === current.id);
  if (!match) {
    writeItem(LAST_LIST_KEY, null);
  } else if (match.name !== current.name) {
    rememberLastList({ ...current, name: match.name });
  }
};

export const rememberLastListKind = (kind: ListType) => writeItem(LAST_LIST_KIND_KEY, kind);

export const readLastListKind = (): ListType | null =>
  typeof window === 'undefined' ? null : parseLastListKind(readItem(LAST_LIST_KIND_KEY));

const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
};

// The snapshot is the stored string, which compares by value, so a re-read never loops.
const getSnapshot = (): string | null => readItem(LAST_LIST_KEY);
const getServerSnapshot = (): string | null => null;

export const useCurrentUserId = (): number | undefined =>
  useSelector((state: RootState) => state.auth.user?.userId);

// Null for anyone but the person who used the list: two accounts can share one browser.
export const useLastList = (): LastList | null => {
  const userId = useCurrentUserId();
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const stored = parseLastList(raw);
  return stored && userId !== undefined && stored.userId === Number(userId) ? stored : null;
};
