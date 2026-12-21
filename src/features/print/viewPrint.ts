import type { CardApiParams, CardModel, SetApiParams } from '@/api/browse/types';
import type { PrintFact } from '@/components/print/PrintSheet';
import type { Set as MtgSet } from '@/types/sets';

// Printing what a card or set page is showing. The paging bar hands a PrintSource to the
// Print button: the search the page ran, the page of results it has, and how many there are.

export type PriceType = 'market' | 'low' | 'average' | 'high';

export interface CardPrintSource {
  kind: 'cards';
  apiArgs: CardApiParams;
  pageItems: CardModel[];
  total: number;
  username?: string;
  goalName?: string;
  priceType: PriceType;
}

export interface SetPrintSource {
  kind: 'sets';
  apiArgs: SetApiParams;
  pageItems: MtgSet[];
  total: number;
  username?: string;
  // What the API said about showing this collection's value to other people.
  hideCollectionValue?: boolean;
  priceType: PriceType;
}

export type PrintSource = CardPrintSource | SetPrintSource;

// More cards than this is not printed in one go: about 45 pages. The dialog points to Export.
export const PRINT_CARDS_MAX = 2000;
// Up to this many, the dialog starts on "All". Past it, it starts on the page on screen and
// reads the rest only when "All" is picked.
export const PRINT_ALL_START_MAX = 500;
// The API hands over at most this many per request.
export const PRINT_FETCH_SIZE = 500;

export type PrintWhich = 'all' | 'page';
export type PrintOwned = 'both' | 'missing' | 'owned';
export type PrintLayout = 'detailed' | 'compact';

export interface PrintColumns {
  number: boolean;
  rarity: boolean;
  type: boolean;
  price: boolean;
  owned: boolean;
  need: boolean;
}

export const DEFAULT_COLUMNS: PrintColumns = {
  number: true,
  rarity: true,
  type: false,
  price: true,
  owned: true,
  need: true,
};

export const COLUMN_LABELS: Record<keyof PrintColumns, string> = {
  number: 'Collector number',
  rarity: 'Rarity',
  type: 'Type',
  price: 'Prices and a total',
  owned: 'How many are owned',
  need: 'How many the goal still needs',
};

// What the search is about, read from what the page asked the API.
export interface PrintContext {
  // The results come with someone's quantities.
  collection: boolean;
  goal: boolean;
}

export const printContext = (source: PrintSource): PrintContext => ({
  collection: Boolean(source.apiArgs.userId),
  goal: Boolean(source.apiArgs.userId && source.apiArgs.goalId),
});

// A page that already narrowed to one side of a goal has nothing more to choose there.
export const hasOwnedChoice = (source: PrintSource): boolean =>
  source.kind === 'cards' && printContext(source).collection && !source.apiArgs.showGoals;

export const defaultOwned = (source: PrintSource): PrintOwned =>
  hasOwnedChoice(source) && printContext(source).goal ? 'missing' : 'both';

const ownedCount = (card: CardModel): number => (card.quantityReg ?? 0) + (card.quantityFoil ?? 0);

// With a goal, a card is finished when the goal has what it asks for. Without one, when any
// copy is owned.
export const isCardDone = (card: CardModel, context: PrintContext): boolean =>
  context.goal ? card.goalFullyMet === true : context.collection && ownedCount(card) > 0;

export const filterCards = (cards: CardModel[], owned: PrintOwned, context: PrintContext): CardModel[] =>
  owned === 'both' || !context.collection
    ? cards
    : cards.filter((card) => isCardDone(card, context) === (owned === 'owned'));

export const ownedLabel = (owned: PrintOwned, context: PrintContext): string => {
  if (context.goal) {
    return owned === 'missing' ? 'Cards the goal still needs' : owned === 'owned' ? 'Cards the goal has' : 'All cards';
  }
  return owned === 'missing' ? 'Missing cards' : owned === 'owned' ? 'Owned cards' : 'All cards';
};

// "2", "1 foil" or "2 + 1 foil". Empty when none.
export const ownedText = (card: CardModel): string => amountText(card.quantityReg ?? 0, card.quantityFoil ?? 0);

const amountText = (regular: number, foil: number, any = 0): string =>
  [regular > 0 ? String(regular) : '', foil > 0 ? `${foil} foil` : '', any > 0 ? `${any} any` : '']
    .filter(Boolean)
    .join(' + ');

// What the goal still needs of a card: "2", "1 foil", "1 any" (either finish).
export const needText = (card: CardModel): string =>
  amountText(card.goalRegNeeded ?? 0, card.goalFoilNeeded ?? 0, card.goalAllNeeded ?? 0);

const toNumber = (value: string | null | undefined): number | null => {
  const parsed = value ? parseFloat(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const PRICE_ORDER: PriceType[] = ['market', 'low', 'average', 'high'];

// The price of one copy: the regular price at the page's price type, then the other regular
// prices in the order the page itself falls back (pickNormalDisplayPrice), then the foil price
// for a card that has no regular one. `otherType` is a regular price of another type, which the
// sheet marks with an asterisk; a foil-only card's price is the only one it has and is not.
export const cardPriceInfo = (card: CardModel, priceType: PriceType): { price: number | null; otherType: boolean } => {
  const chosen = toNumber(card[priceType]);
  if (chosen !== null) return { price: chosen, otherType: false };
  for (const type of PRICE_ORDER) {
    const value = type === priceType ? null : toNumber(card[type]);
    if (value !== null) return { price: value, otherType: true };
  }
  return { price: toNumber(card.foil), otherType: false };
};

export const cardPrice = (card: CardModel, priceType: PriceType): number | null => cardPriceInfo(card, priceType).price;

export const money = (value: number): string =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export const RARITY_TEXT: Record<string, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  mythic: 'Mythic',
  special: 'Special',
  bonus: 'Bonus',
};

export const rarityText = (rarity: string | null | undefined): string =>
  rarity ? (RARITY_TEXT[rarity.toLowerCase()] ?? rarity.charAt(0).toUpperCase() + rarity.slice(1)) : '';

export interface CardPrintRow {
  id: string;
  name: string;
  number: string;
  setId: string;
  setName: string;
  rarity: string;
  type: string;
  price: number | null;
  // The price is a regular price of another type than the page's: printed with an asterisk.
  otherPriceType: boolean;
  owned: string;
  need: string;
  done: boolean;
}

export const cardRows = (cards: CardModel[], context: PrintContext, priceType: PriceType): CardPrintRow[] =>
  cards.map((card) => ({
    id: card.id,
    name: card.name,
    number: card.collectorNumber ?? '',
    setId: card.setId,
    setName: card.setName ?? '',
    rarity: rarityText(card.rarity),
    type: card.type ?? '',
    price: cardPriceInfo(card, priceType).price,
    otherPriceType: cardPriceInfo(card, priceType).otherType,
    owned: context.collection ? ownedText(card) : '',
    need: context.goal ? needText(card) : '',
    done: isCardDone(card, context),
  }));

export interface CardPrintGroup {
  // Null when the rows are not split by set.
  setName: string | null;
  rows: CardPrintRow[];
}

export interface CardPrintPlan {
  groups: CardPrintGroup[];
  // More than one set, and each set's cards do not sit together: every row names its set.
  setOnRows: boolean;
  count: number;
  total: number;
}

// A heading per set is only worth its room when sets have a few cards each. A search that
// finds one or two cards in each of forty sets names the set on the row instead.
export const HEADING_MIN_PER_SET = 4;

// One set: no headings. Several sets with each set's cards together (the page is sorted by
// set) and a few cards in each: a heading per set. Otherwise the set is named on each row.
export const planCards = (rows: CardPrintRow[]): CardPrintPlan => {
  const runs: CardPrintGroup[] = [];
  rows.forEach((row) => {
    const last = runs[runs.length - 1];
    if (last && last.rows[0].setId === row.setId) last.rows.push(row);
    else runs.push({ setName: row.setName, rows: [row] });
  });
  const sets = new Set(rows.map((row) => row.setId)).size;
  const total = Math.round(rows.reduce((sum, row) => sum + (row.price ?? 0), 0) * 100) / 100;
  if (sets <= 1) return { groups: rows.length ? [{ setName: null, rows }] : [], setOnRows: false, count: rows.length, total };
  const together = runs.length === sets;
  if (together && rows.length / sets >= HEADING_MIN_PER_SET) return { groups: runs, setOnRows: false, count: rows.length, total };
  return { groups: [{ setName: null, rows }], setOnRows: true, count: rows.length, total };
};

export const PRICE_TYPE_LABEL: Record<PriceType, string> = {
  market: 'Market',
  low: 'Low',
  average: 'Average',
  high: 'High',
};

export const PRINT_PRICE_NOTE =
  'Prices are estimates from TCGPlayer on the day this was printed. No guarantee is made for any price or total.';

export const printedText = (printedOn: Date): string =>
  printedOn.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

export const cardFacts = (
  plan: CardPrintPlan,
  options: { prices: boolean; priceType: PriceType; printedOn: Date },
): PrintFact[] => {
  const priced = options.prices && plan.total > 0;
  return [
    { label: 'Cards', value: plan.count.toLocaleString('en-US') },
    ...(priced ? [{ label: 'Total, one of each', value: money(plan.total) }] : []),
    ...(priced ? [{ label: 'Price type', value: PRICE_TYPE_LABEL[options.priceType] }] : []),
    { label: 'Printed', value: printedText(options.printedOn) },
  ];
};

// Under the title: whose collection, which goal, and which side of it.
export const cardSubtitle = (parts: {
  username?: string;
  goalName?: string;
  owned: PrintOwned;
  context: PrintContext;
}): string | null => {
  const { username, goalName, owned, context } = parts;
  const bits = [
    context.collection && username ? `${username}’s collection` : '',
    context.goal && goalName ? `Goal: ${goalName}` : '',
    context.collection && owned !== 'both' ? ownedLabel(owned, context) : '',
  ].filter(Boolean);
  return bits.length ? bits.join(' · ') : null;
};

export interface SetPrintRow {
  id: string;
  name: string;
  code: string;
  released: string;
  cards: number;
  collected: number | null;
  percent: number | null;
  value: number | null;
}

const releasedText = (releasedAt: string | null): string => {
  if (!releasedAt) return '';
  const date = new Date(releasedAt);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' });
};

export const setRows = (sets: MtgSet[], options: { collection: boolean; withSubsets: boolean }): SetPrintRow[] =>
  sets.map((set) => {
    const subs = options.withSubsets;
    const cards = Number((subs ? set.cardCountIncludingSubsets : null) ?? set.cardCount ?? 0) || 0;
    const collected = subs
      ? (set.uniquePrintingsCollectedInSetIncludingSubsets ?? set.uniquePrintingsCollectedInSet)
      : set.uniquePrintingsCollectedInSet;
    const percent = subs ? (set.percentageCollectedIncludingSubsets ?? set.percentageCollected) : set.percentageCollected;
    const value = subs ? (set.totalValueIncludingSubsets ?? set.totalValue) : set.totalValue;
    return {
      id: set.id,
      name: set.name,
      code: set.code ?? '',
      released: releasedText(set.releasedAt),
      cards,
      collected: options.collection ? (collected ?? 0) : null,
      percent: options.collection ? Math.round((percent ?? 0) * 10) / 10 : null,
      value: options.collection && typeof value === 'number' ? value : null,
    };
  });

export const setsValue = (rows: SetPrintRow[]): number =>
  Math.round(rows.reduce((sum, row) => sum + (row.value ?? 0), 0) * 100) / 100;

// A QR code is only worth printing for a page someone else can open, and only while the
// address is short enough to scan from paper.
export const QR_URL_MAX = 300;

export const qrUrlFor = (
  href: string,
  pathname: string,
  viewer: { ownCollection: boolean; collectionIsPublic: boolean },
): string | null => {
  if (href.length > QR_URL_MAX) return null;
  if (pathname.startsWith('/browse') || pathname.startsWith('/shared/')) return href;
  if (pathname.startsWith('/collections/')) {
    return !viewer.ownCollection || viewer.collectionIsPublic ? href : null;
  }
  return null;
};

export const PRINT_QR_CAPTION = 'Scan to open this page';
