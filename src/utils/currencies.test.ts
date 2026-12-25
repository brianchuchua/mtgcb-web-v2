import { CURRENCIES, currencyLabel, currencyName, isSupportedCurrency } from './currencies';
import { formatMoneyIn } from './money';

describe('CURRENCIES', () => {
  it('is US dollars first, then the other 29 by name', () => {
    expect(CURRENCIES).toHaveLength(30);
    expect(CURRENCIES[0]).toEqual({ code: 'USD', name: 'US dollar' });

    const names = CURRENCIES.slice(1).map((currency) => currency.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
  });

  it('has no code twice and every code is three capital letters', () => {
    const codes = CURRENCIES.map((currency) => currency.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{3}$/);
  });

  it('has the same codes as the API and the jobs service', () => {
    expect(CURRENCIES.map((currency) => currency.code).sort()).toEqual([
      'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
      'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
    ]);
  });

  it('can format every currency', () => {
    for (const { code } of CURRENCIES) {
      expect(formatMoneyIn(1234.5, code)).toMatch(/1,23[45]/);
    }
  });
});

describe('names and labels', () => {
  it('names a currency and labels it with its code', () => {
    expect(currencyName('EUR')).toBe('Euro');
    expect(currencyLabel('EUR')).toBe('Euro (EUR)');
    expect(currencyLabel('JPY')).toBe('Japanese yen (JPY)');
  });

  it('falls back to the code for a currency it does not know', () => {
    expect(currencyName('XAU')).toBe('XAU');
    expect(currencyLabel('XAU')).toBe('XAU');
  });

  it('knows its own currencies', () => {
    expect(isSupportedCurrency('EUR')).toBe(true);
    expect(isSupportedCurrency('eur')).toBe(false);
    expect(isSupportedCurrency('XAU')).toBe(false);
    expect(isSupportedCurrency(undefined)).toBe(false);
  });
});
