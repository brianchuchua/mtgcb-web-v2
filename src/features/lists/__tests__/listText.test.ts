import {
  LIST_TYPES,
  LIST_TYPE_INFO,
  cardCount,
  defaultTrackingFor,
  doneLabel,
  entryName,
  formatListDate,
  money,
  parseApiDate,
  priceText,
  printingText,
  quantityText,
  rarityText,
  trackHeader,
  trackingFor,
  trackingOptionsFor,
  trackingQuestion,
} from '@/features/lists/listText';
import { formatMoneyIn } from '@/utils/money';

describe('list kinds', () => {
  it('has wording for every kind', () => {
    expect(LIST_TYPES).toEqual(['plain', 'wishlist', 'trade']);
    for (const type of LIST_TYPES) {
      const info = LIST_TYPE_INFO[type];
      for (const text of [info.label, info.tick, info.quantity, info.left, info.doneWord, info.cost, info.about]) {
        expect(text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('calls the kind Wishlist, not Wish list', () => {
    expect(LIST_TYPE_INFO.wishlist.label).toBe('Wishlist');
  });
});

describe('tracking', () => {
  it('gives a trade list no read-from-collection choice', () => {
    // Only a wishlist is asked. The other two have one answer, so no question.
    expect(trackingOptionsFor('wishlist')).toEqual(['collection', 'ticks']);
    expect(trackingOptionsFor('trade')).toEqual([]);
    expect(trackingOptionsFor('plain')).toEqual([]);
    expect(trackingQuestion('wishlist')).toBe('When does a card count as acquired?');
    expect(trackingQuestion('trade')).toBe('When does a card count as traded?');
    expect(trackingQuestion('plain')).toBe('When does a card count as done?');
  });

  it('starts a wishlist reading the collection, a trade list on ticking and a plain list off, as the API does', () => {
    expect(defaultTrackingFor('wishlist')).toBe('collection');
    expect(defaultTrackingFor('trade')).toBe('ticks');
    expect(defaultTrackingFor('plain')).toBe('off');
    // The kind decides. Only a wishlist keeps an answer it was given.
    expect(trackingFor('wishlist', 'ticks')).toBe('ticks');
    expect(trackingFor('wishlist', 'off')).toBe('collection');
    expect(trackingFor('plain', 'ticks')).toBe('off');
    expect(trackingFor('plain', 'collection')).toBe('off');
    expect(trackingFor('trade', 'collection')).toBe('ticks');
    expect(trackingFor('trade', 'off')).toBe('ticks');
  });

  it('names the tick column after the kind, or Have when the collection is read', () => {
    expect(trackHeader({ type: 'wishlist', tracking: 'ticks' })).toBe('Acquired');
    expect(trackHeader({ type: 'trade', tracking: 'ticks' })).toBe('Traded');
    expect(trackHeader({ type: 'plain', tracking: 'ticks' })).toBe('Done');
    expect(trackHeader({ type: 'wishlist', tracking: 'collection' })).toBe('Have');
    expect(doneLabel({ type: 'wishlist', tracking: 'collection' })).toBe('Has it');
    expect(doneLabel({ type: 'wishlist', tracking: 'ticks' })).toBe('Acquired');
  });
});

describe('money', () => {
  it('always shows two decimals and a thousands separator', () => {
    expect(money(0)).toBe('$0.00');
    expect(money(2.3)).toBe('$2.30');
    expect(money(1234.5)).toBe('$1,234.50');
  });

  it('treats a missing value as nothing', () => {
    expect(money(null)).toBe('$0.00');
    expect(money(undefined)).toBe('$0.00');
  });

  it('uses the formatter it is handed', () => {
    const euros = (usd: number) => formatMoneyIn(usd * 0.5, 'EUR');
    expect(money(10, euros)).toBe('€5.00');
    expect(money(null, euros)).toBe('€0.00');
  });
});

describe('cardCount', () => {
  it('says card for one and cards otherwise', () => {
    expect(cardCount(1)).toBe('1 card');
    expect(cardCount(0)).toBe('0 cards');
    expect(cardCount(12)).toBe('12 cards');
  });
});

describe('quantityText', () => {
  it('shows regular alone, foil alone, or both', () => {
    expect(quantityText(4, 0)).toBe('4');
    expect(quantityText(0, 2)).toBe('2 foil');
    expect(quantityText(4, 1)).toBe('4 + 1 foil');
    expect(quantityText(0, 0)).toBe('0');
  });
});

describe('printingText', () => {
  it('names the set and number of an exact printing', () => {
    expect(printingText({ printing: 'exact', setName: 'Revised Edition', collectorNumber: '162' })).toBe(
      'Revised Edition #162',
    );
    expect(printingText({ printing: 'exact', setName: 'Revised Edition', collectorNumber: null })).toBe(
      'Revised Edition',
    );
    expect(printingText({ printing: 'exact', setName: null, collectorNumber: null })).toBe('');
  });

  it('says Any printing for an any-printing card', () => {
    expect(printingText({ printing: 'any', setName: 'Revised Edition', collectorNumber: '162' })).toBe('Any printing');
  });
});

describe('entryName', () => {
  it('is the card name when the printing has no name of its own', () => {
    expect(entryName({ name: 'Serra Angel', flavorName: null })).toBe('Serra Angel');
    expect(entryName({ name: 'Serra Angel' })).toBe('Serra Angel');
    expect(entryName({ name: 'Serra Angel', flavorName: '  ' })).toBe('Serra Angel');
  });

  it('adds the name printed on the card, as edit cards and the goal picker do', () => {
    expect(entryName({ name: 'Ragavan, Nimble Pilferer', flavorName: 'Zidane Tribal' })).toBe(
      'Ragavan, Nimble Pilferer (Zidane Tribal)',
    );
  });

  it('does not say it twice when the card name already carries it', () => {
    expect(
      entryName({ name: "Orb of the Emissary - Alhammarret's Archive", flavorName: 'Orb of the Emissary' }),
    ).toBe("Orb of the Emissary - Alhammarret's Archive");
    expect(entryName({ name: 'ZIDANE TRIBAL - Ragavan', flavorName: 'Zidane Tribal' })).toBe('ZIDANE TRIBAL - Ragavan');
  });
});

describe('rarityText', () => {
  it('is the rarity as a word', () => {
    expect(rarityText({ printing: 'exact', rarity: 'mythic' })).toBe('Mythic');
    expect(rarityText({ printing: 'exact', rarity: 'common' })).toBe('Common');
  });

  it('is nothing for a card wanted in any printing, or one with no rarity', () => {
    expect(rarityText({ printing: 'any', rarity: 'rare' })).toBeNull();
    expect(rarityText({ printing: 'exact', rarity: null })).toBeNull();
  });
});

describe('dates', () => {
  it('reads the API’s timestamps as UTC', () => {
    expect(parseApiDate('2026-11-19 10:00:00.000')?.toISOString()).toBe('2026-11-19T10:00:00.000Z');
    expect(parseApiDate('2026-11-19 10:00:00.5')?.toISOString()).toBe('2026-11-19T10:00:00.500Z');
    expect(parseApiDate('2026-11-19T10:00:00.000Z')?.toISOString()).toBe('2026-11-19T10:00:00.000Z');
  });

  it('returns nothing for a missing or broken value', () => {
    expect(parseApiDate(null)).toBeNull();
    expect(parseApiDate('')).toBeNull();
    expect(parseApiDate('not a date')).toBeNull();
    expect(formatListDate(null)).toBe('');
    expect(formatListDate('not a date')).toBe('');
  });

  it('formats a date as month, day and year', () => {
    expect(formatListDate('2026-11-19 12:00:00.000')).toMatch(/^Nov (18|19|20), 2026$/);
  });
});

describe('priceText', () => {
  it('shows a price like money does', () => {
    expect(priceText(1.5)).toBe('$1.50');
    expect(priceText(1234.5)).toBe('$1,234.50');
  });

  it('shows a dash for a card with no price, not $0.00', () => {
    expect(priceText(null)).toBe('—');
    expect(priceText(undefined)).toBe('—');
    expect(priceText(0)).toBe('—');
  });

  it('uses the formatter it is handed, and still shows a dash for no price', () => {
    const euros = (usd: number) => formatMoneyIn(usd * 0.5, 'EUR');
    expect(priceText(10, euros)).toBe('€5.00');
    expect(priceText(null, euros)).toBe('—');
  });
});
