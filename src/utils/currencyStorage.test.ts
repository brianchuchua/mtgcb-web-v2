import {
  CACHED_RATES_KEY,
  DEVICE_CURRENCY_KEY,
  readCachedRates,
  readDeviceCurrency,
  writeCachedRates,
  writeDeviceCurrency,
} from './currencyStorage';

describe('currencyStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe('the currency this browser remembers', () => {
    it('is nothing until one is picked', () => {
      expect(readDeviceCurrency()).toBeNull();
    });

    it('is read back after it is written', () => {
      writeDeviceCurrency('EUR');
      expect(readDeviceCurrency()).toBe('EUR');
    });

    it('ignores a stored value that is not one of our currencies', () => {
      window.localStorage.setItem(DEVICE_CURRENCY_KEY, 'XAU');
      expect(readDeviceCurrency()).toBeNull();
    });
  });

  describe('the rates this browser last saw', () => {
    it('are read back after they are written', () => {
      writeCachedRates({ rates: { EUR: 0.93, JPY: 161.7 }, rateDate: '2026-12-21' });
      expect(readCachedRates()).toEqual({ rates: { EUR: 0.93, JPY: 161.7 }, rateDate: '2026-12-21' });
    });

    it('are nothing when none are stored or the stored text is broken', () => {
      expect(readCachedRates()).toBeNull();
      window.localStorage.setItem(CACHED_RATES_KEY, '{not json');
      expect(readCachedRates()).toBeNull();
      window.localStorage.setItem(CACHED_RATES_KEY, '"a string"');
      expect(readCachedRates()).toBeNull();
    });

    it('drop a rate that is not a positive number or not one of our currencies', () => {
      window.localStorage.setItem(
        CACHED_RATES_KEY,
        JSON.stringify({ rates: { EUR: 0.93, CAD: 0, GBP: 'x', XAU: 0.0004, JPY: -1 }, rateDate: 5 }),
      );
      expect(readCachedRates()).toEqual({ rates: { EUR: 0.93 }, rateDate: null });
    });
  });

  it('does not throw when storage refuses a write', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => writeDeviceCurrency('EUR')).not.toThrow();
    setItem.mockRestore();
  });
});
