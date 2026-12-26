import type { CardApiParams, CardModel, SetApiParams } from '@/api/browse/types';
import type { PrintFact } from '@/components/print/PrintSheet';
import type { Set as MtgSet } from '@/types/sets';
import { MoneyFormatter, formatMoney } from '@/utils/money';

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
// Which copies count as having a card, when there is no goal to say.
export type PrintFinish = 'any' | 'regular' | 'foil';
export type PrintLayout = 'detailed' | 'compact';

// How the color columns are drawn: mana symbols, or letters for a black and white printer.
export type PrintColorsAs = 'symbols' | 'text';

export interface PrintColumns {
  number: boolean;
  rarity: boolean;
  type: boolean;
  manaCost: boolean;
  color: boolean;
  colorIdentity: boolean;
  price: boolean;
  owned: boolean;
  need: boolean;
}

export const DEFAULT_COLUMNS: PrintColumns = {
  number: true,
  rarity: true,
  type: false,
  manaCost: false,
  color: false,
  colorIdentity: false,
  price: true,
  owned: true,
  need: true,
};

export const COLUMN_LABELS: Record<keyof PrintColumns, string> = {
  number: 'Collector number',
  rarity: 'Rarity',
  type: 'Type',
  manaCost: 'Mana cost',
  color: 'Color',
  colorIdentity: 'Color identity',
  price: 'Prices and a total',
  owned: 'How many are owned',
  need: 'How many the goal still needs',
};

// Compact has room for a symbol or two after the name and nothing else.
export const COMPACT_COLUMNS: Array<keyof PrintColumns> = ['color'];

const COLOR_COLUMNS: Array<keyof PrintColumns> = ['manaCost', 'color', 'colorIdentity'];

// Symbols or text is only a question when the sheet has a color column on it.
export const hasColorColumn = (columns: PrintColumns, layout: PrintLayout): boolean =>
  COLOR_COLUMNS.some((key) => columns[key] && (layout === 'detailed' || COMPACT_COLUMNS.includes(key)));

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

// A goal says itself which finishes it wants.
export const hasFinishChoice = (source: PrintSource): boolean => hasOwnedChoice(source) && !printContext(source).goal;

const ownedCount = (card: CardModel, finish: PrintFinish): number =>
  (finish === 'foil' ? 0 : (card.quantityReg ?? 0)) + (finish === 'regular' ? 0 : (card.quantityFoil ?? 0));

// A card never made in foil is not missing its foil copy.
const comesIn = (card: CardModel, finish: PrintFinish): boolean =>
  finish === 'any' || (finish === 'foil' ? card.canBeFoil : card.canBeNonFoil) !== false;

// With a goal, a card is finished when the goal has what it asks for. Without one, when any
// copy is owned, or any copy in the finish asked for.
export const isCardDone = (card: CardModel, context: PrintContext, finish: PrintFinish = 'any'): boolean =>
  context.goal ? card.goalFullyMet === true : context.collection && ownedCount(card, finish) > 0;

export const filterCards = (
  cards: CardModel[],
  owned: PrintOwned,
  context: PrintContext,
  finish: PrintFinish = 'any',
): CardModel[] => {
  if (owned === 'both' || !context.collection) return cards;
  if (owned === 'owned') return cards.filter((card) => isCardDone(card, context, finish));
  return cards.filter((card) => !isCardDone(card, context, finish) && (context.goal || comesIn(card, finish)));
};

export const ownedLabel = (owned: PrintOwned, context: PrintContext): string => {
  if (context.goal) {
    return owned === 'missing' ? 'Cards the goal still needs' : owned === 'owned' ? 'Cards the goal has' : 'All cards';
  }
  return owned === 'missing' ? 'Missing cards' : owned === 'owned' ? 'Owned cards' : 'All cards';
};

// One setting, worded for the side being printed so each choice reads straight through:
// "Missing means no regular copy", "Check off cards with a regular copy" (Brian, 2026-12-26).
export const FINISH_HEADING: Record<PrintOwned, string> = {
  missing: 'Missing means',
  owned: 'Owned means',
  both: 'Check off cards with',
};

export const finishLabel = (finish: PrintFinish, owned: PrintOwned): string =>
  owned === 'missing'
    ? { any: 'No copies at all', regular: 'No regular copy', foil: 'No foil copy' }[finish]
    : { any: 'Any copy', regular: 'A regular copy', foil: 'A foil copy' }[finish];

// The same on the sheet, under the title. Null when any copy counts, which needs no saying.
const finishText = (finish: PrintFinish, owned: PrintOwned): string | null => {
  if (finish === 'any') return null;
  if (owned === 'missing') return `Cards with no ${finish} copy`;
  return owned === 'owned' ? `Cards with a ${finish} copy` : `Checked off with a ${finish} copy`;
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
// sheet marks with an asterisk. `foilPrice` is a foil price on a sheet of regular ones, which has
// "foil" after it. A foil sheet says so over the column instead.
// On a sheet about one finish the other finish's price never stands in.
export const cardPriceInfo = (
  card: CardModel,
  priceType: PriceType,
  finish: PrintFinish = 'any',
): { price: number | null; otherType: boolean; foilPrice: boolean } => {
  if (finish === 'foil') return { price: toNumber(card.foil), otherType: false, foilPrice: false };
  const chosen = toNumber(card[priceType]);
  if (chosen !== null) return { price: chosen, otherType: false, foilPrice: false };
  for (const type of PRICE_ORDER) {
    const value = type === priceType ? null : toNumber(card[type]);
    if (value !== null) return { price: value, otherType: true, foilPrice: false };
  }
  const foil = finish === 'regular' ? null : toNumber(card.foil);
  return { price: foil, otherType: false, foilPrice: foil !== null };
};

export const cardPrice = (card: CardModel, priceType: PriceType): number | null => cardPriceInfo(card, priceType).price;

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

const COLOR_ORDER = ['W', 'U', 'B', 'R', 'G'];

const colorSymbols = (colors: string[] | undefined): string =>
  COLOR_ORDER.filter((color) => colors?.includes(color))
    .map((color) => `{${color}}`)
    .join('');

// The card's color in mana symbols, the diamond for a colorless card, lands included.
export const colorText = (card: CardModel): string => colorSymbols(card.colors_array) || '{C}';

export const colorIdentityText = (card: CardModel): string => colorSymbols(card.color_identities_array) || '{C}';

export interface CardPrintRow {
  id: string;
  name: string;
  number: string;
  setId: string;
  setName: string;
  rarity: string;
  type: string;
  // Mana symbols as Scryfall writes them: "{1}{W}{U}".
  manaCost: string;
  color: string;
  colorIdentity: string;
  price: number | null;
  // The price is a regular price of another type than the page's: printed with an asterisk.
  otherPriceType: boolean;
  foilPrice: boolean;
  owned: string;
  need: string;
  done: boolean;
}

export const cardRows = (
  cards: CardModel[],
  context: PrintContext,
  priceType: PriceType,
  finish: PrintFinish = 'any',
): CardPrintRow[] =>
  cards.map((card) => ({
    id: card.id,
    name: card.name,
    number: card.collectorNumber ?? '',
    setId: card.setId,
    setName: card.setName ?? '',
    rarity: rarityText(card.rarity),
    type: card.type ?? '',
    manaCost: card.manaCost ?? '',
    color: colorText(card),
    colorIdentity: colorIdentityText(card),
    price: cardPriceInfo(card, priceType, finish).price,
    otherPriceType: cardPriceInfo(card, priceType, finish).otherType,
    foilPrice: cardPriceInfo(card, priceType, finish).foilPrice,
    owned: context.collection ? ownedText(card) : '',
    need: context.goal ? needText(card) : '',
    done: isCardDone(card, context, finish),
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

// Every price on a foil sheet is a foil price, and the sheet says so wherever it prints one.
export const priceHeading = (finish: PrintFinish): string => (finish === 'foil' ? 'Foil price' : 'Price');

export const oneOfEach = (finish: PrintFinish = 'any'): string => (finish === 'foil' ? 'one foil of each' : 'one of each');

export const cardFacts = (
  plan: CardPrintPlan,
  options: { prices: boolean; priceType: PriceType; printedOn: Date; finish?: PrintFinish },
  format: MoneyFormatter = formatMoney,
): PrintFact[] => {
  const priced = options.prices && plan.total > 0;
  return [
    { label: 'Cards', value: plan.count.toLocaleString('en-US') },
    ...(priced ? [{ label: `Total, ${oneOfEach(options.finish)}`, value: format(plan.total) }] : []),
    ...(priced ? [{ label: 'Price type', value: options.finish === 'foil' ? 'Foil' : PRICE_TYPE_LABEL[options.priceType] }] : []),
    { label: 'Printed', value: printedText(options.printedOn) },
  ];
};

// Under the title: whose collection, which goal, and which side of it.
export const cardSubtitle = (parts: {
  username?: string;
  goalName?: string;
  owned: PrintOwned;
  context: PrintContext;
  finish?: PrintFinish;
}): string | null => {
  const { username, goalName, owned, context, finish = 'any' } = parts;
  const side = finishText(finish, owned) ?? (owned === 'both' ? '' : ownedLabel(owned, context));
  const bits = [
    context.collection && username ? `${username}’s collection` : '',
    context.goal && goalName ? `Goal: ${goalName}` : '',
    context.collection ? side : '',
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
