import type { CardListMembership, MassAddListCardsResult } from '@/api/lists/types';
import {
  NAMED_LIST_PILLS,
  buildMassAddRequests,
  canSubmitMassAdd,
  cardIdsOnPage,
  chunkCardIds,
  listPillsFor,
  massAddDescription,
  massAddResultMessage,
  mergeMassAddResults,
  quickAddQuantities,
  shouldIncludeLists,
} from '@/features/lists/addToList';
import { LIST_MASS_CARD_IDS_MAX, LIST_QUANTITY_MAX } from '@/utils/validationLimits';

const membership = (
  listId: number,
  listName: string,
  overrides: Partial<CardListMembership> = {},
): CardListMembership => ({
  listId,
  listName,
  listType: 'wishlist',
  quantityReg: 1,
  quantityFoil: 0,
  addedAt: '2026-11-19 10:00:00.000',
  ...overrides,
});

describe('shouldIncludeLists', () => {
  it('asks for lists when logged in and either Lists setting is on', () => {
    expect(shouldIncludeLists({ isLoggedIn: true, cardListsIsVisible: true, tableListsIsVisible: true })).toBe(true);
    expect(shouldIncludeLists({ isLoggedIn: true, cardListsIsVisible: true, tableListsIsVisible: false })).toBe(true);
    expect(shouldIncludeLists({ isLoggedIn: true, cardListsIsVisible: false, tableListsIsVisible: true })).toBe(true);
  });

  it('does not ask when both Lists settings are off', () => {
    expect(shouldIncludeLists({ isLoggedIn: true, cardListsIsVisible: false, tableListsIsVisible: false })).toBe(false);
  });

  it('never asks when logged out', () => {
    expect(shouldIncludeLists({ isLoggedIn: false, cardListsIsVisible: true, tableListsIsVisible: true })).toBe(false);
  });
});

describe('listPillsFor', () => {
  it('shows nothing for a card on no lists or with no list data', () => {
    expect(listPillsFor(undefined)).toEqual({ named: [], moreCount: 0 });
    expect(listPillsFor([])).toEqual({ named: [], moreCount: 0 });
  });

  it('names one or two lists with no "more"', () => {
    const one = [membership(1, 'Goblins')];
    const two = [membership(2, 'Cube'), membership(1, 'Goblins')];
    expect(listPillsFor(one)).toEqual({ named: one, moreCount: 0 });
    expect(listPillsFor(two)).toEqual({ named: two, moreCount: 0 });
  });

  it('names the first two in the order given (newest first from the API) and counts the rest', () => {
    const lists = [
      membership(3, 'Newest'),
      membership(1, 'Middle'),
      membership(2, 'Oldest'),
      membership(4, 'Older still'),
    ];
    const { named, moreCount } = listPillsFor(lists);
    expect(named.map((item) => item.listName)).toEqual(['Newest', 'Middle']);
    expect(named).toHaveLength(NAMED_LIST_PILLS);
    expect(moreCount).toBe(2);
  });

  it('three lists give "+1 more"', () => {
    expect(listPillsFor([membership(1, 'A'), membership(2, 'B'), membership(3, 'C')]).moreCount).toBe(1);
  });

  it('does not re-sort by name', () => {
    const lists = [membership(1, 'Zebra'), membership(2, 'Apple'), membership(3, 'Mango')];
    expect(listPillsFor(lists).named.map((item) => item.listName)).toEqual(['Zebra', 'Apple']);
  });
});

describe('quickAddQuantities', () => {
  it('adds one regular copy by default', () => {
    expect(quickAddQuantities({})).toEqual({ quantityReg: 1, quantityFoil: 0 });
    expect(quickAddQuantities({ canBeFoil: false, canBeNonFoil: true })).toEqual({ quantityReg: 1, quantityFoil: 0 });
  });

  it('adds one foil for a foil-only card', () => {
    expect(quickAddQuantities({ canBeFoil: true, canBeNonFoil: false })).toEqual({ quantityReg: 0, quantityFoil: 1 });
  });
});

describe('cardIdsOnPage', () => {
  it('reads string and number ids', () => {
    expect(cardIdsOnPage([{ id: '1331' }, { id: 1244 }])).toEqual([1331, 1244]);
  });

  it('drops loading placeholders and bad ids', () => {
    expect(cardIdsOnPage([{ id: 'skeleton-0' }, { id: '12' }, { id: '' }, { id: '0' }, { id: '-4' }])).toEqual([12]);
    expect(cardIdsOnPage(undefined)).toEqual([]);
  });
});

describe('chunkCardIds', () => {
  it('splits into chunks of the given size', () => {
    expect(chunkCardIds([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkCardIds([], 2)).toEqual([]);
  });

  it('defaults to the API limit of 500', () => {
    const ids = Array.from({ length: 1001 }, (_, index) => index + 1);
    expect(chunkCardIds(ids).map((chunk) => chunk.length)).toEqual([500, 500, 1]);
    expect(LIST_MASS_CARD_IDS_MAX).toBe(500);
  });
});

describe('buildMassAddRequests', () => {
  it('builds one request for a page', () => {
    expect(buildMassAddRequests([1331, 1244], 2, 1)).toEqual([
      { cardIds: [1331, 1244], quantityReg: 2, quantityFoil: 1 },
    ]);
  });

  it('a full page of 500 is still one request', () => {
    const ids = Array.from({ length: 500 }, (_, index) => index + 1);
    const requests = buildMassAddRequests(ids, 1, 0);
    expect(requests).toHaveLength(1);
    expect(requests[0].cardIds).toHaveLength(500);
  });

  it('chunks past 500 and repeats the quantities on each request', () => {
    const ids = Array.from({ length: 750 }, (_, index) => index + 1);
    const requests = buildMassAddRequests(ids, 3, 2);
    expect(requests.map((request) => request.cardIds.length)).toEqual([500, 250]);
    expect(requests.every((request) => request.quantityReg === 3 && request.quantityFoil === 2)).toBe(true);
    expect(requests.flatMap((request) => request.cardIds)).toEqual(ids);
  });

  it('drops duplicates and invalid ids so no card is added twice', () => {
    expect(buildMassAddRequests([5, 5, NaN, 0, -1, 7], 1, 0)).toEqual([
      { cardIds: [5, 7], quantityReg: 1, quantityFoil: 0 },
    ]);
  });

  it('builds nothing with no cards', () => {
    expect(buildMassAddRequests([], 1, 0)).toEqual([]);
    expect(buildMassAddRequests([NaN], 1, 0)).toEqual([]);
  });

  it('holds quantities to 0..9999', () => {
    const [request] = buildMassAddRequests([1], 20000, -5);
    expect(request.quantityReg).toBe(LIST_QUANTITY_MAX);
    expect(request.quantityFoil).toBe(0);
  });
});

describe('canSubmitMassAdd', () => {
  it('needs a list and at least one copy', () => {
    expect(canSubmitMassAdd(null, 1, 0)).toBe(false);
    expect(canSubmitMassAdd(4, 0, 0)).toBe(false);
    expect(canSubmitMassAdd(4, 1, 0)).toBe(true);
    expect(canSubmitMassAdd(4, 0, 1)).toBe(true);
  });
});

type ResultOverrides = Partial<Omit<MassAddListCardsResult, 'skipped'>> & {
  skipped?: Partial<MassAddListCardsResult['skipped']>;
};

const result = (overrides: ResultOverrides = {}): MassAddListCardsResult => ({
  totalCardsProvided: 0,
  added: 0,
  updated: 0,
  ...overrides,
  skipped: { notFound: 0, cannotBeFoil: 0, cannotBeNonFoil: 0, ...overrides.skipped },
});

describe('mergeMassAddResults', () => {
  it('adds every count across chunks', () => {
    expect(
      mergeMassAddResults([
        result({ totalCardsProvided: 500, added: 400, updated: 90, skipped: { cannotBeFoil: 10 } }),
        result({
          totalCardsProvided: 250,
          added: 200,
          updated: 40,
          skipped: { cannotBeFoil: 5, cannotBeNonFoil: 3, notFound: 2 },
        }),
      ]),
    ).toEqual({
      totalCardsProvided: 750,
      added: 600,
      updated: 130,
      skipped: { notFound: 2, cannotBeFoil: 15, cannotBeNonFoil: 3 },
    });
  });

  it('is all zero for no results', () => {
    expect(mergeMassAddResults([])).toEqual(result());
  });
});

describe('massAddResultMessage', () => {
  it('new cards only', () => {
    expect(massAddResultMessage(result({ added: 20 }), 'Goblins')).toEqual({
      message: 'Added 20 cards to Goblins',
      variant: 'success',
    });
    expect(massAddResultMessage(result({ added: 1 }), 'Goblins').message).toBe('Added 1 card to Goblins');
  });

  it('says when cards already on the list had the quantity added', () => {
    expect(massAddResultMessage(result({ added: 15, updated: 5 }), 'Goblins')).toEqual({
      message: 'Added 15 cards to Goblins, added to 5 cards already on it',
      variant: 'success',
    });
    expect(massAddResultMessage(result({ updated: 20 }), 'Goblins')).toEqual({
      message: 'Added to 20 cards already on Goblins',
      variant: 'success',
    });
  });

  it('leaves skips out when there are none', () => {
    expect(massAddResultMessage(result({ added: 3 }), 'Goblins').message).not.toMatch(/skipped/);
  });

  it('counts the cards skipped for not coming in foil', () => {
    expect(massAddResultMessage(result({ added: 17, skipped: { cannotBeFoil: 3 } }), 'Goblins')).toEqual({
      message: 'Added 17 cards to Goblins. 3 skipped (no foil version)',
      variant: 'warning',
    });
  });

  it('counts the cards skipped for not coming in non-foil, and not found', () => {
    expect(
      massAddResultMessage(
        result({ added: 10, skipped: { cannotBeFoil: 2, cannotBeNonFoil: 4, notFound: 1 } }),
        'Goblins',
      ).message,
    ).toBe(
      'Added 10 cards to Goblins. 2 skipped (no foil version). 4 skipped (no regular version). 1 skipped (card not found)',
    );
  });

  it('nothing added because everything was skipped', () => {
    expect(massAddResultMessage(result({ skipped: { cannotBeFoil: 20 } }), 'Goblins')).toEqual({
      message: 'No cards added to Goblins. 20 skipped (no foil version)',
      variant: 'warning',
    });
  });

  it('nothing at all', () => {
    expect(massAddResultMessage(result(), 'Goblins')).toEqual({
      message: 'No cards added to Goblins',
      variant: 'info',
    });
  });
});

describe('massAddDescription', () => {
  it('asks for a list first', () => {
    expect(massAddDescription(20, null, 1, 0)).toBe('Select a list to add 20 cards');
    expect(massAddDescription(1, null, 1, 0)).toBe('Select a list to add 1 card');
  });

  it('asks for a quantity when both are 0', () => {
    expect(massAddDescription(20, 'Goblins', 0, 0)).toBe('Set a quantity to add');
  });

  it('says what will happen', () => {
    expect(massAddDescription(20, 'Goblins', 1, 0)).toBe('Will add 1 regular of 20 cards to "Goblins"');
    expect(massAddDescription(20, 'Goblins', 0, 2)).toBe('Will add 2 foil of 20 cards to "Goblins"');
    expect(massAddDescription(1, 'Goblins', 2, 1)).toBe('Will add 2 regular, 1 foil of 1 card to "Goblins"');
  });
});
