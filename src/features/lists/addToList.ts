import type {
  CardListMembership,
  MassAddListCardsRequest,
  MassAddListCardsResult,
} from '@/api/lists/types';
import { LIST_MASS_CARD_IDS_MAX, clampListQuantity } from '@/utils/validationLimits';

export const NAMED_LIST_PILLS = 2;

export interface ListQuantities {
  quantityReg: number;
  quantityFoil: number;
}

// Card search only attaches lists for a logged-in caller, so there is nothing to ask for otherwise.
export const shouldIncludeLists = (options: {
  isLoggedIn: boolean;
  cardListsIsVisible: boolean;
  tableListsIsVisible: boolean;
}): boolean => options.isLoggedIn && (options.cardListsIsVisible || options.tableListsIsVisible);

// The API returns a card's lists most recently added first. Name the first two, count the rest.
export const listPillsFor = (
  lists: CardListMembership[] | undefined,
): { named: CardListMembership[]; moreCount: number } => {
  const all = lists ?? [];
  return { named: all.slice(0, NAMED_LIST_PILLS), moreCount: Math.max(0, all.length - NAMED_LIST_PILLS) };
};

// What adding a card starts on: one regular copy, or one foil when the card only comes in foil.
export const quickAddQuantities = (card: { canBeFoil?: boolean; canBeNonFoil?: boolean }): ListQuantities =>
  card.canBeNonFoil === false && card.canBeFoil !== false
    ? { quantityReg: 0, quantityFoil: 1 }
    : { quantityReg: 1, quantityFoil: 0 };

// The real cards on a page. Placeholder rows shown while a page loads carry ids like "skeleton-3".
export const cardIdsOnPage = (items: { id: string | number }[] | undefined): number[] =>
  (items ?? []).map((item) => Number(item.id)).filter((id) => Number.isInteger(id) && id > 0);

export const chunkCardIds = (cardIds: number[], size: number = LIST_MASS_CARD_IDS_MAX): number[][] => {
  const chunks: number[][] = [];
  for (let start = 0; start < cardIds.length; start += size) {
    chunks.push(cardIds.slice(start, start + size));
  }
  return chunks;
};

// One request per 500 cards, which is the most the API takes at once.
export const buildMassAddRequests = (
  cardIds: number[],
  quantityReg: number,
  quantityFoil: number,
): MassAddListCardsRequest[] => {
  const unique = Array.from(new Set(cardIds.filter((id) => Number.isInteger(id) && id > 0)));
  return chunkCardIds(unique).map((chunk) => ({
    cardIds: chunk,
    quantityReg: clampListQuantity(quantityReg),
    quantityFoil: clampListQuantity(quantityFoil),
  }));
};

export const canSubmitMassAdd = (listId: number | null, quantityReg: number, quantityFoil: number): boolean =>
  listId !== null && quantityReg + quantityFoil > 0;

export const EMPTY_MASS_ADD_RESULT: MassAddListCardsResult = {
  totalCardsProvided: 0,
  added: 0,
  updated: 0,
  skipped: { notFound: 0, cannotBeFoil: 0, cannotBeNonFoil: 0 },
};

export const mergeMassAddResults = (results: MassAddListCardsResult[]): MassAddListCardsResult =>
  results.reduce(
    (total, result) => ({
      totalCardsProvided: total.totalCardsProvided + result.totalCardsProvided,
      added: total.added + result.added,
      updated: total.updated + result.updated,
      skipped: {
        notFound: total.skipped.notFound + result.skipped.notFound,
        cannotBeFoil: total.skipped.cannotBeFoil + result.skipped.cannotBeFoil,
        cannotBeNonFoil: total.skipped.cannotBeNonFoil + result.skipped.cannotBeNonFoil,
      },
    }),
    EMPTY_MASS_ADD_RESULT,
  );

const cards = (count: number): string => `${count} ${count === 1 ? 'card' : 'cards'}`;

export const massAddResultMessage = (
  result: MassAddListCardsResult,
  listName: string,
): { message: string; variant: 'success' | 'warning' | 'info' } => {
  const parts: string[] = [];
  if (result.added > 0) parts.push(`Added ${cards(result.added)} to ${listName}`);
  if (result.updated > 0) {
    parts.push(
      result.added > 0
        ? `added to ${cards(result.updated)} already on it`
        : `Added to ${cards(result.updated)} already on ${listName}`,
    );
  }

  const skipped: string[] = [];
  if (result.skipped.cannotBeFoil > 0) skipped.push(`${result.skipped.cannotBeFoil} skipped (no foil version)`);
  if (result.skipped.cannotBeNonFoil > 0) {
    skipped.push(`${result.skipped.cannotBeNonFoil} skipped (no regular version)`);
  }
  if (result.skipped.notFound > 0) skipped.push(`${result.skipped.notFound} skipped (card not found)`);

  const changed = parts.join(', ');
  if (!changed && skipped.length === 0) return { message: `No cards added to ${listName}`, variant: 'info' };
  if (!changed) return { message: `No cards added to ${listName}. ${skipped.join('. ')}`, variant: 'warning' };
  if (skipped.length === 0) return { message: changed, variant: 'success' };
  return { message: `${changed}. ${skipped.join('. ')}`, variant: 'warning' };
};

export const massAddDescription = (
  cardCount: number,
  listName: string | null,
  quantityReg: number,
  quantityFoil: number,
): string => {
  if (!listName) return `Select a list to add ${cards(cardCount)}`;
  if (quantityReg + quantityFoil === 0) return 'Set a quantity to add';
  const quantities = [quantityReg > 0 ? `${quantityReg} regular` : '', quantityFoil > 0 ? `${quantityFoil} foil` : '']
    .filter(Boolean)
    .join(', ');
  return `Will add ${quantities} of ${cards(cardCount)} to "${listName}"`;
};
