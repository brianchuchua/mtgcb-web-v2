import type { CardModel } from '@/api/browse/types';
import {
  CardPrintSource,
  DEFAULT_COLUMNS,
  QR_URL_MAX,
  cardFacts,
  cardPrice,
  cardPriceInfo,
  cardRows,
  cardSubtitle,
  colorIdentityText,
  colorText,
  defaultOwned,
  filterCards,
  finishLabel,
  hasColorColumn,
  hasFinishChoice,
  hasOwnedChoice,
  needText,
  ownedLabel,
  ownedText,
  planCards,
  priceHeading,
  printContext,
  qrUrlFor,
  rarityText,
  setRows,
  setsValue,
} from '@/features/print/viewPrint';
import type { Set as MtgSet } from '@/types/sets';

const card = (over: Partial<CardModel>): CardModel =>
  ({
    id: '1',
    name: 'Serra Angel',
    setId: '8',
    setName: 'Revised Edition',
    collectorNumber: '40',
    rarity: 'uncommon',
    type: 'Creature',
    market: '4.59',
    low: '3.00',
    average: null,
    high: null,
    foil: null,
    ...over,
  }) as CardModel;

const source = (apiArgs: CardPrintSource['apiArgs']): CardPrintSource => ({
  kind: 'cards',
  apiArgs,
  pageItems: [],
  total: 0,
  priceType: 'market',
});

const BROWSE = { collection: false, goal: false };
const MINE = { collection: true, goal: false };
const GOAL = { collection: true, goal: true };

describe('what the page is', () => {
  it('reads a collection and a goal from what the page asked for', () => {
    expect(printContext(source({}))).toEqual(BROWSE);
    expect(printContext(source({ userId: 5 }))).toEqual(MINE);
    expect(printContext(source({ userId: 5, goalId: 9 }))).toEqual(GOAL);
    expect(printContext(source({ goalId: 9 }))).toEqual(BROWSE);
  });

  it('offers owned or missing only with a collection, and starts a goal on what it needs', () => {
    expect(hasOwnedChoice(source({}))).toBe(false);
    expect(hasOwnedChoice(source({ userId: 5 }))).toBe(true);
    expect(defaultOwned(source({ userId: 5 }))).toBe('both');
    expect(defaultOwned(source({ userId: 5, goalId: 9 }))).toBe('missing');
  });

  it('has nothing to choose when the page already shows one side of a goal', () => {
    const narrowed = source({ userId: 5, goalId: 9, showGoals: 'incomplete' });
    expect(hasOwnedChoice(narrowed)).toBe(false);
    expect(defaultOwned(narrowed)).toBe('both');
  });
});

describe('owned and missing', () => {
  const cards = [
    card({ id: '1', quantityReg: 2 }),
    card({ id: '2', quantityFoil: 1 }),
    card({ id: '3' }),
    card({ id: '4', quantityReg: 0, quantityFoil: 0 }),
  ];

  it('splits a collection by whether any copy is owned', () => {
    expect(filterCards(cards, 'owned', MINE).map((c) => c.id)).toEqual(['1', '2']);
    expect(filterCards(cards, 'missing', MINE).map((c) => c.id)).toEqual(['3', '4']);
    expect(filterCards(cards, 'both', MINE)).toHaveLength(4);
  });

  it('splits a goal by whether the goal is met, not by owning a copy', () => {
    const goal = [card({ id: '1', quantityReg: 1, goalFullyMet: false }), card({ id: '2', goalFullyMet: true })];
    expect(filterCards(goal, 'missing', GOAL).map((c) => c.id)).toEqual(['1']);
    expect(filterCards(goal, 'owned', GOAL).map((c) => c.id)).toEqual(['2']);
  });

  it('never filters a page with no collection', () => {
    expect(filterCards(cards, 'missing', BROWSE)).toHaveLength(4);
  });

  it('names each side in the goal’s words or the collection’s', () => {
    expect(ownedLabel('missing', MINE)).toBe('Missing cards');
    expect(ownedLabel('missing', GOAL)).toBe('Cards the goal still needs');
    expect(ownedLabel('both', GOAL)).toBe('All cards');
  });

  it('writes amounts with the finish named', () => {
    expect(ownedText(card({ quantityReg: 2 }))).toBe('2');
    expect(ownedText(card({ quantityFoil: 1 }))).toBe('1 foil');
    expect(ownedText(card({ quantityReg: 2, quantityFoil: 1 }))).toBe('2 + 1 foil');
    expect(ownedText(card({}))).toBe('');
    expect(needText(card({ goalRegNeeded: 1, goalAllNeeded: 2 }))).toBe('1 + 2 any');
  });
});

describe('which finish counts', () => {
  const cards = [
    card({ id: 'both', quantityReg: 1, quantityFoil: 1, canBeFoil: true, canBeNonFoil: true }),
    card({ id: 'foils', quantityFoil: 4, canBeFoil: true, canBeNonFoil: true }),
    card({ id: 'none', canBeFoil: true, canBeNonFoil: true }),
    card({ id: 'never foil', quantityReg: 1, canBeFoil: false, canBeNonFoil: true }),
    card({ id: 'only foil', canBeFoil: true, canBeNonFoil: false }),
  ];
  const ids = (side: 'missing' | 'owned' | 'both', finish: 'any' | 'regular' | 'foil') =>
    filterCards(cards, side, MINE, finish).map((c) => c.id);

  it('lists a card owned only in foil as missing its regular copy', () => {
    expect(ids('missing', 'any')).toEqual(['none', 'only foil']);
    expect(ids('missing', 'regular')).toEqual(['foils', 'none']);
    expect(ids('owned', 'regular')).toEqual(['both', 'never foil']);
  });

  it('does not list a card as missing a finish it was never made in', () => {
    expect(ids('missing', 'foil')).toEqual(['none', 'only foil']);
    expect(ids('owned', 'foil')).toEqual(['both', 'foils']);
  });

  it('checks boxes by the finish and drops no card when all are printed', () => {
    expect(ids('both', 'regular')).toHaveLength(5);
    const done = cardRows(cards, MINE, 'market', 'regular').map((row) => row.done);
    expect(done).toEqual([true, false, false, true, false]);
  });

  it('never prices one finish with the other', () => {
    const both = card({ foil: '9.5' });
    expect(cardPriceInfo(both, 'market', 'foil')).toEqual({ price: 9.5, otherType: false, foilPrice: false });
    expect(cardPriceInfo(card({}), 'market', 'foil').price).toBeNull();
    const foilOnly = card({ market: null, low: null, foil: '9.5' });
    expect(cardPriceInfo(foilOnly, 'market', 'regular').price).toBeNull();
    expect(cardPriceInfo(foilOnly, 'market', 'any').price).toBe(9.5);
    const plan = planCards(cardRows([both], MINE, 'market', 'foil'));
    const facts = cardFacts(plan, { prices: true, priceType: 'market', printedOn: new Date(), finish: 'foil' });
    expect(facts.find((fact) => fact.label === 'Price type')?.value).toBe('Foil');
    expect(facts.find((fact) => fact.label === 'Total, one foil of each')?.value).toBe('$9.50');
    expect([priceHeading('foil'), priceHeading('regular'), priceHeading('any')]).toEqual(['Foil price', 'Price', 'Price']);
  });

  it('is not offered with a goal, which decides that itself', () => {
    expect(hasFinishChoice(source({ userId: 5 }))).toBe(true);
    expect(hasFinishChoice(source({ userId: 5, goalId: 9 }))).toBe(false);
    expect(hasFinishChoice(source({}))).toBe(false);
  });

  it('is worded for the side being printed, and named on the sheet', () => {
    expect(finishLabel('regular', 'missing')).toBe('No regular copy');
    expect(finishLabel('regular', 'both')).toBe('A regular copy');
    expect(cardSubtitle({ owned: 'missing', finish: 'regular', context: MINE })).toBe('Cards with no regular copy');
    expect(cardSubtitle({ owned: 'both', finish: 'foil', context: MINE })).toBe('Checked off with a foil copy');
    expect(cardSubtitle({ owned: 'missing', finish: 'any', context: MINE })).toBe('Missing cards');
  });
});

describe('colors', () => {
  it('writes them in the order the game does', () => {
    expect(colorText(card({ colors_array: ['G', 'U', 'W'] }))).toBe('{W}{U}{G}');
  });

  it('gives every colorless card the diamond, a land too', () => {
    expect(colorText(card({ colors_array: [], type: 'Artifact' }))).toBe('{C}');
    expect(colorText(card({ colors_array: [], type: 'Land \u2014 Plains Island' }))).toBe('{C}');
    expect(colorText(card({ colors_array: ['G'], type: 'Land Creature \u2014 Forest Dryad' }))).toBe('{G}');
  });

  it('asks symbols or text only when the sheet has a color column', () => {
    expect(hasColorColumn(DEFAULT_COLUMNS, 'detailed')).toBe(false);
    expect(hasColorColumn({ ...DEFAULT_COLUMNS, manaCost: true }, 'detailed')).toBe(true);
    expect(hasColorColumn({ ...DEFAULT_COLUMNS, manaCost: true }, 'compact')).toBe(false);
    expect(hasColorColumn({ ...DEFAULT_COLUMNS, color: true }, 'compact')).toBe(true);
  });

  it('gives a land its color identity', () => {
    expect(colorIdentityText(card({ color_identities_array: ['U', 'W'], type: 'Land' }))).toBe('{W}{U}');
    expect(colorIdentityText(card({ color_identities_array: [], type: 'Land' }))).toBe('{C}');
  });
});

describe('rows', () => {
  it('prices one copy at the page’s price type, falling back to market and then foil', () => {
    expect(cardPrice(card({}), 'low')).toBe(3);
    expect(cardPrice(card({}), 'high')).toBe(4.59);
    expect(cardPrice(card({ market: null, low: null, foil: '9.5' }), 'market')).toBe(9.5);
    expect(cardPrice(card({ market: null, low: null }), 'market')).toBeNull();
  });

  it('falls back through the other regular prices as the page does, and says when it did', () => {
    expect(cardPriceInfo(card({}), 'market')).toEqual({ price: cardPrice(card({}), 'market'), otherType: false, foilPrice: false });
    expect(cardPriceInfo(card({ market: null, low: '3' }), 'market')).toEqual({ price: 3, otherType: true, foilPrice: false });
    expect(cardPriceInfo(card({ low: null, market: '2' }), 'low')).toEqual({ price: 2, otherType: true, foilPrice: false });
    // A foil-only card's foil price is the only price it has: no asterisk.
    expect(cardPriceInfo(card({ market: null, low: null, average: null, high: null, foil: '9.5' }), 'market')).toEqual({
      price: 9.5,
      otherType: false,
      foilPrice: true,
    });
    expect(cardRows([card({ market: null, low: '3' })], BROWSE, 'market')[0]).toMatchObject({ price: 3, otherPriceType: true });
  });

  it('checks a row that is owned, and leaves Browse unchecked', () => {
    const owned = card({ quantityReg: 1 });
    expect(cardRows([owned], MINE, 'market')[0]).toMatchObject({ done: true, owned: '1', rarity: 'Uncommon' });
    expect(cardRows([owned], BROWSE, 'market')[0]).toMatchObject({ done: false, owned: '' });
  });

  it('writes a rarity it does not know with a capital', () => {
    expect(rarityText('mythic')).toBe('Mythic');
    expect(rarityText('timeshifted')).toBe('Timeshifted');
    expect(rarityText(null)).toBe('');
  });
});

describe('sets on the sheet', () => {
  const rows = (ids: string[]) =>
    cardRows(
      ids.map((setId, index) => card({ id: String(index), setId, setName: `Set ${setId}` })),
      BROWSE,
      'market',
    );

  it('has no heading for one set', () => {
    const plan = planCards(rows(['8', '8']));
    expect(plan.groups).toHaveLength(1);
    expect(plan.groups[0].setName).toBeNull();
    expect(plan.setOnRows).toBe(false);
    expect(plan.total).toBe(9.18);
  });

  it('heads each set when every set’s cards sit together and sets have a few cards each', () => {
    const plan = planCards(rows(['8', '8', '8', '8', '9', '9', '9', '9']));
    expect(plan.groups.map((group) => group.setName)).toEqual(['Set 8', 'Set 9']);
    expect(plan.setOnRows).toBe(false);
  });

  it('names the set on the row when sets have only a card or two each', () => {
    const plan = planCards(rows(['8', '8', '9']));
    expect(plan.groups).toHaveLength(1);
    expect(plan.setOnRows).toBe(true);
  });

  it('names the set on each row when the sets are mixed up', () => {
    const plan = planCards(rows(['8', '9', '8']));
    expect(plan.groups).toHaveLength(1);
    expect(plan.setOnRows).toBe(true);
  });

  it('plans nothing for no cards', () => {
    expect(planCards([])).toMatchObject({ groups: [], count: 0, total: 0 });
  });
});

describe('the top of the sheet', () => {
  it('leaves the price facts out when prices are', () => {
    const plan = planCards(cardRows([card({})], BROWSE, 'market'));
    const printedOn = new Date(2026, 11, 18);
    expect(cardFacts(plan, { prices: true, priceType: 'low', printedOn }).map((fact) => fact.label)).toEqual([
      'Cards',
      'Total, one of each',
      'Price type',
      'Printed',
    ]);
    expect(cardFacts(plan, { prices: false, priceType: 'low', printedOn }).map((fact) => fact.label)).toEqual([
      'Cards',
      'Printed',
    ]);
  });

  it('says whose collection, which goal and which side', () => {
    expect(cardSubtitle({ username: 'Manath', goalName: 'Every angel', owned: 'missing', context: GOAL })).toBe(
      'Manath\u2019s collection \u00b7 Goal: Every angel \u00b7 Cards the goal still needs',
    );
    expect(cardSubtitle({ owned: 'both', context: BROWSE })).toBeNull();
  });
});

describe('sets', () => {
  const set = (over: Partial<MtgSet>): MtgSet =>
    ({ id: '8', name: 'Revised Edition', code: '3ED', releasedAt: '1994-04-11', cardCount: '306', ...over }) as MtgSet;

  it('has no collection numbers on Browse', () => {
    expect(setRows([set({})], { collection: false, withSubsets: false })[0]).toMatchObject({
      cards: 306,
      released: 'Apr 1994',
      collected: null,
      percent: null,
      value: null,
    });
  });

  it('counts subsets in when the page does', () => {
    const withSubs = set({
      uniquePrintingsCollectedInSet: 10,
      uniquePrintingsCollectedInSetIncludingSubsets: 25,
      cardCountIncludingSubsets: '400',
      percentageCollected: 3.27,
      percentageCollectedIncludingSubsets: 6.25,
      totalValue: 12.5,
      totalValueIncludingSubsets: 40,
    });
    expect(setRows([withSubs], { collection: true, withSubsets: false })[0]).toMatchObject({
      cards: 306,
      collected: 10,
      percent: 3.3,
      value: 12.5,
    });
    const rows = setRows([withSubs], { collection: true, withSubsets: true });
    expect(rows[0]).toMatchObject({ cards: 400, collected: 25, percent: 6.3, value: 40 });
    expect(setsValue(rows)).toBe(40);
  });
});

describe('the QR code', () => {
  const mine = { ownCollection: true, collectionIsPublic: false };
  const theirs = { ownCollection: false, collectionIsPublic: false };

  it('is for pages someone else can open', () => {
    expect(qrUrlFor('https://x/browse?name=a', '/browse', mine)).toBe('https://x/browse?name=a');
    expect(qrUrlFor('https://x/collections/5', '/collections/5', theirs)).toBe('https://x/collections/5');
    expect(qrUrlFor('https://x/collections/5', '/collections/5', mine)).toBeNull();
    expect(qrUrlFor('https://x/collections/5', '/collections/5', { ...mine, collectionIsPublic: true })).not.toBeNull();
    expect(qrUrlFor('https://x/goals', '/goals', mine)).toBeNull();
  });

  it('is left out when the address is too long to scan from paper', () => {
    const long = `https://x/browse?name=${'a'.repeat(QR_URL_MAX)}`;
    expect(qrUrlFor(long, '/browse', mine)).toBeNull();
  });
});
