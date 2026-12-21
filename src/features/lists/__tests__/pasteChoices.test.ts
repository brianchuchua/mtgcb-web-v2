import type { NamedListCardChoice } from '@/api/lists/types';
import { choicePrintings, choiceReason, pickedCard, startingPick } from '../pasteChoices';

const choice: NamedListCardChoice = {
  label: 'Serra Angel (ZZZ)',
  name: 'Serra Angel',
  quantity: 3,
  foil: false,
  setCode: 'ZZZ',
  reason: 'set-not-found',
  cardId: 10,
  matchCardIds: [],
};

const printing = (cardId: number, canBeFoil = true, canBeNonFoil = true) => ({ cardId, canBeFoil, canBeNonFoil });

describe('choiceReason', () => {
  it('says the set code names no printing, or more than one', () => {
    expect(choiceReason(choice)).toBe('No printing of this card has the set code ZZZ.');
    expect(choiceReason({ reason: 'several', setCode: 'PLST' })).toBe('More than one printing has the set code PLST.');
  });
});

describe('choicePrintings', () => {
  it('keeps the order it was given when nothing matched', () => {
    expect(choicePrintings(choice, [printing(3), printing(1), printing(2)]).map((p) => p.cardId)).toEqual([3, 1, 2]);
  });

  it('puts the printings that matched the set code first', () => {
    const several = { foil: false, matchCardIds: [2, 4] };
    expect(choicePrintings(several, [printing(1), printing(2), printing(3), printing(4)]).map((p) => p.cardId)).toEqual([
      2, 4, 1, 3,
    ]);
  });

  it('leaves out printings that do not come in the finish asked for', () => {
    const printings = [printing(1, false, true), printing(2, true, false), printing(3)];
    expect(choicePrintings({ foil: true, matchCardIds: [] }, printings).map((p) => p.cardId)).toEqual([2, 3]);
    expect(choicePrintings({ foil: false, matchCardIds: [] }, printings).map((p) => p.cardId)).toEqual([1, 3]);
  });
});

describe('pickedCard', () => {
  it('sends nothing for a line with nothing picked', () => {
    expect(pickedCard(choice, null)).toBeNull();
    expect(pickedCard(choice, '')).toBeNull();
  });

  it('sends the name alone for any printing, without the set code that failed', () => {
    expect(pickedCard(choice, 'any')).toEqual({ name: 'Serra Angel', quantity: 3 });
  });

  it('sends the picked printing by its card id, and keeps foil', () => {
    expect(pickedCard({ ...choice, foil: true }, '42')).toEqual({ name: 'Serra Angel', quantity: 3, foil: true, cardId: 42 });
  });

  it('sends nothing for a pick that is not a card id', () => {
    expect(pickedCard(choice, 'abc')).toBeNull();
    expect(pickedCard(choice, '0')).toBeNull();
    expect(pickedCard(choice, '1.5')).toBeNull();
  });
});

describe('startingPick', () => {
  it('starts on the first printing that shares the set code', () => {
    expect(startingPick({ reason: 'several', matchCardIds: [7, 9] })).toBe('7');
  });

  it('starts on nothing when the set code named no printing', () => {
    expect(startingPick({ reason: 'set-not-found', matchCardIds: [] })).toBeNull();
    expect(startingPick({ reason: 'several', matchCardIds: [] })).toBeNull();
  });
});
