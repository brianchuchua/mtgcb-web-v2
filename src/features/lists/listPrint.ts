import type { ListEntry, ListPriceType, ListSettings } from '@/api/lists/types';
import type { PrintFact } from '@/components/print/PrintSheet';
import { fallbackPriceType } from '@/features/lists/components/PriceFallbackInfo';
import { buyLines, entryValue, haveQuantity, isEntryDone, totalQuantity } from '@/features/lists/listMath';
import { LIST_TYPE_INFO, entryName, finishText, printingText, quantityWord, rarityText } from '@/features/lists/listText';
import { MoneyFormatter, formatMoney } from '@/utils/money';

// Which cards go on paper: the ones still to get (or still up for trade), or the whole list.
export type PrintScope = 'left' | 'all';

export interface PrintOptions {
  scope: PrintScope;
  prices: boolean;
  notes: boolean;
  // A QR code that opens the list by its share link. Only a list shared by link has one.
  qr?: boolean;
}

export interface PrintRow {
  cardId: number;
  name: string;
  printing: string;
  // "Mythic", "Rare". Null for a card wanted in any printing: its rarity depends on the printing.
  rarity: string | null;
  // "2 regular", "1 foil" or "2 regular + 1 foil": a bare number would not say which finish.
  amount: string;
  copies: number;
  // What those copies cost together. Null when the card has no price.
  value: number | null;
  // The regular copies are priced at another price type than the one chosen: printed with an
  // asterisk. A foil price is never marked, as on screen.
  otherPriceType: boolean;
  note: string | null;
  // Finished on a list that keeps track: its box is printed checked.
  done: boolean;
  // "Acquired", "Traded", "1 of 2 acquired", or "1 foil acquired" when both finishes are wanted.
  // Null when none of it is finished.
  status: string | null;
}

type PrintList = Pick<ListSettings, 'type' | 'tracking'>;

// The column over the amounts, in the list's own word: "Want", "Wants" for a visitor, "Offering"
// or "On list". "Qty" did not say what was being counted.
export const printQuantityHeader = (list: Pick<ListSettings, 'type'>, visitor: boolean): string =>
  quantityWord(list.type, visitor);

// Where a card stands, for a sheet that prints the whole list. A sheet of what is left has
// nothing finished on it.
const printStatus = (list: PrintList, entry: ListEntry): Pick<PrintRow, 'done' | 'status'> => {
  const info = LIST_TYPE_INFO[list.type];
  if (isEntryDone(list, entry)) return { done: true, status: info.tick };
  const have = list.tracking === 'off' ? 0 : haveQuantity(entry);
  if (have <= 0) return { done: false, status: null };
  // Wanted in both finishes: "1 of 2 acquired" did not say which one (Brian, 2026-12-20).
  if (entry.quantityReg > 0 && entry.quantityFoil > 0) {
    const regular = Math.min(entry.haveReg, entry.quantityReg);
    const foil = Math.min(entry.haveFoil, entry.quantityFoil);
    return { done: false, status: `${finishText(regular, foil)} ${info.doneWord}` };
  }
  return { done: false, status: `${have} of ${totalQuantity(entry)} ${info.doneWord}` };
};

const toRow = (
  entry: ListEntry,
  regular: number,
  foil: number,
  status: Pick<PrintRow, 'done' | 'status'>,
  priceType?: ListPriceType | null,
): PrintRow => {
  const value = entryValue(entry, regular, foil);
  return {
    ...status,
    cardId: entry.cardId,
    name: entryName(entry),
    printing: printingText(entry),
    rarity: rarityText(entry),
    amount: finishText(regular, foil),
    copies: regular + foil,
    value: value > 0 ? Math.round(value * 100) / 100 : null,
    otherPriceType: regular > 0 && fallbackPriceType(entry, priceType ?? undefined) !== null,
    note: entry.note,
  };
};

// The rows in the order the page has them. "left" is what the Buy button would send: the
// amount on the list less what the owner has and less what is marked as bought.
export const printRows = (
  list: PrintList,
  entries: ListEntry[],
  scope: PrintScope,
  priceType?: ListPriceType | null,
): PrintRow[] =>
  scope === 'left'
    ? buyLines(list, entries).map((line) => toRow(line.entry, line.regular, line.foil, NOT_DONE, priceType))
    : entries.map((entry) => toRow(entry, entry.quantityReg, entry.quantityFoil, printStatus(list, entry), priceType));

const NOT_DONE = { done: false, status: null } as const;

export const printCopies = (rows: PrintRow[]): number => rows.reduce((sum, row) => sum + row.copies, 0);

export const printValue = (rows: PrintRow[]): number =>
  Math.round(rows.reduce((sum, row) => sum + (row.value ?? 0), 0) * 100) / 100;

// The two only differ on a list that keeps track and has something finished or bought.
// Where they are the same there is nothing to choose.
export const hasPrintScopeChoice = (list: PrintList, entries: ListEntry[]): boolean => {
  const left = printRows(list, entries, 'left');
  return left.length !== entries.length || printCopies(left) !== printCopies(printRows(list, entries, 'all'));
};

export const printScopeLabel = (list: PrintList, scope: PrintScope): string =>
  scope === 'all' || list.type === 'plain'
    ? 'All cards'
    : list.type === 'trade'
      ? 'Cards still up for trade'
      : 'Cards still wanted';

export const entriesHavePrices = (entries: ListEntry[]): boolean =>
  entries.some((entry) => Boolean(entry.priceReg) || Boolean(entry.priceFoil));

export const entriesHaveNotes = (entries: ListEntry[]): boolean => entries.some((entry) => Boolean(entry.note));

// Under the title: "Wishlist by Manath". A plain list is just a "List".
export const printSubtitle = (list: PrintList, ownerUsername?: string | null): string => {
  const kind = list.type === 'plain' ? 'List' : LIST_TYPE_INFO[list.type].label;
  return ownerUsername ? `${kind} by ${ownerUsername}` : kind;
};

// The site footer's disclaimer, for paper. Printed whenever prices are.
export const PRINT_PRICE_NOTE =
  'Prices are estimates from TCGPlayer on the day this was printed. No guarantee is made for any price or total.';

export const PRICE_TYPE_LABEL: Record<ListPriceType, string> = {
  market: 'Market',
  low: 'Low',
  average: 'Average',
  high: 'High',
};

// The labelled facts under the title: how many cards, what they cost and at which price, and
// the day it was printed. The price facts are left out when prices are.
export const printFacts = (
  list: PrintList,
  rows: PrintRow[],
  options: Pick<PrintOptions, 'scope' | 'prices'>,
  printedOn: Date,
  priceType?: ListPriceType | null,
  format: MoneyFormatter = formatMoney,
): PrintFact[] => {
  const copies = printCopies(rows);
  const narrowed = options.scope === 'left' && list.type !== 'plain';
  const value = printValue(rows);
  const priced = options.prices && value > 0;
  return [
    { label: 'Cards', value: narrowed ? `${copies} ${LIST_TYPE_INFO[list.type].left}` : String(copies) },
    ...(priced ? [{ label: 'Total', value: format(value) }] : []),
    ...(priced && priceType ? [{ label: 'Price type', value: PRICE_TYPE_LABEL[priceType] }] : []),
    { label: 'Printed', value: printedOn.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) },
  ];
};

// The words under the QR code on a printed list.
export const PRINT_QR_CAPTION = 'Scan to open this list';
