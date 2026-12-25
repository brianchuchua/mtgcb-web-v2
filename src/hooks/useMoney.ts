'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  BASE_CURRENCY,
  CurrencyState,
  MoneyFormatter,
  activeConversion,
  formatMoneyWith,
  getCurrencyState,
  getServerCurrencyState,
  subscribeCurrency,
} from '@/utils/money';

export const useCurrencyState = (): CurrencyState =>
  useSyncExternalStore(subscribeCurrency, getCurrencyState, getServerCurrencyState);

// The currency prices are drawn in right now: the one picked, or US dollars without a rate.
export const useShownCurrency = (): string => activeConversion(useCurrencyState()).currency;

// Formats a USD amount in the viewer's currency. The function changes when the currency or its
// rate does, so a component that calls it draws again.
export const useMoney = (): MoneyFormatter => {
  const current = useCurrencyState();
  return useCallback((usd, options) => formatMoneyWith(current, usd, options), [current]);
};
