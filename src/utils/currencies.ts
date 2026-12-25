export interface CurrencyInfo {
  code: string;
  name: string;
}

// US dollars first, then by name. The API (src/features/currency/currencies.ts in mtgcb-api-v3)
// and mtgcb-jobs (src/config/currencies.ts) keep the same codes. Add a currency in all three.
export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US dollar' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'BRL', name: 'Brazilian real' },
  { code: 'GBP', name: 'British pound' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'CNY', name: 'Chinese yuan' },
  { code: 'CZK', name: 'Czech koruna' },
  { code: 'DKK', name: 'Danish krone' },
  { code: 'EUR', name: 'Euro' },
  { code: 'HKD', name: 'Hong Kong dollar' },
  { code: 'HUF', name: 'Hungarian forint' },
  { code: 'ISK', name: 'Icelandic króna' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'ILS', name: 'Israeli shekel' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'MYR', name: 'Malaysian ringgit' },
  { code: 'MXN', name: 'Mexican peso' },
  { code: 'NZD', name: 'New Zealand dollar' },
  { code: 'NOK', name: 'Norwegian krone' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'PLN', name: 'Polish złoty' },
  { code: 'RON', name: 'Romanian leu' },
  { code: 'SGD', name: 'Singapore dollar' },
  { code: 'ZAR', name: 'South African rand' },
  { code: 'KRW', name: 'South Korean won' },
  { code: 'SEK', name: 'Swedish krona' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'THB', name: 'Thai baht' },
  { code: 'TRY', name: 'Turkish lira' },
];

const byCode = new Map(CURRENCIES.map((currency) => [currency.code, currency]));

export const isSupportedCurrency = (code: unknown): code is string =>
  typeof code === 'string' && byCode.has(code);

export const currencyName = (code: string): string => byCode.get(code)?.name ?? code;

// How a currency reads in a dropdown: "Euro (EUR)".
export const currencyLabel = (code: string): string => {
  const info = byCode.get(code);
  return info ? `${info.name} (${info.code})` : code;
};
