import { BASE_CURRENCY, formatMoneyIn } from '@/utils/money';

// Every sentence the currency setting shows, in one place.

export const CURRENCY_LABEL = 'Currency';

export const CURRENCY_HELP_ACCOUNT =
  'Prices are converted with an exchange rate updated daily. Currency exchanges are estimates provided by third-parties and card prices may vary depending on your region.';

export const CURRENCY_SAVE_ERROR = 'Could not save your currency. Please try again later.';

// "1 USD = €0.93", or "1 USD = ¥162" for a currency with no decimals.
export const rateText = (currency: string, rate: number, locale?: string): string =>
  `1 ${BASE_CURRENCY} = ${formatMoneyIn(rate, currency, {}, locale)}`;

export const rateDateText = (rateDate: string | null): string | null => {
  if (!rateDate) return null;
  const date = new Date(`${rateDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
};

export const convertedNote = (currency: string, rate: number, rateDate: string | null, locale?: string): string => {
  const day = rateDateText(rateDate);
  return day
    ? `${rateText(currency, rate, locale)}, exchange rate last updated ${day}.`
    : `${rateText(currency, rate, locale)}, exchange rate last updated at an unspecified date.`;
};

export const fallbackNote = (currency: string): string =>
  `There are no recent exchange rates for ${currency} right now, so prices are shown in US dollars.`;

// Under price filters and a goal's price rules, which keep the currency they were typed in.
export const priceAmountsNote = (currency: string): string => `Price amounts are in ${currency}.`;

export const STORE_PRICE_NOTE = 'Some vendors only charge US dollars. Currency conversions are estimates provided by third-parties and prices may differ in your region.';
