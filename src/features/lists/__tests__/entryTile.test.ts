import type { ListEntry } from '@/api/lists/types';
import type { CardSettingGroup } from '@/components/cards/CardSettingsPanel';
import { fallbackPriceText, fallbackPriceType } from '@/features/lists/components/PriceFallbackInfo';
import { entryCardUrl, entryImageId, ownerLabel, tileCard, tileLabel, tilePrices } from '@/features/lists/entryTile';
import { listCardSettingGroups } from '@/features/lists/useListCardSettingGroups';

const entry = (overrides: Partial<ListEntry> = {}): ListEntry => ({
  cardId: 1327,
  name: 'Serra Angel',
  pureName: 'Serra Angel',
  setId: 3,
  setName: 'Revised Edition',
  setCode: '3ED',
  setSlug: 'revised-edition',
  collectorNumber: '39',
  rarity: 'uncommon',
  tcgplayerId: 1234,
  tcgplayerName: null,
  tcgplayerSetCode: '3ED',
  canBeFoil: true,
  canBeNonFoil: true,
  backScryfallId: null,
  cardKingdomUrl: 'mtg/3rd-edition/serra-angel',
  cardKingdomFoilUrl: null,
  journeysEndUrl: 'je/serra-angel',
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

describe('entryImageId', () => {
  it('shows an any-printing card as its cheapest printing, and any other as itself', () => {
    expect(entryImageId({ cardId: 10, printing: 'any', cheapestCardId: 77 })).toBe('77');
    expect(entryImageId({ cardId: 10, printing: 'exact', cheapestCardId: 77 })).toBe('10');
    // No other printing on record: the API sends no cheapest one.
    expect(entryImageId({ cardId: 10, printing: 'any', cheapestCardId: null })).toBe('10');
  });
});

describe('ownerLabel', () => {
  it('is how many are on the list, with the finish', () => {
    expect(ownerLabel({ type: 'wishlist', tracking: 'ticks' }, entry())).toBe('Want 4');
    expect(ownerLabel({ type: 'wishlist', tracking: 'off' }, entry({ quantityFoil: 1 }))).toBe('Want 4 + 1 foil');
    expect(ownerLabel({ type: 'plain', tracking: 'off' }, entry({ quantityReg: 0, quantityFoil: 2 }))).toBe('2 foil on list');
  });

  it('adds what is there already, when the list counts it', () => {
    expect(ownerLabel({ type: 'wishlist', tracking: 'ticks' }, entry({ haveReg: 1 }))).toBe('Want 4 · have 1');
    // A list that counts the collection names what is owned, finish included.
    expect(ownerLabel({ type: 'wishlist', tracking: 'collection' }, entry({ ownedReg: 1, ownedFoil: 2 }))).toBe(
      'Want 4 · Own 1 + 2 foil',
    );
    expect(ownerLabel({ type: 'trade', tracking: 'ticks' }, entry())).toBe('Offering 4 · Own 0');
    expect(ownerLabel({ type: 'wishlist', tracking: 'off' }, entry({ haveReg: 1 }))).toBe('Want 4');
  });

  it('keeps the finished word', () => {
    expect(ownerLabel({ type: 'wishlist', tracking: 'ticks' }, entry({ haveReg: 4, doneReg: 4 }))).toBe('Acquired');
  });
});

describe('tileLabel', () => {
  it('says how many are still wanted on a ticking wishlist', () => {
    expect(tileLabel({ type: 'wishlist', tracking: 'ticks' }, entry({ haveReg: 1 }))).toBe('Want 3');
    // Someone else's wishlist: they want it, you do not.
    expect(tileLabel({ type: 'wishlist', tracking: 'ticks' }, entry({ haveReg: 1 }), true)).toBe('Wants 3');
    expect(tileLabel({ type: 'trade', tracking: 'ticks' }, entry({ quantityFoil: 1 }), true)).toBe('Offering 5');
    expect(tileLabel({ type: 'trade', tracking: 'ticks' }, entry({ quantityFoil: 1 }))).toBe('Offering 5');
  });

  it('uses the kind’s own word once every copy is ticked', () => {
    const done = entry({ haveReg: 4 });
    expect(tileLabel({ type: 'wishlist', tracking: 'ticks' }, done)).toBe('Acquired');
    expect(tileLabel({ type: 'trade', tracking: 'ticks' }, done)).toBe('Traded');
    expect(tileLabel({ type: 'plain', tracking: 'ticks' }, done)).toBe('Done');
  });

  it('shows where the collection stands on a list that reads it, finished or not', () => {
    expect(tileLabel({ type: 'wishlist', tracking: 'collection' }, entry({ haveReg: 1 }))).toBe('Want 3');
    expect(tileLabel({ type: 'wishlist', tracking: 'collection' }, entry({ haveReg: 4 }))).toBe('Acquired');
  });

  it('is just the count when nothing is tracked, and says "on list" on a plain list', () => {
    expect(tileLabel({ type: 'wishlist', tracking: 'off' }, entry({ quantityFoil: 2 }))).toBe('x6');
    expect(tileLabel({ type: 'plain', tracking: 'ticks' }, entry())).toBe('4 on list');
    expect(tileLabel({ type: 'plain', tracking: 'off' }, entry())).toBe('4 on list');
  });
});

describe('tilePrices', () => {
  it('prices only the finishes that are on the list', () => {
    expect(tilePrices(entry())).toEqual({
      normal: { market: 2.5, low: 2.5, average: 2.5, high: 2.5 },
      foil: null,
    });
    expect(tilePrices(entry({ quantityReg: 0, quantityFoil: 2 }))).toEqual({
      normal: null,
      foil: { market: 10, low: 10, average: 10, high: 10 },
    });
    expect(tilePrices(entry({ quantityFoil: 1 }))).toMatchObject({ normal: { market: 2.5 }, foil: { market: 10 } });
  });

  it('puts a regular price under the type it came from, so the tile can say it is not the one chosen', () => {
    expect(tilePrices(entry({ priceRegType: 'low' })).normal).toEqual({ low: 2.5 });
    expect(tilePrices(entry({ priceRegType: 'market' })).normal).toEqual({ market: 2.5 });
    // A foil price has no type of its own.
    expect(tilePrices(entry({ quantityFoil: 1, priceRegType: 'low' })).foil).toMatchObject({ market: 10, high: 10 });
  });

  it('has no price for a card without one, or with a price of zero', () => {
    expect(tilePrices(entry({ priceReg: null }))).toEqual({ normal: null, foil: null });
    expect(tilePrices(entry({ priceReg: 0 }))).toEqual({ normal: null, foil: null });
  });
});

describe('tileCard', () => {
  it('names a printing with its own printed name as both', () => {
    expect(tileCard(entry({ name: 'Ragavan, Nimble Pilferer', flavorName: 'Zidane Tribal' })).name).toBe(
      'Ragavan, Nimble Pilferer (Zidane Tribal)',
    );
  });

  it('is the exact card, with its set, shops and card page', () => {
    expect(tileCard(entry({ backScryfallId: 'abc' }))).toMatchObject({
      id: '1327',
      name: 'Serra Angel',
      href: '/browse/cards/serra-angel/1327',
      setName: 'Revised Edition',
      setSlug: 'revised-edition',
      collectorNumber: '39',
      setLabel: undefined,
      tcgplayerId: 1234,
      cardKingdomUrl: 'mtg/3rd-edition/serra-angel',
      journeysEndUrl: 'je/serra-angel',
      backScryfallId: 'abc',
    });
  });

  it('never carries collection quantities, lists or locations', () => {
    const card = tileCard(entry());
    expect(card).not.toHaveProperty('quantityReg');
    expect(card).not.toHaveProperty('quantityFoil');
    expect(card).not.toHaveProperty('lists');
    expect(card).not.toHaveProperty('locations');
  });

  it('says "Any printing" and buys the cheapest printing when no one printing is meant', () => {
    const card = tileCard(entry({ printing: 'any', printingCount: 12, cheapestTcgplayerId: 777 }));
    expect(card.setLabel).toBe('Any printing');
    expect(card.tcgplayerId).toBe(777);
  });

  it('falls back to a name search when the cheapest printing has no TCGplayer id', () => {
    expect(tileCard(entry({ printing: 'any', cheapestTcgplayerId: null })).tcgplayerId).toBeUndefined();
  });

  it('links by the full name when the card has no pure name', () => {
    expect(tileCard(entry({ pureName: null, name: 'Fire // Ice' })).href).toBe('/browse/cards/fire-ice/1327');
  });

  it('sends the owner to the card in their own collection, and anyone else to Browse', () => {
    expect(tileCard(entry(), { viewer: 'owner', userId: 1337 }).href).toBe('/collections/1337/cards/serra-angel/1327');
    expect(tileCard(entry(), { viewer: 'visitor', userId: 1337 }).href).toBe('/browse/cards/serra-angel/1327');
    expect(entryCardUrl({ viewer: 'owner', userId: 1337 }, entry({ pureName: null, name: 'Fire // Ice' }))).toBe(
      '/collections/1337/cards/fire-ice/1327',
    );
    expect(entryCardUrl(undefined, entry())).toBe('/browse/cards/serra-angel/1327');
  });
});

describe('listCardSettingGroups', () => {
  const toggle = (key: string) => ({ key, label: key, isVisible: true, setVisibility: () => undefined, type: 'toggle' as const });
  const price: CardSettingGroup = { label: 'Price Settings', type: 'select', settings: [] };
  const gridGroups: CardSettingGroup[] = [
    { label: 'Card Fields', type: 'toggle', settings: ['name', 'set', 'price', 'locations', 'lists'].map(toggle) },
    price,
    { label: 'Layout Settings', type: 'select', settings: [] },
    { label: 'Card Size', type: 'slider', settings: [] },
  ];
  const tableGroups: CardSettingGroup[] = [
    { label: 'Table Columns', type: 'toggle', settings: ['tableSet', 'tablePrice'].map(toggle) },
    price,
  ];

  it('gives the grid Browse’s settings, without the fields a list tile does not show', () => {
    const groups = listCardSettingGroups(gridGroups, 'grid');
    expect(groups.map((group) => group.label)).toEqual(['Card Fields', 'Price Settings', 'Layout Settings', 'Card Size']);
    expect(groups[0].settings.map((setting) => setting.key)).toEqual(['name', 'set', 'price']);
  });

  it('gives the table the price type only', () => {
    expect(listCardSettingGroups(tableGroups, 'table').map((group) => group.label)).toEqual(['Price Settings']);
  });
});

describe('fallbackPriceType', () => {
  it('is the type shown when it is not the type asked for', () => {
    expect(fallbackPriceType({ priceReg: 2, priceRegType: 'low' }, 'market')).toBe('low');
    expect(fallbackPriceType({ priceReg: 2, priceRegType: 'market' }, 'market')).toBeNull();
    expect(fallbackPriceType({ priceReg: null, priceRegType: null }, 'market')).toBeNull();
    expect(fallbackPriceType({ priceReg: 2 }, 'market')).toBeNull();
    expect(fallbackPriceType({ priceReg: 2, priceRegType: 'low' }, undefined)).toBeNull();
  });

  it('says so in the words the card pages use', () => {
    expect(fallbackPriceText('market', 'low')).toBe('Market price is not available. Showing low price instead.');
  });
});
