import { isSupportedCurrency } from '@/utils/currencies';

// What this browser remembers about currency. The account is where a logged-in user's choice
// lives; this copy is the logged-out picker, and it lets a reload draw in the right currency
// before the account and the rates have loaded.
export const DEVICE_CURRENCY_KEY = 'mtgcb-currency';
export const CACHED_RATES_KEY = 'mtgcb-exchange-rates';

export interface CachedRates {
  rates: Record<string, number>;
  rateDate: string | null;
}

export const readDeviceCurrency = (): string | null => {
  const stored = read(DEVICE_CURRENCY_KEY);
  return isSupportedCurrency(stored) ? stored : null;
};

export const writeDeviceCurrency = (currency: string): void => write(DEVICE_CURRENCY_KEY, currency);

export const readCachedRates = (): CachedRates | null => {
  const stored = read(CACHED_RATES_KEY);
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as Partial<CachedRates> | null;
    if (!parsed || typeof parsed.rates !== 'object' || parsed.rates === null) return null;
    const rates = Object.fromEntries(
      Object.entries(parsed.rates).filter(
        ([code, rate]) => isSupportedCurrency(code) && typeof rate === 'number' && Number.isFinite(rate) && rate > 0,
      ),
    );
    return { rates, rateDate: typeof parsed.rateDate === 'string' ? parsed.rateDate : null };
  } catch {
    return null;
  }
};

export const writeCachedRates = (cached: CachedRates): void => write(CACHED_RATES_KEY, JSON.stringify(cached));

const read = (key: string): string | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
  } catch {
    // Storage can be full or switched off. The choice then lasts until the page is closed.
  }
};
