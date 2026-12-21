import { useState } from 'react';
import type { ListDetail } from '@/api/lists/types';
import { type SortChoice, type SortField, sortParams } from '@/features/lists/sortFields';

export type VisitorSortChoice = SortChoice;

// What a visitor starts on is the API's choice (`list.defaultSort`): the owner's own order once
// they have made one, otherwise the most wanted cards first.
export const visitorDefaultSort = (list: Pick<ListDetail, 'defaultSort'>): VisitorSortChoice => list.defaultSort ?? 'priority';

// The orders a visitor can pick. The API does the sorting. Price is offered only where the owner
// shares prices: the API would not sort by it otherwise.
export const visitorSortFields = (list: Pick<ListDetail, 'sharePrices'>): SortField[] => [
  'priority',
  'name',
  'collector',
  'rarity',
  'manual',
  ...(list.sharePrices ? (['price'] as const) : []),
  'added',
];

export const visitorManualLabel = (list: Pick<ListDetail, 'ownerUsername'>): string =>
  list.ownerUsername ? `${list.ownerUsername}'s order` : "Owner's order";

// The choice lasts for the visit. It is not the owner's own sort setting, which has "My order".
// Until the visitor picks, nothing is asked for and the API uses its default.
//
// `listKey` names the list (its id or share token). The choice is kept outside the component as
// well, because the page is drawn again from scratch when the window crosses the phone width
// (a phone turned on its side), and the choice would otherwise be lost.
const chosen = new Map<string, VisitorSortChoice>();

export const useVisitorSort = (listKey: string) => {
  const [sort, setSortState] = useState<VisitorSortChoice | null>(() => chosen.get(listKey) ?? null);
  const setSort = (value: VisitorSortChoice) => {
    chosen.set(listKey, value);
    setSortState(value);
  };
  const params = sort ? sortParams(sort) : { sortBy: undefined, sortDirection: undefined };
  return { sort, setSort, ...params };
};
