import {
  CollectionMassUpdateRequest,
  CollectionMassUpdateResponse,
  CollectionMassEntryRequest,
  CollectionMassEntryResponse,
  CollectionUpdateRequest,
  CollectionUpdateResponse,
  CollectionHistoryResponse,
  DeprecatedHoldingsResponse,
  DeprecatedCardCountResponse,
  DeprecatedHoldingSetsResponse,
  MigrationRequestItem,
  RunMigrationsResponse,
} from './types';
import {
  AssociateCardLocationRequest,
  UpdateCardLocationRequest,
  RemoveCardLocationRequest,
  CardLocationAssociation,
  CardLocationsResponse,
  LocationCardsResponse,
  MassUpdateLocationRequest,
  MassUpdateLocationResponse,
} from './collectionLocationsTypes';
import { applyQuantityPatch } from './applyQuantityPatch';
import { mtgcbApi } from '@/api/mtgcbApi';
import { ApiResponse } from '@/api/types/apiTypes';
import type { RootState } from '@/redux/store';

const collectionsApi = mtgcbApi.injectEndpoints({
  endpoints: (builder) => ({
    // Removed unused endpoints - these were deprecated and moved to browse API
    // getCollectionSummary and getCollectionCards are no longer needed
    updateCollection: builder.mutation<CollectionUpdateResponse, CollectionUpdateRequest>({
      query: (body) => ({
        url: '/collection/update',
        method: 'POST',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        const state = getState() as RootState;
        const userId = state.auth.user?.userId;

        if (!userId || arg.mode !== 'set') {
          // For non-set operations or when no user, just wait for the response
          try {
            const { data } = await queryFulfilled;
            if (data?.success) {
              if (userId) {
                dispatch(
                  mtgcbApi.util.invalidateTags([
                    'Collection',
                    { type: 'Cards', id: `user-${userId}` },
                    { type: 'Sets', id: `user-${userId}` },
                    { type: 'Goals', id: `user-${userId}` },
                    'Goals',
                    'Statistics',
                    'Lists',
                  ]),
                );
              } else {
                dispatch(mtgcbApi.util.invalidateTags(['Collection', 'Statistics']));
              }
            }
          } catch {
            // Error is already handled by RTK Query
          }
          return;
        }

        // Optimistically update the cache for 'set' mode
        const patchResults: any[] = [];

        // Update getCards cache entries
        const cardsCache = mtgcbApi.util.selectInvalidatedBy(state, [{ type: 'Cards', id: `user-${userId}` }]);

        // Keeps cached card lists in step with what the user just saved, so a card
        // that remounts before the refetch lands (scrolled out and back in, for
        // example) shows the new value instead of the old one.
        // TODO: Type issue mess (getCards is injected by browseApi, not this slice).
        for (const cacheEntry of cardsCache as any[]) {
          const { endpointName, originalArgs } = cacheEntry;
          if (endpointName === 'getCards' && originalArgs) {
            const patchResult = (dispatch as any)(
              (mtgcbApi.util as any).updateQueryData('getCards', originalArgs, (draft: any) => {
                if (draft?.data?.cards) {
                  applyQuantityPatch(draft.data.cards, arg.cards);
                }
              }),
            );
            patchResults.push(patchResult);
          }
        }

        // Removed getCollectionCards cache update - no longer needed

        try {
          const { data } = await queryFulfilled;

          if (data?.success) {
            // Invalidate cache to ensure fresh data is fetched
            dispatch(
              mtgcbApi.util.invalidateTags([
                'Collection',
                { type: 'Cards', id: `user-${userId}` },
                { type: 'Sets', id: `user-${userId}` },
                { type: 'Goals', id: `user-${userId}` },
                'Goals',
                'Statistics',
                // A list that reads the collection, or a trade list, counts what was just saved.
                'Lists',
              ]),
            );
          }
        } catch (error) {
          // On error, revert all optimistic updates
          patchResults.forEach((patchResult) => patchResult.undo());
        }
      },
    }),
    massUpdateCollection: builder.mutation<CollectionMassUpdateResponse, CollectionMassUpdateRequest>({
      query: (body) => ({
        url: '/collection/mass-update',
        method: 'POST',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  { type: 'Cards', id: `user-${userId}` },
                  { type: 'Sets', id: `user-${userId}` },
                  { type: 'Goals', id: `user-${userId}` },
                  'Goals',
                  'Statistics',
                ]),
              );
            } else {
              dispatch(mtgcbApi.util.invalidateTags(['Collection', 'Statistics']));
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
    massEntryCollection: builder.mutation<CollectionMassEntryResponse, CollectionMassEntryRequest>({
      query: (body) => ({
        url: '/collection/mass-entry',
        method: 'POST',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  { type: 'Cards', id: `user-${userId}` },
                  { type: 'Sets', id: `user-${userId}` },
                  { type: 'Goals', id: `user-${userId}` },
                  'Goals',
                  'Statistics',
                ]),
              );
            } else {
              dispatch(mtgcbApi.util.invalidateTags(['Collection', 'Statistics']));
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
    
    // Collection-Location endpoints
    associateCardLocation: builder.mutation<ApiResponse<CardLocationAssociation>, AssociateCardLocationRequest>({
      query: (body) => ({
        url: '/collection/locations',
        method: 'POST',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                  { type: 'Cards', id: `user-${userId}` },
                ]),
              );
            } else {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                ]),
              );
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
    
    updateCardLocation: builder.mutation<ApiResponse<CardLocationAssociation>, UpdateCardLocationRequest>({
      query: (body) => ({
        url: '/collection/locations',
        method: 'PATCH',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                  { type: 'Cards', id: `user-${userId}` },
                ]),
              );
            } else {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                ]),
              );
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
    
    removeCardLocation: builder.mutation<ApiResponse<{ success: true }>, RemoveCardLocationRequest>({
      query: (body) => ({
        url: '/collection/locations',
        method: 'DELETE',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                  { type: 'Cards', id: `user-${userId}` },
                ]),
              );
            } else {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  'Location',
                  { type: 'Cards', id: arg.cardId },
                ]),
              );
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
    
    getCardLocations: builder.query<ApiResponse<CardLocationsResponse>, number>({
      query: (cardId) => `/collection/cards/${cardId}/locations`,
      providesTags: (_result, _error, cardId) => [{ type: 'Cards', id: cardId }],
    }),
    
    getLocationCards: builder.query<ApiResponse<LocationCardsResponse>, { locationId: number; sortBy?: string; sortOrder?: string }>({
      query: ({ locationId, sortBy, sortOrder }) => ({
        url: `/locations/${locationId}/cards`,
        params: {
          ...(sortBy && { sortBy }),
          ...(sortOrder && { sortOrder }),
        },
      }),
      providesTags: (_result, _error, { locationId }) => [{ type: 'Location', id: locationId }],
    }),

    massUpdateLocations: builder.mutation<ApiResponse<MassUpdateLocationResponse>, MassUpdateLocationRequest>({
      query: (body) => ({
        url: '/collection/locations/mass-update',
        method: 'POST',
        body,
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Location',
                  { type: 'Cards', id: `user-${userId}` },
                ]),
              );
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),

    nukeCollection: builder.mutation<ApiResponse<{ userId: number; deletedCount: number; message: string }>, void>({
      query: () => ({
        url: '/collection/nuke',
        method: 'DELETE',
      }),
      async onQueryStarted(arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  { type: 'Cards', id: `user-${userId}` },
                  { type: 'Sets', id: `user-${userId}` },
                  { type: 'Goals', id: `user-${userId}` },
                  'Goals',
                  'Location',
                  'Statistics',
                ]),
              );
            } else {
              dispatch(mtgcbApi.util.invalidateTags(['Collection', 'Location']));
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),

    getCollectionHistory: builder.query<CollectionHistoryResponse, { limit?: number }>({
      query: ({ limit = 100 }) => ({
        url: '/collection/history',
        params: { limit },
      }),
      providesTags: ['Collection', 'Location'],
    }),

    getDeprecatedHoldings: builder.query<
      DeprecatedHoldingsResponse,
      { setId?: number; cardId?: number } | void
    >({
      query: (args) => ({
        url: '/collection/migrations/deprecated-cards',
        params: {
          ...(args?.setId != null ? { setId: args.setId } : {}),
          ...(args?.cardId != null ? { cardId: args.cardId } : {}),
        },
      }),
      providesTags: ['Collection'],
    }),

    getDeprecatedCardCount: builder.query<DeprecatedCardCountResponse, { setId: number }>({
      query: ({ setId }) => ({
        url: '/collection/migrations/deprecated-cards/count',
        params: { setId },
      }),
      providesTags: ['Collection'],
    }),

    getDeprecatedHoldingSets: builder.query<DeprecatedHoldingSetsResponse, void>({
      query: () => ({
        url: '/collection/migrations/deprecated-cards/sets',
      }),
      providesTags: ['Collection'],
    }),

    runDeprecatedMigrations: builder.mutation<
      RunMigrationsResponse,
      { migrations: MigrationRequestItem[] }
    >({
      query: (body) => ({
        url: '/collection/migrations/run',
        method: 'POST',
        body,
      }),
      async onQueryStarted(_arg, { getState, dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.success) {
            const state = getState() as RootState;
            const userId = state.auth.user?.userId;
            if (userId) {
              dispatch(
                mtgcbApi.util.invalidateTags([
                  'Collection',
                  { type: 'Cards', id: `user-${userId}` },
                  { type: 'Sets', id: `user-${userId}` },
                  { type: 'Goals', id: `user-${userId}` },
                  'Goals',
                  'Location',
                  'Statistics',
                ]),
              );
            } else {
              dispatch(mtgcbApi.util.invalidateTags(['Collection', 'Location']));
            }
          }
        } catch {
          // Error is already handled by RTK Query
        }
      },
    }),
  }),
});

export const {
  useUpdateCollectionMutation,
  useMassUpdateCollectionMutation,
  useMassEntryCollectionMutation,
  useAssociateCardLocationMutation,
  useUpdateCardLocationMutation,
  useRemoveCardLocationMutation,
  useGetCardLocationsQuery,
  useLazyGetCardLocationsQuery,
  useGetLocationCardsQuery,
  useMassUpdateLocationsMutation,
  useNukeCollectionMutation,
  useGetCollectionHistoryQuery,
  useGetDeprecatedHoldingsQuery,
  useGetDeprecatedCardCountQuery,
  useGetDeprecatedHoldingSetsQuery,
  useRunDeprecatedMigrationsMutation,
} = collectionsApi;
export const { endpoints: collectionsEndpoints } = collectionsApi;
