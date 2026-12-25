import {
  activeConversion,
  convertFromUsd,
  convertToUsd,
  formatMoney,
  formatMoneyIn,
  formatMoneyWith,
  formatUsd,
  getCurrencyState,
  setCurrencyState,
  subscribeCurrency,
} from './money';

const reset = () => setCurrencyState({ currency: 'USD', rates: {}, rateDate: null, ratesLoaded: false });

describe('money', () => {
  afterEach(reset);

  describe('formatUsd', () => {
    it('writes dollars with cents and thousands separators', () => {
      expect(formatUsd(10.99)).toBe('$10.99');
      expect(formatUsd(1234.5)).toBe('$1,234.50');
      expect(formatUsd(1234567.8)).toBe('$1,234,567.80');
      expect(formatUsd(0)).toBe('$0.00');
    });

    it('rounds to cents', () => {
      expect(formatUsd(0.005)).toBe('$0.01');
      expect(formatUsd(2.994)).toBe('$2.99');
    });

    it('puts the minus sign before the symbol', () => {
      expect(formatUsd(-3)).toBe('-$3.00');
    });

    it('drops cents when asked for a whole amount', () => {
      expect(formatUsd(1234.56, { whole: true })).toBe('$1,235');
    });

    it('ignores the chosen currency', () => {
      setCurrencyState({ currency: 'EUR', rates: { EUR: 0.5 } });
      expect(formatUsd(10)).toBe('$10.00');
    });
  });

  describe('formatMoneyIn', () => {
    it('tells the dollars apart', () => {
      expect(formatMoneyIn(1234.5, 'CAD')).toBe('CA$1,234.50');
      expect(formatMoneyIn(1234.5, 'AUD')).toBe('A$1,234.50');
      expect(formatMoneyIn(1234.5, 'NZD')).toBe('NZ$1,234.50');
    });

    it('uses each currency’s own symbol', () => {
      expect(formatMoneyIn(1234.5, 'EUR')).toBe('€1,234.50');
      expect(formatMoneyIn(1234.5, 'GBP')).toBe('£1,234.50');
    });

    it('gives yen no decimals', () => {
      expect(formatMoneyIn(1234.5, 'JPY')).toBe('¥1,235');
    });
  });

  describe('formatMoney', () => {
    it('is dollars until a currency is chosen', () => {
      expect(formatMoney(12.5)).toBe('$12.50');
    });

    it('converts with the chosen currency’s rate', () => {
      setCurrencyState({ currency: 'EUR', rates: { EUR: 0.5, CAD: 1.5 }, rateDate: '2026-12-21' });
      expect(formatMoney(10)).toBe('€5.00');
      setCurrencyState({ currency: 'CAD' });
      expect(formatMoney(10)).toBe('CA$15.00');
    });

    it('converts before rounding', () => {
      setCurrencyState({ currency: 'JPY', rates: { JPY: 161.62 } });
      expect(formatMoney(1234.5)).toBe('¥199,520');
    });

    it.each([undefined, 0, -1, NaN, Infinity])('falls back to dollars when the rate is %p', (rate) => {
      setCurrencyState({ currency: 'EUR', rates: rate === undefined ? {} : { EUR: rate } });
      expect(formatMoney(10)).toBe('$10.00');
      expect(activeConversion()).toEqual({ currency: 'USD', rate: 1 });
    });
  });

  describe('formatMoneyWith', () => {
    it('formats from the state it is given, not the shared one', () => {
      const euros = { currency: 'EUR', rates: { EUR: 0.5 }, rateDate: null, ratesLoaded: true, locale: 'en-US' };
      expect(formatMoneyWith(euros, 10)).toBe('€5.00');
      expect(formatMoney(10)).toBe('$10.00');
    });
  });

  describe('the browser\u2019s language', () => {
    const state = (locale: string, currency: string, rates: Record<string, number>) => ({
      currency,
      rates,
      rateDate: null,
      ratesLoaded: true,
      locale,
    });
    // Intl puts a no-break space between a number and its sign.
    const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

    it('writes an amount the way that language does', () => {
      expect(formatMoneyWith(state('en-US', 'EUR', { EUR: 1 }), 1234.56)).toBe('\u20ac1,234.56');
      expect(plain(formatMoneyWith(state('de-DE', 'EUR', { EUR: 1 }), 1234.56))).toBe('1.234,56 \u20ac');
      expect(plain(formatMoneyWith(state('id-ID', 'IDR', { IDR: 16569 }), 1000))).toBe('Rp 16.569.000');
      expect(plain(formatMoneyWith(state('en-US', 'IDR', { IDR: 16569 }), 1000))).toBe('IDR 16,569,000');
    });

    it('writes US dollars the US way in every language', () => {
      expect(formatMoneyWith(state('de-DE', 'USD', {}), 1234.56)).toBe('$1,234.56');
      expect(formatMoneyWith(state('en-GB', 'USD', {}), 1234.56)).toBe('$1,234.56');
      // A picked currency with no rate falls back to dollars, so that is the US way too.
      expect(formatMoneyWith(state('de-DE', 'EUR', {}), 1234.56)).toBe('$1,234.56');
    });

    it('is the US way when no language is given', () => {
      expect(formatMoneyIn(1234.56, 'EUR')).toBe('\u20ac1,234.56');
    });
  });

  describe('conversion', () => {
    it('goes both ways with the same rate', () => {
      setCurrencyState({ currency: 'EUR', rates: { EUR: 0.8 } });
      expect(convertFromUsd(10)).toBeCloseTo(8);
      expect(convertToUsd(8)).toBeCloseTo(10);
    });

    it('leaves dollars alone', () => {
      expect(convertFromUsd(10)).toBe(10);
      expect(convertToUsd(10)).toBe(10);
    });
  });

  describe('the shared state', () => {
    it('tells listeners when the currency changes, and only then', () => {
      const listener = jest.fn();
      const stop = subscribeCurrency(listener);

      setCurrencyState({ currency: 'EUR' });
      expect(listener).toHaveBeenCalledTimes(1);

      setCurrencyState({ currency: 'EUR' });
      expect(listener).toHaveBeenCalledTimes(1);

      stop();
      setCurrencyState({ currency: 'CAD' });
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('tells listeners when the rates finish loading', () => {
      const listener = jest.fn();
      const stop = subscribeCurrency(listener);

      setCurrencyState({ ratesLoaded: true });
      expect(listener).toHaveBeenCalledTimes(1);
      stop();
    });

    it('keeps what a partial update leaves out', () => {
      setCurrencyState({ currency: 'EUR', rates: { EUR: 0.5 }, rateDate: '2026-12-21' });
      setCurrencyState({ currency: 'CAD' });
      expect(getCurrencyState()).toEqual({
        currency: 'CAD',
        rates: { EUR: 0.5 },
        rateDate: '2026-12-21',
        ratesLoaded: false,
        locale: 'en-US',
      });
    });
  });
});
