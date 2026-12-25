import { readCachedRates, readDeviceCurrency } from '@/utils/currencyStorage';

export const BASE_CURRENCY = 'USD';

// How amounts are written before the browser's language is known: on the server, and in the
// browser's first draw, which has to match the server's.
export const DEFAULT_LOCALE = 'en-US';

export interface CurrencyState {
  // The currency the viewer picked. Prices are drawn in it only while it has a usable rate.
  currency: string;
  // How many of each currency one US dollar buys.
  rates: Record<string, number>;
  // The day the rates are for.
  rateDate: string | null;
  // False until the API has answered, so "no rate" is not said while the rates are on their way.
  ratesLoaded: boolean;
  // The browser's language, which decides how an amount is written: "€1,234.56" for en-US,
  // "1.234,56 €" for de-DE. It never changes which currency is shown.
  locale: string;
}

export interface MoneyOptions {
  whole?: boolean;
}

export type MoneyFormatter = (usd: number, options?: MoneyOptions) => string;

const USD_STATE: CurrencyState = {
  currency: BASE_CURRENCY,
  rates: {},
  rateDate: null,
  ratesLoaded: false,
  locale: DEFAULT_LOCALE,
};

// The browser's first language, if Intl can format with it.
export const browserLocale = (): string => {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE;
  const language = navigator.languages?.[0] ?? navigator.language;
  try {
    return language && Intl.NumberFormat.supportedLocalesOf([language]).length > 0 ? language : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
};

// Starts from what this browser last knew, so a reload draws in the right currency at once.
const deviceState = (): CurrencyState => {
  const cached = readCachedRates();
  return {
    currency: readDeviceCurrency() ?? BASE_CURRENCY,
    rates: cached?.rates ?? {},
    rateDate: cached?.rateDate ?? null,
    ratesLoaded: false,
    locale: browserLocale(),
  };
};

let state: CurrencyState = deviceState();
const listeners = new Set<() => void>();

export const getCurrencyState = (): CurrencyState => state;

export const getServerCurrencyState = (): CurrencyState => USD_STATE;

export const setCurrencyState = (next: Partial<CurrencyState>): void => {
  const merged = { ...state, ...next };
  if (
    merged.currency === state.currency &&
    merged.rates === state.rates &&
    merged.rateDate === state.rateDate &&
    merged.ratesLoaded === state.ratesLoaded &&
    merged.locale === state.locale
  ) {
    return;
  }
  state = merged;
  listeners.forEach((listener) => listener());
};

export const subscribeCurrency = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// The currency prices are shown in right now and its rate. A currency with no usable rate falls
// back to USD, so a rate problem can never blank or distort a price.
export const activeConversion = (current: CurrencyState = state): { currency: string; rate: number } => {
  const rate = current.rates[current.currency];
  if (current.currency === BASE_CURRENCY || !isUsableRate(rate)) return { currency: BASE_CURRENCY, rate: 1 };
  return { currency: current.currency, rate };
};

// The picked currency has no usable rate, so prices are in US dollars. Not said while the rates
// are still on their way.
export const isCurrencyFallback = (current: CurrencyState = state): boolean =>
  current.ratesLoaded && current.currency !== BASE_CURRENCY && activeConversion(current).currency === BASE_CURRENCY;

export const isUsableRate = (rate: unknown): rate is number =>
  typeof rate === 'number' && Number.isFinite(rate) && rate > 0;

export const convertFromUsd = (usd: number, current: CurrencyState = state): number =>
  usd * activeConversion(current).rate;

export const convertToUsd = (amount: number, current: CurrencyState = state): number =>
  amount / activeConversion(current).rate;

// The locale is passed in, not read from the shared state: a component gets it from
// useCurrencyState(), which is en-US for the first draw so it matches the server.
export const formatMoneyIn = (
  amount: number,
  currency: string,
  options: MoneyOptions = {},
  locale: string = DEFAULT_LOCALE,
): string =>
  // US dollars are always written the US way, "$1,234.56". Most visitors stay on dollars, and
  // other languages would turn every price into "US$1,234.56" or "1.234,56 $".
  numberFormat(currency, options.whole === true, currency === BASE_CURRENCY ? DEFAULT_LOCALE : locale).format(amount);

// A USD amount as it is stored, written the US way. For anything drawn without a viewer, like
// link previews.
export const formatUsd: MoneyFormatter = (usd, options) => formatMoneyIn(usd, BASE_CURRENCY, options);

export const formatMoneyWith = (current: CurrencyState, usd: number, options?: MoneyOptions): string => {
  const { currency, rate } = activeConversion(current);
  return formatMoneyIn(usd * rate, currency, options, current.locale);
};

// A USD amount in the viewer's currency. Components call useMoney() instead, so they draw again
// when the currency changes. This one is for code that runs on a click, like building a printout.
export const formatMoney: MoneyFormatter = (usd, options) => formatMoneyWith(state, usd, options);

// An amount someone typed, with its currency's sign and the digits as they typed them: "€5",
// "CA$2.50", "CHF 10". For a filter or a goal rule, which is not a converted price.
export const typedAmount = (amount: string, currency: string): string => {
  const sign =
    numberFormat(currency, false, DEFAULT_LOCALE)
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency;
  return /[A-Za-z]$/.test(sign) && sign.length > 2 ? `${sign} ${amount}` : `${sign}${amount}`;
};

const formats = new Map<string, Intl.NumberFormat>();

const numberFormat = (currency: string, whole: boolean, locale: string): Intl.NumberFormat => {
  const key = `${locale}:${currency}:${whole ? 'whole' : 'full'}`;
  const cached = formats.get(key);
  if (cached) return cached;
  const created = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
  });
  formats.set(key, created);
  return created;
};
