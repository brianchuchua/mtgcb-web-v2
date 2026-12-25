import { mtgcbApi } from '@/api/mtgcbApi';
import { ApiResponse } from '@/api/types/apiTypes';
import type { CollectionEffect } from '@/features/effects/effects';

export const effectsApi = mtgcbApi.injectEndpoints({
  endpoints: (builder) => ({
    // The effect on someone's collection, or null. The API only sends one for a patron, past or
    // present, and only to someone who may see the collection.
    getCollectionEffect: builder.query<ApiResponse<{ effect: CollectionEffect | null }>, number>({
      query: (userId) => `/collection/${userId}/effect`,
      providesTags: ['CollectionEffect'],
    }),
  }),
});

export const { useGetCollectionEffectQuery } = effectsApi;
