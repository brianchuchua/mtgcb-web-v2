import { printPriceFootnote } from '@/components/print/priceNote';
import type { ListEntry } from '@/api/lists/types';
import {
  entriesHaveNotes,
  entriesHavePrices,
  hasPrintScopeChoice,
  printCopies,
  printFacts,
  printQuantityHeader,
  printRows,
  printScopeLabel,
  printSubtitle,
  printValue,
} from '../listPrint';
import { FOOTER_TITLE_MAX, footerTitle, printCss } from '@/components/print/printCss';

const entry = (over: Partial<ListEntry> = {}): ListEntry =>
  ({
    cardId: 1,
    name: 'Serra Angel',
    setName: 'Revised Edition',
    collectorNumber: '40',
    printing: 'exact',
    rarity: 'uncommon',
    quantityReg: 2,
    quantityFoil: 0,
    doneReg: 0,
    doneFoil: 0,
    haveReg: 0,
    haveFoil: 0,
    priceReg: 1.5,
    priceFoil: 10,
    note: null,
    ...over,
  }) as ListEntry;

const wishlist = { type: 'wishlist', tracking: 'collection' } as const;
const plain = { type: 'plain', tracking: 'off' } as const;
const trade = { type: 'trade', tracking: 'ticks' } as const;

describe('printRows', () => {
  it('prints the whole list with each finish named', () => {
    const rows = printRows(wishlist, [entry({ quantityReg: 2, quantityFoil: 1, haveReg: 2 })], 'all');
    expect(rows).toEqual([
      {
        cardId: 1,
        name: 'Serra Angel',
        printing: 'Revised Edition #40',
        rarity: 'Uncommon',
        amount: '2 regular + 1 foil',
        copies: 3,
        value: 13,
        otherPriceType: false,
        note: null,
        done: false,
        status: '2 regular acquired',
      },
    ]);
  });

  it('a partly finished card names the finish only when both are wanted', () => {
    const status = (over: object) => printRows(wishlist, [entry(over)], 'all')[0].status;
    expect(status({ quantityReg: 1, quantityFoil: 1, haveFoil: 1 })).toBe('1 foil acquired');
    expect(status({ quantityReg: 2, quantityFoil: 2, haveReg: 1, haveFoil: 1 })).toBe('1 regular + 1 foil acquired');
    expect(status({ quantityReg: 3, haveReg: 2 })).toBe('2 of 3 acquired');
    expect(status({ quantityReg: 0, quantityFoil: 2, haveFoil: 1 })).toBe('1 of 2 acquired');
  });

  it('marks a finished card on the whole list as done, in the kind\'s word', () => {
    const [acquired] = printRows(wishlist, [entry({ quantityReg: 2, haveReg: 2 })], 'all');
    expect(acquired).toMatchObject({ done: true, status: 'Acquired' });
    const [traded] = printRows(trade, [entry({ quantityReg: 1, haveReg: 1 })], 'all');
    expect(traded).toMatchObject({ done: true, status: 'Traded' });
    const [open] = printRows(wishlist, [entry()], 'all');
    expect(open).toMatchObject({ done: false, status: null });
  });

  it('never marks anything on a plain list, or on a sheet of what is left', () => {
    const [onPlain] = printRows(plain, [entry({ quantityReg: 1, haveReg: 1, doneReg: 1 })], 'all');
    expect(onPlain).toMatchObject({ done: false, status: null });
    const [left] = printRows(wishlist, [entry({ quantityReg: 4, haveReg: 2 })], 'left');
    expect(left).toMatchObject({ amount: '2 regular', done: false, status: null });
  });

  it('prints a flavor name after the card name', () => {
    const [row] = printRows(plain, [entry({ name: 'Ragavan, Nimble Pilferer', flavorName: 'Zidane Tribal' })], 'all');
    expect(row.name).toBe('Ragavan, Nimble Pilferer (Zidane Tribal)');
  });

  it('prints only what is left: less what is had, less what is marked as bought', () => {
    const rows = printRows(
      wishlist,
      [
        entry({ cardId: 1, quantityReg: 4, haveReg: 2 }),
        entry({ cardId: 2, quantityReg: 1, haveReg: 1 }),
        entry({ cardId: 3, quantityReg: 3, boughtReg: 1 }),
        entry({ cardId: 4, quantityReg: 1, quantityFoil: 1, haveFoil: 1 }),
      ],
      'left',
    );
    expect(rows.map((row) => [row.cardId, row.amount, row.value])).toEqual([
      [1, '2 regular', 3],
      [3, '2 regular', 3],
      [4, '1 regular', 1.5],
    ]);
  });

  it('keeps the order it is given, names an any-printing card as that, and has no value without a price', () => {
    const rows = printRows(plain, [
      entry({ cardId: 9, name: 'Zebra', printing: 'any', priceReg: null }),
      entry({ cardId: 8, name: 'Apple', quantityReg: 0, quantityFoil: 2, note: 'the old one' }),
    ], 'all');
    expect(rows.map((row) => [row.name, row.printing, row.amount, row.value, row.note])).toEqual([
      ['Zebra', 'Any printing', '2 regular', null, null],
      ['Apple', 'Revised Edition #40', '2 foil', 20, 'the old one'],
    ]);
    // An any-printing card has no one rarity; a card with none says so too.
    expect(rows.map((row) => row.rarity)).toEqual([null, 'Uncommon']);
    expect(printRows(plain, [entry({ rarity: null }), entry({ rarity: 'mythic' })], 'all').map((row) => row.rarity)).toEqual([null, 'Mythic']);
  });

  it('adds copies and value up', () => {
    const rows = printRows(plain, [entry(), entry({ cardId: 2, quantityFoil: 1, priceReg: 0.1, priceFoil: 0.2 })], 'all');
    expect(printCopies(rows)).toBe(5);
    expect(printValue(rows)).toBe(3.4);
  });
});

describe('what the print dialog offers', () => {
  it('offers the choice of cards only where the two differ', () => {
    expect(hasPrintScopeChoice(wishlist, [entry()])).toBe(false);
    expect(hasPrintScopeChoice(plain, [entry({ haveReg: 2 })])).toBe(false);
    expect(hasPrintScopeChoice(wishlist, [entry({ haveReg: 1 })])).toBe(true);
    expect(hasPrintScopeChoice(wishlist, [entry(), entry({ cardId: 2, haveReg: 2 })])).toBe(true);
    expect(hasPrintScopeChoice(wishlist, [entry({ boughtReg: 1 })])).toBe(true);
  });

  it('words the choice by the kind of list', () => {
    expect(printScopeLabel(wishlist, 'left')).toBe('Cards still wanted');
    expect(printScopeLabel(trade, 'left')).toBe('Cards still up for trade');
    expect(printScopeLabel(wishlist, 'all')).toBe('All cards');
  });

  it('knows whether there are prices or notes to include', () => {
    expect(entriesHavePrices([entry({ priceReg: null, priceFoil: null })])).toBe(false);
    expect(entriesHavePrices([entry()])).toBe(true);
    expect(entriesHaveNotes([entry()])).toBe(false);
    expect(entriesHaveNotes([entry({ note: 'x' })])).toBe(true);
  });
});

describe('printFacts', () => {
  const on = new Date(2026, 11, 14);

  it('says what is left on a narrowed wishlist, with its cost and the price type', () => {
    const rows = printRows(wishlist, [entry({ quantityReg: 4, haveReg: 1 })], 'left');
    expect(printFacts(wishlist, rows, { scope: 'left', prices: true }, on, 'low')).toEqual([
      { label: 'Cards', value: '3 still wanted' },
      { label: 'Total', value: '$4.50' },
      { label: 'Price type', value: 'Low' },
      { label: 'Printed', value: 'December 14, 2026' },
    ]);
  });

  it('is the plain count for the whole list, and leaves cost and price type out when prices are off', () => {
    const rows = printRows(trade, [entry({ quantityReg: 1 })], 'all');
    expect(printFacts(trade, rows, { scope: 'all', prices: false }, on, 'average')).toEqual([
      { label: 'Cards', value: '1' },
      { label: 'Printed', value: 'December 14, 2026' },
    ]);
  });

  it('names every price type', () => {
    const rows = printRows(trade, [entry()], 'all');
    const named = (['market', 'low', 'average', 'high'] as const).map(
      (type) => printFacts(trade, rows, { scope: 'all', prices: true }, on, type)[2].value,
    );
    expect(named).toEqual(['Market', 'Low', 'Average', 'High']);
  });
});

describe('printSubtitle', () => {
  it('names the kind and the owner', () => {
    expect(printSubtitle(wishlist, 'Manath')).toBe('Wishlist by Manath');
    expect(printSubtitle(trade, 'Manath')).toBe('Trade List by Manath');
    expect(printSubtitle({ type: 'plain', tracking: 'off' }, 'Manath')).toBe('List by Manath');
    expect(printSubtitle(wishlist, null)).toBe('Wishlist');
  });
});

describe('printQuantityHeader', () => {
  it('heads the amounts with the list\'s own word, not Qty', () => {
    expect(printQuantityHeader(wishlist, false)).toBe('Want');
    expect(printQuantityHeader(wishlist, true)).toBe('Wants');
    expect(printQuantityHeader(trade, true)).toBe('Offering');
    expect(printQuantityHeader(plain, false)).toBe('On list');
  });
});

describe('footerTitle', () => {
  it('leaves a short title alone and cuts a long one to fit its box', () => {
    expect(footerTitle('Commander Upgrades')).toBe('Commander Upgrades');
    const long = 'Favourite art from the nineties, the long name edition, part two';
    expect(footerTitle(long).length).toBeLessThanOrEqual(FOOTER_TITLE_MAX);
    expect(long.startsWith(footerTitle(long).slice(0, -1))).toBe(true);
    expect(footerTitle(long).endsWith('\u2026')).toBe(true);
  });

  it('gives the three footer boxes fixed widths, so the site stays centred', () => {
    const css = printCss('x'.repeat(200));
    expect(css).toMatch(/@bottom-left \{[^}]*width: 38%/);
    expect(css).toMatch(/@bottom-center \{[^}]*width: 24%[^}]*text-align: center/);
    expect(css).toMatch(/@bottom-right \{[^}]*width: 38%/);
    expect(css).not.toContain('x'.repeat(FOOTER_TITLE_MAX));
  });
});

describe('printCss', () => {
  it('puts a title with quotes, slashes and line breaks safely in the page footer', () => {
    const css = printCss('My "best" \\ list\nline two');
    expect(css).toContain('content: "My \\"best\\" \\\\ list line two";');
  });

  it('hides everything but the print root on paper, and the print root on screen', () => {
    const css = printCss('x');
    expect(css).toContain('[data-print-root] { display: none; }');
    expect(css).toContain('body > *:not([data-print-root]) { display: none !important; }');
    expect(css).toContain('counter(page)');
    expect(css).toContain('mtgcollectionbuilder.com');
    expect(css).not.toContain('mtgcb.com');
    // The app is dark: without these Chrome paints the page margins dark.
    expect(css).toContain('color-scheme: light only !important');
  });
});

describe('a price of another type', () => {
  it('marks the row when the regular copies are priced at a type that was not chosen', () => {
    const other = entry({ priceRegType: 'low' });
    expect(printRows(plain, [other], 'all', 'market')[0].otherPriceType).toBe(true);
    expect(printRows(plain, [other], 'all', 'low')[0].otherPriceType).toBe(false);
    expect(printRows(plain, [entry({ priceRegType: 'market' })], 'all', 'market')[0].otherPriceType).toBe(false);
    // No price type known, or foil copies only: nothing to mark.
    expect(printRows(plain, [other], 'all')[0].otherPriceType).toBe(false);
    expect(printRows(plain, [entry({ quantityReg: 0, quantityFoil: 1, priceRegType: 'low' })], 'all', 'market')[0].otherPriceType).toBe(false);
  });

  it('adds the asterisk sentence to the small print only when a price has one', () => {
    expect(printPriceFootnote('Disclaimer.', 'Market', true)).toBe('* No market price. Another price type is shown. Disclaimer.');
    expect(printPriceFootnote('Disclaimer.', 'Market', false)).toBe('Disclaimer.');
    expect(printPriceFootnote('Disclaimer.', null, true)).toBe('Disclaimer.');
  });
});
