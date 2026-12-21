import { useEffect } from 'react';
import { BrowseSearchParams } from '@/types/browse';

/**
 * Syncs "active search state" to sessionStorage
 * This allows F5 refresh to restore the current search, but tab close clears it.
 */

// Fields that represent "active search" (Tier 2)
// These are search criteria, not user preferences
const SEARCH_FIELDS: Array<keyof BrowseSearchParams> = [
  'name',
  'code',
  'oracleText',
  'artist',
  'colors',
  'colorIdentity',
  'types',
  'layouts',
  'borderColors',
  'frameStyles',
  'frameEffects',
  'releaseDate',
  'rarities',
  'sets',
  'stats',
  'setCategories',
  'setTypes',
  'completionStatus',
  'isReserved',
  'isFullArt',
  'formatsLegal',
  'formatsLegalIncludeBanned',
  'includeBadDataOnly',
  'selectedGoalId',
  'selectedLocationId',
  'selectedListId',
  'includeChildLocations',
  'showGoals',
  // Note: NOT including sort, checkboxes, pagination (those are preferences in localStorage)
];

interface SearchStateSyncOptions {
  searchParams: BrowseSearchParams;
  view: 'cards' | 'sets';
  enabled: boolean;
}

/**
 * Extract only search fields from search params
 */
function extractSearchState(searchParams: BrowseSearchParams): Partial<BrowseSearchParams> {
  const searchState: Partial<BrowseSearchParams> = {};

  for (const field of SEARCH_FIELDS) {
    const value = searchParams[field];
    if (value !== undefined && value !== null) {
      // Only include non-empty values
      if (typeof value === 'object') {
        // For objects, check if they have meaningful content
        if (Array.isArray(value)) {
          if (value.length === 0) continue;
        } else {
          // For filter objects (colors, types, etc.)
          const obj = value as Record<string, unknown>;
          const hasContent = Object.values(obj).some((v) => {
            if (Array.isArray(v)) return v.length > 0;
            if (typeof v === 'boolean') return v;
            return v !== undefined && v !== null;
          });
          if (!hasContent) continue;
        }
      }
      // Use type assertion to assign the value
      (searchState as any)[field] = value;
    }
  }

  return searchState;
}

/**
 * Load search state from sessionStorage
 */
export function loadSearchState(view: 'cards' | 'sets'): Partial<BrowseSearchParams> | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const key = `mtgcb_search_state_${view}`;
    const stored = sessionStorage.getItem(key);
    if (!stored) return null;
    return JSON.parse(stored) as Partial<BrowseSearchParams>;
  } catch (error) {
    console.warn('Failed to load search state from sessionStorage:', error);
    return null;
  }
}

/**
 * Save search state to sessionStorage
 *
 * @param view - The view being saved ('cards' or 'sets')
 * @param searchParams - The search parameters to save
 * @param activeView - The currently active view (only remove sessionStorage when clearing active view)
 */
export function saveSearchState(
  view: 'cards' | 'sets',
  searchParams: BrowseSearchParams,
  activeView?: 'cards' | 'sets',
): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const key = `mtgcb_search_state_${view}`;
    const searchState = extractSearchState(searchParams);

    // If search state is empty
    if (Object.keys(searchState).length === 0) {
      // Check if sessionStorage has existing data for this view
      const existingData = sessionStorage.getItem(key);

      if (existingData) {
        // Only remove sessionStorage if we're clearing the ACTIVE view
        // This prevents clearing inactive view's sessionStorage when switching views
        if (activeView === view) {
          sessionStorage.removeItem(key);
        }
      }
      return;
    }

    sessionStorage.setItem(key, JSON.stringify(searchState));
  } catch (error) {
    console.warn('Failed to save search state to sessionStorage:', error);
  }
}

/**
 * Clear search state from sessionStorage
 */
export function clearSearchState(view: 'cards' | 'sets'): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const key = `mtgcb_search_state_${view}`;
    sessionStorage.removeItem(key);
  } catch (error) {
    console.warn('Failed to clear search state from sessionStorage:', error);
  }
}

/**
 * Clear all search state from sessionStorage
 * Use this when logging out or switching users to prevent
 * user-specific data (goalId, locationId) from persisting
 */
export function clearAllSearchState(): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    sessionStorage.removeItem('mtgcb_search_state_cards');
    sessionStorage.removeItem('mtgcb_search_state_sets');
  } catch (error) {
    console.warn('Failed to clear all search state from sessionStorage:', error);
  }
}

/**
 * Clear a specific field from search state in sessionStorage
 * Useful for clearing contextual filters (like sets filter on set pages)
 */
export function clearSpecificSearchField(view: 'cards' | 'sets', field: keyof BrowseSearchParams): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const key = `mtgcb_search_state_${view}`;
    const stored = sessionStorage.getItem(key);
    if (!stored) return;

    const searchState = JSON.parse(stored) as Partial<BrowseSearchParams>;
    delete searchState[field];

    // If search state is now empty, remove the key entirely
    if (Object.keys(searchState).length === 0) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(searchState));
    }
  } catch (error) {
    console.warn('Failed to clear specific search field from sessionStorage:', error);
  }
}

/**
 * Remove the selected goal (and its showGoals filter) from both views' stored search state.
 * Pass a goalId to remove it only when that goal is the stored one.
 */
export function forgetStoredGoal(goalId?: number): void {
  for (const view of ['cards', 'sets'] as const) {
    const stored = loadSearchState(view);
    if (stored?.selectedGoalId == null) continue;
    if (goalId !== undefined && stored.selectedGoalId !== goalId) continue;
    clearSpecificSearchField(view, 'selectedGoalId');
    clearSpecificSearchField(view, 'showGoals');
  }
}

// Fields that the browse slice keeps synchronized between cardsSearchParams and
// setsSearchParams (setSelectedGoalId / setShowGoals / setSelectedLocationId /
// setIncludeChildLocations all write to both). sessionStorage only persists the
// active view, so these need to be mirrored to the inactive view's stored state
// to prevent stale values from rehydrating on navigation.
export const SHARED_CROSS_VIEW_FIELDS: ReadonlyArray<keyof BrowseSearchParams> = [
  'selectedGoalId',
  'selectedLocationId',
  'selectedListId',
  'includeChildLocations',
  'showGoals',
];

/**
 * Mirror the SHARED_CROSS_VIEW_FIELDS from `source` into the sessionStorage entry
 * for `view`, leaving all other fields in storage untouched. Used to keep the
 * inactive view's stored state in sync after a goal/location/showGoals change.
 */
export function syncSharedFieldsToStorage(
  view: 'cards' | 'sets',
  source: Partial<BrowseSearchParams>,
): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    const key = `mtgcb_search_state_${view}`;
    const stored = sessionStorage.getItem(key);
    const parsed: Partial<BrowseSearchParams> = stored ? JSON.parse(stored) : {};

    let mutated = false;
    for (const field of SHARED_CROSS_VIEW_FIELDS) {
      const sourceValue = source[field];
      const isUnset =
        sourceValue === undefined ||
        sourceValue === null ||
        sourceValue === '' ||
        (Array.isArray(sourceValue) && sourceValue.length === 0);

      if (isUnset) {
        if (field in parsed) {
          delete parsed[field];
          mutated = true;
        }
      } else if (parsed[field] !== sourceValue) {
        (parsed as Record<string, unknown>)[field] = sourceValue;
        mutated = true;
      }
    }

    if (!mutated) return;

    if (Object.keys(parsed).length === 0) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(parsed));
    }
  } catch (error) {
    console.warn('Failed to sync shared fields to sessionStorage:', error);
  }
}

/**
 * Hook to automatically sync search state to sessionStorage
 */
export function useSearchStateSync({ searchParams, view, enabled }: SearchStateSyncOptions) {
  useEffect(() => {
    if (!enabled) return;

    saveSearchState(view, searchParams);
  }, [searchParams, view, enabled]);
}
