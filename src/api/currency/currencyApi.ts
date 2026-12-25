import { mtgcbApi } from '@/api/mtgcbApi';
import { ApiResponse } from '@/api/types/apiTypes';

export interface ExchangeRatesData {
  base: 'USD';
  // How many of each currency one US dollar buys.
  rates: Record<string, number>;
  rateDate: string | null;
  staleCurrencies: string[];
}

export const currencyApi = mtgcbApi.injectEndpoints({
  endpoints: (builder) => ({
    getExchangeRates: builder.query<ApiResponse<ExchangeRatesData>, void>({
      query: () => ({
        url: '/currencies/rates',
        method: 'GET',
      }),
      keepUnusedDataFor: 3600,
    }),
  }),
});

export const { useGetExchangeRatesQuery } = currencyApi;
