/**
 * Numeric validation limits that mirror the API's request-body schema bounds.
 * Keep in sync with mtgcb-api-v3 CLAUDE.md "Numeric Limits" section.
 */

// The API rejects card search text (name, rules text, artist) longer than this with a 400.
export const SEARCH_TEXT_MAX_LENGTH = 2000;

export const COLLECTION_QUANTITY_MIN = 0;
export const COLLECTION_QUANTITY_MAX = 9999;

export const COLLECTION_QUANTITY_DELTA_MIN = -9999;
export const COLLECTION_QUANTITY_DELTA_MAX = 9999;

export const GOAL_TARGET_QUANTITY_MIN = 1;
export const GOAL_TARGET_QUANTITY_MAX = 9999;

export const clampCollectionQuantity = (value: number): number =>
  Math.min(COLLECTION_QUANTITY_MAX, Math.max(COLLECTION_QUANTITY_MIN, value));

export const clampCollectionQuantityDelta = (value: number): number =>
  Math.min(COLLECTION_QUANTITY_DELTA_MAX, Math.max(COLLECTION_QUANTITY_DELTA_MIN, value));

export const clampGoalTargetQuantity = (value: number): number =>
  Math.min(GOAL_TARGET_QUANTITY_MAX, Math.max(GOAL_TARGET_QUANTITY_MIN, value));

// Lists use the same bounds as goals and locations (mtgcb-api-v3 src/features/lists/types.ts).
export const LIST_NAME_MAX_LENGTH = 255;
export const LIST_NOTE_MAX_LENGTH = 1000;
export const LIST_ENTRY_NOTE_MAX_LENGTH = 1000;
export const LIST_QUANTITY_MIN = 0;
export const LIST_QUANTITY_MAX = 9999;
export const LIST_MASS_CARD_IDS_MAX = 500;
// Different cards on one list, whatever their quantities. The API refuses more.
export const LIST_CARDS_MAX = 500;
export const LISTS_PER_USER_MAX = 500;

export const clampListQuantity = (value: number): number =>
  Math.min(LIST_QUANTITY_MAX, Math.max(LIST_QUANTITY_MIN, Number.isFinite(value) ? Math.trunc(value) : 0));
