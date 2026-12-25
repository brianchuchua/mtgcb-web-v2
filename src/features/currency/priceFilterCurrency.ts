import { isSupportedCurrency } from '@/utils/currencies';
import { BASE_CURRENCY } from '@/utils/money';

// A price filter, or a goal's price rule, is typed in a currency and keeps it: a link someone
// shares, or a goal made last year, still means the same amount. The currency rides beside the
// price amounts as `priceCurrency`, and none means US dollars. The API does the converting.
export const PRICE_CURRENCY_KEY = 'priceCurrency';

const PRICE_ATTRIBUTES = ['market', 'low', 'average', 'high', 'foil'];

export const isPriceAttribute = (attribute: string): boolean => PRICE_ATTRIBUTES.includes(attribute);

type Stats = Record<string, string[]>;

export const hasPriceStat = (stats: Stats | undefined): boolean =>
  !!stats && Object.entries(stats).some(([attribute, values]) => isPriceAttribute(attribute) && values.length > 0);

// The currency the price amounts in these filters were typed in.
export const statsPriceCurrency = (stats: Stats | undefined): string => {
  const currency = stats?.[PRICE_CURRENCY_KEY]?.[0];
  return currency && isSupportedCurrency(currency) ? currency : BASE_CURRENCY;
};

// The filters with their currency beside them, only when it changes what they mean.
export const withPriceCurrency = (stats: Stats, currency: string): Stats => {
  const { [PRICE_CURRENCY_KEY]: _old, ...rest } = stats;
  if (currency === BASE_CURRENCY || !hasPriceStat(rest)) return rest;
  return { ...rest, [PRICE_CURRENCY_KEY]: [currency] };
};

// The currency a set of price amounts keeps. Amounts already there keep theirs; the first one
// typed takes the currency the viewer sees prices in.
export const currencyForAmounts = (kept: string | null, hasAmounts: boolean, shown: string): string | null => {
  if (!hasAmounts) return null;
  return kept ?? shown;
};

// Whether to say which currency the amounts are in. Nobody needs telling while everything is
// in US dollars.
export const shouldNameCurrency = (amountCurrency: string | null, shown: string): boolean =>
  amountCurrency !== null && (amountCurrency !== BASE_CURRENCY || shown !== BASE_CURRENCY);

// A goal's conditions as the API sends them: { market: { AND: ['>=5'] }, priceCurrency: 'EUR' }.
export const hasPriceCondition = (conditions: Record<string, unknown> | undefined): boolean =>
  !!conditions && PRICE_ATTRIBUTES.some((attribute) => conditions[attribute] !== undefined && conditions[attribute] !== null);

export const conditionsPriceCurrency = (conditions: Record<string, unknown> | undefined): string => {
  const currency = conditions?.[PRICE_CURRENCY_KEY];
  return typeof currency === 'string' && isSupportedCurrency(currency) ? currency : BASE_CURRENCY;
};
