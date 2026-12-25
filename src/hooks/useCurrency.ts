'use client';

import { useCallback } from 'react';
import { useSelector } from 'react-redux';
import { useUpdateUserMutation } from '@/api/user/userApi';
import { useCurrencyState } from '@/hooks/useMoney';
import type { RootState } from '@/redux/store';
import { isSupportedCurrency } from '@/utils/currencies';
import { writeDeviceCurrency } from '@/utils/currencyStorage';
import { activeConversion, getCurrencyState, isCurrencyFallback, setCurrencyState } from '@/utils/money';

export interface CurrencyView {
  // The currency picked, on the account when logged in and in this browser when not.
  currency: string;
  // The currency prices are drawn in right now: the one picked, or US dollars without a rate.
  shownCurrency: string;
  // How many of the shown currency one US dollar buys. 1 for US dollars.
  rate: number;
  rateDate: string | null;
  // The picked currency has no usable rate, so prices are in US dollars.
  isFallback: boolean;
  setCurrency: (currency: string) => Promise<void>;
  isSaving: boolean;
}

export const useCurrency = (): CurrencyView => {
  const state = useCurrencyState();
  const isAuthenticated = useSelector((root: RootState) => root.auth.isAuthenticated);
  const [updateUser, { isLoading: isSaving }] = useUpdateUserMutation();

  // Draws at once and saves after. A logged-out choice stays in this browser. A logged-in one
  // goes to the account, and is put back if the save fails.
  const setCurrency = useCallback(
    async (currency: string) => {
      if (!isSupportedCurrency(currency)) return;
      const previous = getCurrencyState().currency;
      setCurrencyState({ currency });
      writeDeviceCurrency(currency);
      if (!isAuthenticated) return;

      try {
        await updateUser({ currency }).unwrap();
      } catch (error) {
        setCurrencyState({ currency: previous });
        writeDeviceCurrency(previous);
        throw error;
      }
    },
    [isAuthenticated, updateUser],
  );

  const shown = activeConversion(state);

  return {
    currency: state.currency,
    shownCurrency: shown.currency,
    rate: shown.rate,
    rateDate: state.rateDate,
    isFallback: isCurrencyFallback(state),
    setCurrency,
    isSaving,
  };
};
