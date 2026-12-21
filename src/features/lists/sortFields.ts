import type { ListSortBy, ListSortDirection } from '@/api/lists/types';

// A list is sorted by a field and a direction, picked apart: a "Sort" box and an "Order" box, as
// on Browse (2026-12-18). The API does the sorting and takes a direction for every field.
//
// What is stored is one word, as before the two were split: the field alone when it runs the way
// it starts ("name", "rarity"), or the field and a direction ("name-desc", "price-asc"). Price and
// date added always carry theirs, because "price-desc" and "added-asc" were saved before this.
export const SORT_FIELDS = ['name', 'collector', 'rarity', 'priority', 'manual', 'price', 'added'] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const SORT_CHOICES = [
  'name',
  'name-desc',
  'collector',
  'collector-desc',
  'rarity',
  'rarity-asc',
  'priority',
  'priority-asc',
  'manual',
  'price-desc',
  'price-asc',
  'added-desc',
  'added-asc',
] as const;
export type SortChoice = (typeof SORT_CHOICES)[number];

interface FieldInfo {
  sortBy: ListSortBy;
  label: string;
  // The direction a field starts on: A to Z, rarest first, most wanted first, dearest first,
  // newest first.
  first: ListSortDirection;
  // Stored with its direction even when that is the one it starts on.
  alwaysNamed?: boolean;
}

const FIELDS: Record<SortField, FieldInfo> = {
  name: { sortBy: 'name', label: 'Name', first: 'asc' },
  // By set, then by number. By number alone every set's number 1 would sit together.
  collector: { sortBy: 'collectorNumber', label: 'Set and collector number', first: 'asc' },
  rarity: { sortBy: 'rarity', label: 'Rarity', first: 'desc' },
  priority: { sortBy: 'priority', label: 'Priority', first: 'desc' },
  manual: { sortBy: 'manual', label: 'My custom order', first: 'asc' },
  price: { sortBy: 'price', label: 'Price', first: 'desc', alwaysNamed: true },
  added: { sortBy: 'added', label: 'Date added', first: 'desc', alwaysNamed: true },
};

export const sortFieldLabel = (field: SortField): string => FIELDS[field].label;

// The owner's own order has one direction: it is the order they made.
export const hasDirection = (field: SortField): boolean => field !== 'manual';

export const parseSort = (choice: string | null | undefined): { field: SortField; direction: ListSortDirection } => {
  const named = /^(.+)-(asc|desc)$/.exec(choice ?? '');
  const field = (named ? named[1] : choice) as SortField;
  if (!SORT_FIELDS.includes(field)) return { field: 'name', direction: 'asc' };
  if (!hasDirection(field)) return { field, direction: FIELDS[field].first };
  return { field, direction: named ? (named[2] as ListSortDirection) : FIELDS[field].first };
};

export const sortChoice = (field: SortField, direction?: ListSortDirection): SortChoice => {
  const info = FIELDS[field];
  const way = hasDirection(field) ? (direction ?? info.first) : info.first;
  return (way === info.first && !info.alwaysNamed ? field : `${field}-${way}`) as SortChoice;
};

export const sortParams = (choice: string | null | undefined): { sortBy: ListSortBy; sortDirection: ListSortDirection } => {
  const { field, direction } = parseSort(choice);
  return { sortBy: FIELDS[field].sortBy, sortDirection: direction };
};
