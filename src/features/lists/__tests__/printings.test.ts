import { cheapestPrinting, printingName, printingPrice } from '@/features/lists/printings';
import { formatMoneyIn } from '@/utils/money';

describe('printingName', () => {
  it('names a printing by its set and number', () => {
    expect(printingName({ setName: 'Mystery Booster 2', collectorNumber: '153' })).toBe('Mystery Booster 2 #153');
    expect(printingName({ setName: 'Revised Edition', collectorNumber: null })).toBe('Revised Edition');
    expect(printingName({ setName: null, collectorNumber: '7' })).toBe('Unknown set #7');
    expect(printingName(null)).toBe('');
  });
});

describe('cheapestPrinting', () => {
  it('is the lowest regular price, and the lowest id between equals, as the API picks it', () => {
    const printings = [
      { cardId: 30, priceReg: 2 },
      { cardId: 20, priceReg: 0.5 },
      { cardId: 10, priceReg: 0.5 },
      { cardId: 5, priceReg: null },
    ];
    expect(cheapestPrinting(printings)?.cardId).toBe(10);
  });

  it('passes over gold-bordered and oversized printings while a playable one has a price', () => {
    const printings = [
      { cardId: 1, priceReg: 4.98, playable: false },
      { cardId: 2, priceReg: 8.11, playable: true },
      { cardId: 3, priceReg: 9.5, playable: true },
    ];
    expect(cheapestPrinting(printings)?.cardId).toBe(2);
  });

  it('falls back to them when nothing playable has a price', () => {
    const printings = [
      { cardId: 1, priceReg: 4.98, playable: false },
      { cardId: 2, priceReg: null, playable: true },
    ];
    expect(cheapestPrinting(printings)?.cardId).toBe(1);
  });

  it('treats a printing with no flag as playable, as an older response has none', () => {
    expect(cheapestPrinting([{ cardId: 1, priceReg: 2 }, { cardId: 2, priceReg: 1, playable: false }])?.cardId).toBe(1);
  });

  it('is null when nothing has a price', () => {
    expect(cheapestPrinting([{ cardId: 1, priceReg: null }])).toBeNull();
    expect(cheapestPrinting([])).toBeNull();
  });
});

describe('printingPrice', () => {
  it('is the regular price, the foil price marked as foil, or nothing', () => {
    expect(printingPrice({ priceReg: 0.22, priceFoil: 3 })).toBe('$0.22');
    expect(printingPrice({ priceReg: null, priceFoil: 12.5 })).toBe('$12.50 foil');
    expect(printingPrice({ priceReg: null, priceFoil: null })).toBeNull();
  });

  it('uses the formatter it is handed', () => {
    const euros = (usd: number) => formatMoneyIn(usd * 0.5, 'EUR');
    expect(printingPrice({ priceReg: 10, priceFoil: 3 }, euros)).toBe('€5.00');
    expect(printingPrice({ priceReg: null, priceFoil: 3 }, euros)).toBe('€1.50 foil');
  });
});
