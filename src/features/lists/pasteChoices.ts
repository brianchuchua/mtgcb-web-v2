import type { ListCardPrinting, NamedListCard, NamedListCardChoice } from '@/api/lists/types';

// Why a pasted line needs a printing picked.
export const choiceReason = (choice: Pick<NamedListCardChoice, 'reason' | 'setCode'>): string =>
  choice.reason === 'several'
    ? `More than one printing has the set code ${choice.setCode}.`
    : `No printing of this card has the set code ${choice.setCode}.`;

// The printings a line can become: only those that come in the finish asked for, and the ones
// that matched the set code first. The API's order (newest first) is kept otherwise.
export const choicePrintings = <T extends Pick<ListCardPrinting, 'cardId' | 'canBeFoil' | 'canBeNonFoil'>>(
  choice: Pick<NamedListCardChoice, 'foil' | 'matchCardIds'>,
  printings: T[],
): T[] => {
  const inFinish = printings.filter((printing) => (choice.foil ? printing.canBeFoil : printing.canBeNonFoil));
  const matched = new Set(choice.matchCardIds);
  return [...inFinish.filter((printing) => matched.has(printing.cardId)), ...inFinish.filter((printing) => !matched.has(printing.cardId))];
};

// The line to send for a pick: 'any' is the name alone, a printing is its card id. Nothing
// picked sends nothing.
export const pickedCard = (choice: NamedListCardChoice, pick: string | null): NamedListCard | null => {
  if (!pick) return null;
  const card: NamedListCard = { name: choice.name, quantity: choice.quantity, ...(choice.foil && { foil: true }) };
  if (pick === 'any') return card;
  const cardId = Number(pick);
  return Number.isInteger(cardId) && cardId > 0 ? { ...card, cardId } : null;
};

// What a line starts on. Where several printings share the set code, the first of them (the
// oldest card id, which is the set itself before its promos) is picked and can be changed.
// Where the set code named nothing, there is no fair guess and the owner picks.
export const startingPick = (choice: Pick<NamedListCardChoice, 'reason' | 'matchCardIds'>): string | null =>
  choice.reason === 'several' && choice.matchCardIds.length > 0 ? String(choice.matchCardIds[0]) : null;
