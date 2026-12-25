'use client';

import { useEffect } from 'react';
import { useGetExchangeRatesQuery } from '@/api/currency/currencyApi';
import { useAuth } from '@/hooks/useAuth';
import { isSupportedCurrency } from '@/utils/currencies';
import { writeCachedRates, writeDeviceCurrency } from '@/utils/currencyStorage';
import { setCurrencyState } from '@/utils/money';

// Keeps the shared currency state in step with the API and the account. Draws nothing. It does
// not guess a currency from the browser or ask about one: people find the picker themselves
// (Brian, 2026-12-24).
export default function CurrencySync() {
  const { user, isAuthenticated } = useAuth();
  const { data, isError } = useGetExchangeRatesQuery();

  useEffect(() => {
    if (data?.success && data.data) {
      const { rates, rateDate } = data.data;
      setCurrencyState({ rates, rateDate, ratesLoaded: true });
      writeCachedRates({ rates, rateDate });
    } else if (isError || (data && !data.success)) {
      // Keep whatever rates this browser had, but stop waiting for new ones.
      setCurrencyState({ ratesLoaded: true });
    }
  }, [data, isError]);

  // The account's currency wins over what this browser remembered.
  const accountCurrency = isAuthenticated ? user?.currency : undefined;
  useEffect(() => {
    if (!isSupportedCurrency(accountCurrency)) return;
    setCurrencyState({ currency: accountCurrency });
    writeDeviceCurrency(accountCurrency);
  }, [accountCurrency]);

  return null;
}
