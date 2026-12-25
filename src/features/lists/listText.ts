import type { ListEntry, ListSettings, ListTracking, ListType, ListVisibility } from '@/api/lists/types';
import { MoneyFormatter, formatMoney } from '@/utils/money';

// A list is one generic thing. The kind only changes wording, totals, the buy button and sharing.
export interface ListTypeInfo {
  label: string;
  // What a tick means on this kind: the column header and the title of the finished section.
  tick: string;
  quantity: string;
  left: string;
  doneWord: string;
  cost: string;
  about: string;
}

export const LIST_TYPES: ListType[] = ['plain', 'wishlist', 'trade'];

export const LIST_TYPE_INFO: Record<ListType, ListTypeInfo> = {
  plain: {
    label: 'Plain List',
    tick: 'Done',
    // Not "Qty": that reads as how many you own. This is how many are on the list.
    quantity: 'On list',
    left: 'left',
    doneWord: 'done',
    cost: 'List value',
    about: 'A general list of cards. Favorites, ideas, or cards to look into.',
  },
  wishlist: {
    label: 'Wishlist',
    tick: 'Acquired',
    quantity: 'Want',
    left: 'still wanted',
    doneWord: 'acquired',
    cost: 'Cost to buy',
    about: 'Cards you want to buy or trade for. Can be shared as a gift list.',
  },
  trade: {
    label: 'Trade List',
    tick: 'Traded',
    quantity: 'Offering',
    left: 'up for trade',
    doneWord: 'traded',
    cost: 'Trade value',
    about: 'Cards you want to sell or trade away.',
  },
};

// The answers to trackingQuestion, so each one finishes the same sentence.
// A list that keeps no track ('off') is never asked, so it has no answer here.
export const TRACKING_LABEL: Record<Exclude<ListTracking, 'off'>, string> = {
  ticks: 'When I check it off',
  collection: 'When it is in my collection',
};

export const TRACKING_HELP: Record<Exclude<ListTracking, 'off'>, string> = {
  ticks: 'Each card gets a checkbox.',
  collection: 'Add the card to your collection and it is marked here.',
};

// Asked in the kind's own word: acquired, traded or done.
export const trackingQuestion = (type: ListType): string =>
  `When does a card count as ${LIST_TYPE_INFO[type].doneWord}?`;

// A card's note, in the table and on a tile. The theme's secondary colour (purple): grey was
// easy to miss, and green, amber, red and blue already mean something in a row.
export const NOTE_COLOR = 'secondary.main';

// The word over a list's amounts. Your own wishlist says "Want"; someone else's says "Wants",
// as in "Manath wants" (Brian, 2026-12-14). The other kinds read the same either way.
export const quantityWord = (type: ListType, visitor: boolean): string =>
  visitor && type === 'wishlist' ? 'Wants' : LIST_TYPE_INFO[type].quantity;

export const VISIBILITY_LABEL: Record<ListVisibility, string> = {
  private: 'Private',
  link: 'Shared link',
};

// Mirrors trackingFor in mtgcb-api-v3. A list's kind decides how it keeps track (2026-12-12): a
// plain list never does, a trade list is always checked off, and only a wishlist chooses, between
// reading the collection (the default) and being checked off.
export const trackingFor = (type: ListType, asked?: ListTracking): ListTracking => {
  if (type === 'plain') return 'off';
  if (type === 'trade') return 'ticks';
  return asked === 'ticks' ? 'ticks' : 'collection';
};

export const defaultTrackingFor = (type: ListType): ListTracking => trackingFor(type);

// The answers a kind may pick from. One answer is no question, so nothing is asked.
export const trackingOptionsFor = (type: ListType): Exclude<ListTracking, 'off'>[] =>
  type === 'wishlist' ? ['collection', 'ticks'] : [];

export const trackHeader = (list: Pick<ListSettings, 'type' | 'tracking'>): string =>
  list.tracking === 'collection' ? 'Have' : LIST_TYPE_INFO[list.type].tick;

export const doneLabel = (list: Pick<ListSettings, 'type' | 'tracking'>): string =>
  list.tracking === 'collection' ? 'Has it' : LIST_TYPE_INFO[list.type].tick;

// A component passes the formatter from useMoney(), so it draws again when the currency changes.
export const money = (value: number | null | undefined, format: MoneyFormatter = formatMoney): string =>
  format(value ?? 0);

// The price of one card. A card with no price shows a dash, the way the card pages do, not $0.00.
export const priceText = (value: number | null | undefined, format: MoneyFormatter = formatMoney): string =>
  value ? format(value) : '\u2014';

export const cardCount = (count: number): string => `${count} ${count === 1 ? 'card' : 'cards'}`;

// "4", "2 foil" or "4 + 1 foil".
export const quantityText = (regular: number, foil: number): string => {
  if (foil <= 0) return `${regular}`;
  if (regular <= 0) return `${foil} foil`;
  return `${regular} + ${foil} foil`;
};

// The same amount with each finish named: "4 regular", "2 foil" or "4 regular + 1 foil". For
// visitors, who cannot be expected to know that a bare number means regular copies: someone
// buying a gift has to know which finish is wanted (Brian, 2026-12-14).
export const finishText = (regular: number, foil: number): string => {
  if (foil <= 0) return `${regular} regular`;
  if (regular <= 0) return `${foil} foil`;
  return `${regular} regular + ${foil} foil`;
};

// A card's name on a list. A printing with a name of its own printed on it says both, the way
// edit cards and the goal card picker do: "Ragavan, Nimble Pilferer (Zidane Tribal)". The API
// sends no flavor name for a card wanted in any printing. Some cards already carry it in their
// name ("Orb of the Emissary - Alhammarret's Archive"), and those are left as they are.
export const entryName = (entry: Pick<ListEntry, 'name' | 'flavorName'>): string => {
  const flavor = entry.flavorName?.trim();
  if (!flavor || entry.name.toLowerCase().includes(flavor.toLowerCase())) return entry.name;
  return `${entry.name} (${flavor})`;
};

// "Mythic", "Rare". Null for a card wanted in any printing: its rarity depends on the printing.
export const rarityText = (entry: Pick<ListEntry, 'printing' | 'rarity'>): string | null =>
  entry.printing === 'any' || !entry.rarity ? null : entry.rarity.charAt(0).toUpperCase() + entry.rarity.slice(1);

export const printingText = (entry: Pick<ListEntry, 'printing' | 'setName' | 'collectorNumber'>): string =>
  entry.printing === 'any'
    ? 'Any printing'
    : [entry.setName, entry.collectorNumber ? `#${entry.collectorNumber}` : ''].filter(Boolean).join(' ');

// The API returns timestamps as "2026-11-19 10:00:00.000" in UTC.
export const parseApiDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatListDate = (value: string | null | undefined): string => {
  const date = parseApiDate(value);
  return date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};

// "Dec 12, 2026" in the reader's own date order. Shown in a row only while the list is sorted
// by date added, so the order has something on screen to explain it.
export const addedText = (addedAt: string | null | undefined): string | null => {
  const date = addedAt ? new Date(addedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

// "Market price", "Low price": which of TCGplayer's prices a list's money is in. Shown beside a
// list's total, for the owner and for visitors, so nobody has to open the settings to know.
export const priceTypeText = (priceType: string): string => {
  const word = priceType.toLowerCase();
  const known = ['market', 'low', 'average', 'high'].includes(word) ? word : 'market';
  return `${known.charAt(0).toUpperCase()}${known.slice(1)} price`;
};
