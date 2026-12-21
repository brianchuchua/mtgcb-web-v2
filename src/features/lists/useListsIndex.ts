import { useCallback, useEffect, useState } from 'react';
import type { ListIndexSortBy, ListSortDirection } from '@/api/lists/types';
import { safeLocalStorage } from '@/utils/browser/safeStorage';

// What the lists page remembers between visits: how many lists to a page and the order. The
// page number, the find box and the kind filter start fresh each visit.
const STORAGE_KEY = 'mtgcb-lists-index';
// Nine to a page, as the goals page starts (Brian, 2026-12-20): three rows of three.
export const LISTS_PAGE_SIZES = [9, 18, 36, 72];
export const LISTS_PAGE_SIZE_DEFAULT = 9;

interface Stored {
  pageSize: number;
  sortBy: ListIndexSortBy;
  sortDirection: ListSortDirection;
}

// Names start A to Z, edits with the newest. Mirrors defaultIndexDirection in mtgcb-api-v3.
export const defaultListsDirection = (sortBy: ListIndexSortBy): ListSortDirection => (sortBy === 'edited' ? 'desc' : 'asc');

const DEFAULTS: Stored = { pageSize: LISTS_PAGE_SIZE_DEFAULT, sortBy: 'name', sortDirection: 'asc' };

export const readListsIndex = (raw: string | null): Stored => {
  try {
    const parsed = JSON.parse(raw ?? '{}') ?? {};
    const sortBy: ListIndexSortBy = parsed.sortBy === 'edited' ? 'edited' : 'name';
    return {
      pageSize: LISTS_PAGE_SIZES.includes(parsed.pageSize) ? parsed.pageSize : DEFAULTS.pageSize,
      sortBy,
      sortDirection: parsed.sortDirection === 'asc' || parsed.sortDirection === 'desc' ? parsed.sortDirection : defaultListsDirection(sortBy),
    };
  } catch {
    return DEFAULTS;
  }
};

export const useListsIndex = () => {
  const [stored, setStored] = useState<Stored>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(1);

  // Read after mount, so the server's draw and the browser's first draw agree.
  useEffect(() => {
    setStored(readListsIndex(safeLocalStorage.getItem(STORAGE_KEY)));
    setReady(true);
  }, []);

  // Saved on the change, not in an effect: an effect would write the defaults back on mount.
  const save = useCallback((change: Partial<Stored>) => {
    setStored((current) => {
      const next = { ...current, ...change };
      safeLocalStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setPage(1);
  }, []);

  return {
    ...stored,
    // False until the stored choices are read, so the page does not ask for the default order
    // first and the stored one a moment later.
    ready,
    page,
    setPage,
    setPageSize: (pageSize: number) => save({ pageSize }),
    // A new field starts the way it usually runs.
    setSortBy: (sortBy: ListIndexSortBy) => save({ sortBy, sortDirection: defaultListsDirection(sortBy) }),
    setSortDirection: (sortDirection: ListSortDirection) => save({ sortDirection }),
  };
};
