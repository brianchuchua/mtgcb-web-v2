import type { ListEntry, ListWithSummary } from '@/api/lists/types';
import {
  boughtQuantity,
  boughtValue,
  myBought,
  TCGPLAYER_MASS_ENTRY_CHUNK,
  buildTcgplayerImport,
  buyGroups,
  buyLines,
  buyTotals,
  entryValue,
  haveQuantity,
  isEntryDone,
  remainingFoil,
  remainingQuantity,
  remainingReg,
  shortBy,
  shortOwnedText,
  totalQuantity,
  ownsAllWanted,
} from '@/features/lists/listMath';

const entry = (overrides: Partial<ListEntry> = {}): ListEntry => ({
  cardId: 1,
  name: 'Lightning Bolt',
  pureName: 'Lightning Bolt',
  setId: 3,
  setName: 'Revised Edition',
  setCode: '3ED',
  setSlug: 'revised-edition',
  collectorNumber: '162',
  rarity: 'common',
  tcgplayerId: 100,
  tcgplayerName: null,
  tcgplayerSetCode: '3ED',
  canBeFoil: true,
  canBeNonFoil: true,
  backScryfallId: null,
  cardKingdomUrl: null,
  cardKingdomFoilUrl: null,
  journeysEndUrl: null,
  journeysEndFoilUrl: null,
  printing: 'exact',
  printingCount: null,
  cheapestCardId: null,
  cheapestSetName: null,
  cheapestTcgplayerId: null,
  cheapestTcgplayerName: null,
  cheapestTcgplayerSetCode: null,
  quantityReg: 4,
  quantityFoil: 0,
  doneReg: 0,
  doneFoil: 0,
  haveReg: 0,
  haveFoil: 0,
  priceReg: 2.5,
  priceFoil: 10,
  note: null,
  priority: null,
  addedAt: '2026-11-19 10:00:00.000',
  ...overrides,
});

const wishlist = { type: 'wishlist' as const, tracking: 'ticks' as const };

describe('quantities', () => {
  it('adds regular and foil together', () => {
    const both = entry({ quantityReg: 4, quantityFoil: 2, haveReg: 1, haveFoil: 2 });
    expect(totalQuantity(both)).toBe(6);
    expect(haveQuantity(both)).toBe(3);
    expect(remainingReg(both)).toBe(3);
    expect(remainingFoil(both)).toBe(0);
    expect(remainingQuantity(both)).toBe(3);
  });

  it('never reports a negative remainder', () => {
    expect(remainingReg(entry({ quantityReg: 1, haveReg: 3 }))).toBe(0);
  });
});

describe('isEntryDone', () => {
  it('is done when nothing is left on a list that keeps track', () => {
    expect(isEntryDone(wishlist, entry({ quantityReg: 2, haveReg: 2 }))).toBe(true);
    expect(isEntryDone(wishlist, entry({ quantityReg: 2, haveReg: 1 }))).toBe(false);
  });

  it('is never done on a list that does not keep track', () => {
    expect(isEntryDone({ tracking: 'off' }, entry({ quantityReg: 2, haveReg: 2 }))).toBe(false);
  });
});

describe('boughtQuantity', () => {
  it('counts a mark only against copies still wanted', () => {
    expect(boughtQuantity(entry({ quantityReg: 4, haveReg: 3, boughtReg: 4 }))).toBe(1);
    expect(boughtQuantity(entry({ quantityReg: 2, quantityFoil: 2, boughtReg: 1, boughtFoil: 2 }))).toBe(3);
  });

  it('is zero when the marks are hidden', () => {
    expect(boughtQuantity(entry())).toBe(0);
  });
});

describe('shortOwnedText', () => {
  it('says what is owned of the finish that is short, not the total', () => {
    expect(shortOwnedText(entry({ quantityReg: 1, quantityFoil: 1, ownedReg: 0, ownedFoil: 2 }))).toBe('0 regular');
    expect(shortOwnedText(entry({ quantityReg: 1, quantityFoil: 2, ownedReg: 3, ownedFoil: 1 }))).toBe('1 foil');
    expect(shortOwnedText(entry({ quantityReg: 2, quantityFoil: 2, ownedReg: 1, ownedFoil: 0 }))).toBe('1 regular and 0 foil');
  });

  it('is a bare number when foil does not come into it', () => {
    expect(shortOwnedText(entry({ quantityReg: 2, ownedReg: 1 }))).toBe('1');
    expect(shortOwnedText(entry({ quantityReg: 2 }))).toBe('0');
    expect(shortOwnedText(entry({ quantityReg: 2, ownedReg: 0, ownedFoil: 3 }))).toBe('0 regular');
  });

  it('is null when nothing is short, and leaves out what is already traded', () => {
    expect(shortOwnedText(entry({ quantityReg: 2, ownedReg: 2 }))).toBeNull();
    expect(shortOwnedText(entry({ quantityReg: 3, haveReg: 2, ownedReg: 1 }))).toBeNull();
  });
});

describe('shortBy', () => {
  it('is how many more copies are offered than owned', () => {
    expect(shortBy(entry({ quantityReg: 2, ownedReg: 1 }))).toBe(1);
    expect(shortBy(entry({ quantityReg: 2, ownedReg: 5 }))).toBe(0);
    expect(shortBy(entry({ quantityReg: 2, quantityFoil: 1, ownedReg: 2, ownedFoil: 0 }))).toBe(1);
  });

  it('ignores copies already traded', () => {
    expect(shortBy(entry({ quantityReg: 3, haveReg: 2, ownedReg: 1 }))).toBe(0);
  });

  it('treats a missing owned count as none', () => {
    expect(shortBy(entry({ quantityReg: 2 }))).toBe(2);
  });
});

describe('ownsAllWanted', () => {
  it('is true only when every wanted copy of each finish is owned', () => {
    expect(ownsAllWanted(entry({ quantityReg: 4, ownedReg: 2 }))).toBe(false);
    expect(ownsAllWanted(entry({ quantityReg: 4, ownedReg: 4 }))).toBe(true);
    expect(ownsAllWanted(entry({ quantityReg: 4, ownedReg: 6 }))).toBe(true);
    expect(ownsAllWanted(entry({ quantityReg: 1, ownedReg: 0 }))).toBe(false);
  });

  it('counts each finish by itself', () => {
    expect(ownsAllWanted(entry({ quantityReg: 1, quantityFoil: 1, ownedReg: 2, ownedFoil: 0 }))).toBe(false);
    expect(ownsAllWanted(entry({ quantityReg: 1, quantityFoil: 1, ownedReg: 1, ownedFoil: 1 }))).toBe(true);
    expect(ownsAllWanted(entry({ quantityReg: 0, quantityFoil: 2, ownedReg: 5, ownedFoil: 1 }))).toBe(false);
  });
});

describe('entryValue', () => {
  it('prices regular and foil copies separately and treats no price as nothing', () => {
    expect(entryValue(entry(), 2, 1)).toBe(15);
    expect(entryValue(entry({ priceReg: null, priceFoil: null }), 2, 1)).toBe(0);
  });
});

describe('buyLines', () => {
  it('leaves out copies already had and cards with nothing left', () => {
    const lines = buyLines(wishlist, [
      entry({ cardId: 1, quantityReg: 4, haveReg: 1 }),
      entry({ cardId: 2, quantityReg: 1, haveReg: 1 }),
      entry({ cardId: 3, quantityReg: 0, quantityFoil: 2 }),
    ]);
    expect(lines.map((line) => [line.entry.cardId, line.regular, line.foil])).toEqual([
      [1, 3, 0],
      [3, 0, 2],
    ]);
  });

  it('leaves out copies someone has marked as bought', () => {
    const lines = buyLines(wishlist, [entry({ quantityReg: 3, boughtReg: 2 })]);
    expect(lines[0].regular).toBe(1);
  });

  it('buys everything on a plain list, whatever has been ticked', () => {
    const lines = buyLines({ type: 'plain', tracking: 'ticks' }, [entry({ quantityReg: 2, haveReg: 2 })]);
    expect(lines[0].regular).toBe(2);
  });
});

describe('buyTotals', () => {
  it('adds up what is on the list, what is left to buy and what it costs', () => {
    const totals = buyTotals(wishlist, [
      entry({ cardId: 1, quantityReg: 4, haveReg: 1 }),
      entry({ cardId: 2, quantityReg: 1, quantityFoil: 1, printing: 'any', priceReg: 1, priceFoil: 3 }),
      entry({ cardId: 3, quantityReg: 2, haveReg: 2 }),
    ]);
    expect(totals).toEqual({
      totalQuantity: 8,
      alreadyQuantity: 3,
      toBuyQuantity: 5,
      toBuyValue: 3 * 2.5 + 1 + 3,
      exactQuantity: 3,
      anyQuantity: 2,
    });
  });

  it('is all zeroes for an empty list', () => {
    expect(buyTotals(wishlist, [])).toEqual({
      totalQuantity: 0,
      alreadyQuantity: 0,
      toBuyQuantity: 0,
      toBuyValue: 0,
      exactQuantity: 0,
      anyQuantity: 0,
    });
  });
});

describe('buyGroups', () => {
  const line = (cardId: number, regular: number, foil: number) => ({ entry: entry({ cardId }), regular, foil });

  it('puts regular copies and foil copies in separate groups, regular first', () => {
    const groups = buyGroups([line(1, 2, 0), line(2, 1, 3), line(3, 0, 1)]);
    expect(groups.map((group) => [group.finish, group.cardCount, group.quantity, group.part, group.parts])).toEqual([
      ['regular', 2, 3, 1, 1],
      ['foil', 2, 4, 1, 1],
    ]);
    expect(groups[0].lines.map((item) => item.entry.cardId)).toEqual([1, 2]);
    expect(groups[1].lines.map((item) => item.entry.cardId)).toEqual([2, 3]);
  });

  it('gives one group when only one finish is wanted, and none for nothing', () => {
    expect(buyGroups([line(1, 2, 0)]).map((group) => group.finish)).toEqual(['regular']);
    expect(buyGroups([line(1, 0, 2)]).map((group) => group.finish)).toEqual(['foil']);
    expect(buyGroups([])).toEqual([]);
  });

  it('cuts a finish into parts of 500 lines', () => {
    const lines = Array.from({ length: 1001 }, (_unused, index) => line(index + 1, 1, index < 3 ? 1 : 0));
    const groups = buyGroups(lines);
    expect(groups.map((group) => [group.finish, group.cardCount, group.part, group.parts])).toEqual([
      ['regular', 500, 1, 3],
      ['regular', 500, 2, 3],
      ['regular', 1, 3, 3],
      ['foil', 3, 1, 1],
    ]);
    expect(TCGPLAYER_MASS_ENTRY_CHUNK).toBe(500);
  });

  it('keeps every line exactly once per finish across the parts', () => {
    const lines = Array.from({ length: 7 }, (_unused, index) => line(index + 1, 1, 0));
    const ids = buyGroups(lines, 3).flatMap((group) => group.lines.map((item) => item.entry.cardId));
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('buildTcgplayerImport', () => {
  it('sends an exact printing with the TCGplayer set code', () => {
    expect(buildTcgplayerImport([{ entry: entry(), regular: 2, foil: 0 }], 'regular')).toBe('2 Lightning Bolt [3ED]');
  });

  it('prefers the name TCGplayer uses for the card', () => {
    const line = { entry: entry({ tcgplayerName: 'Lightning Bolt (Retro)' }), regular: 1, foil: 0 };
    expect(buildTcgplayerImport([line], 'regular')).toBe('1 Lightning Bolt (Retro) [3ED]');
  });

  it('sends only the copies of the finish asked for', () => {
    const lines = [
      { entry: entry(), regular: 2, foil: 1 },
      { entry: entry({ name: 'Counterspell', tcgplayerSetCode: '2ED' }), regular: 0, foil: 4 },
      { entry: entry({ name: 'Shivan Dragon' }), regular: 1, foil: 0 },
    ];
    expect(buildTcgplayerImport(lines, 'regular')).toBe('2 Lightning Bolt [3ED]||1 Shivan Dragon [3ED]');
    expect(buildTcgplayerImport(lines, 'foil')).toBe('1 Lightning Bolt [3ED]||4 Counterspell [2ED]');
  });

  it('never sends a line with a quantity of zero', () => {
    expect(buildTcgplayerImport([{ entry: entry(), regular: 2, foil: 0 }], 'foil')).toBe('');
  });

  it('makes a missing set code fail loudly rather than buy a different printing', () => {
    const line = { entry: entry({ tcgplayerSetCode: null }), regular: 1, foil: 0 };
    expect(buildTcgplayerImport([line], 'regular')).toBe('1 Lightning Bolt [Unknown Set Code]');
  });

  it('sends an any-printing card by name alone', () => {
    const line = {
      entry: entry({ printing: 'any', name: 'Sol Ring (Extended Art)', pureName: 'Sol Ring', tcgplayerSetCode: 'C21' }),
      regular: 1,
      foil: 0,
    };
    expect(buildTcgplayerImport([line], 'regular')).toBe('1 Sol Ring');
  });

  it('joins lines with a double pipe and returns nothing for no lines', () => {
    const lines = [
      { entry: entry(), regular: 1, foil: 0 },
      { entry: entry({ name: 'Counterspell', tcgplayerSetCode: '2ED' }), regular: 4, foil: 0 },
    ];
    expect(buildTcgplayerImport(lines, 'regular')).toBe('1 Lightning Bolt [3ED]||4 Counterspell [2ED]');
    expect(buildTcgplayerImport([], 'regular')).toBe('');
  });
});

describe('boughtValue', () => {
  it('is what the copies marked as bought cost, regular and foil', () => {
    expect(
      boughtValue([
        entry({ quantityReg: 2, boughtReg: 1, priceReg: 1.28 }),
        entry({ quantityReg: 0, quantityFoil: 1, boughtFoil: 1, priceFoil: 129.99 }),
        entry({ quantityReg: 3, priceReg: 5 }),
      ]),
    ).toBe(131.27);
  });

  it('only counts marks against copies that are still wanted', () => {
    expect(boughtValue([entry({ quantityReg: 4, haveReg: 3, boughtReg: 4, priceReg: 10 })])).toBe(10);
  });

  it('is 0 with no marks, no entries, or marks that were left out', () => {
    expect(boughtValue([])).toBe(0);
    expect(boughtValue([entry({ quantityReg: 2, priceReg: 9 })])).toBe(0);
    expect(boughtValue([entry({ quantityReg: 2, priceReg: 9, boughtReg: undefined, boughtFoil: undefined })])).toBe(0);
  });

  it('counts a card with no price as nothing', () => {
    expect(boughtValue([entry({ quantityReg: 1, boughtReg: 1, priceReg: null })])).toBe(0);
  });

  it('rounds to cents', () => {
    expect(boughtValue([entry({ quantityReg: 3, boughtReg: 3, priceReg: 0.1 })])).toBe(0.3);
  });
});

describe('myBought', () => {
  it('is nothing when the API did not say which marks are this browser’s', () => {
    expect(myBought({ boughtReg: 2, boughtFoil: 1 })).toEqual({ regular: 0, foil: 0 });
    expect(myBought({})).toEqual({ regular: 0, foil: 0 });
  });

  it('is this browser’s share of the marks, by finish', () => {
    expect(myBought({ boughtReg: 2, boughtFoil: 1, myBoughtReg: 1, myBoughtFoil: 1 })).toEqual({ regular: 1, foil: 1 });
  });

  it('is never more than is marked, and never below zero', () => {
    expect(myBought({ boughtReg: 1, boughtFoil: 0, myBoughtReg: 5, myBoughtFoil: 5 })).toEqual({ regular: 1, foil: 0 });
    expect(myBought({ boughtReg: 1, boughtFoil: 1, myBoughtReg: -3, myBoughtFoil: 1 })).toEqual({ regular: 0, foil: 1 });
    // The owner's view with the marks hidden.
    expect(myBought({ myBoughtReg: 1, myBoughtFoil: 1 })).toEqual({ regular: 0, foil: 0 });
  });
});
