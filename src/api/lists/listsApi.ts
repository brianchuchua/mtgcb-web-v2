import type {
  AddListCardRequest,
  AddListCardsByNameResult,
  CopyListCardsResult,
  CreateListRequest,
  List,
  ListDetail,
  ListEntryChange,
  ListPriceType,
  ListSortBy,
  ListSortDirection,
  ListsPage,
  ListsPageRequest,
  MassAddListCardsRequest,
  MassAddListCardsResult,
  NamedListCard,
  ChangeListCardPrintingResult,
  ListCardPrinting,
  CheckListCardsResult,
  RemoveListCardsResult,
  SetListCardRequest,
  UpdateListRequest,
} from './types';
import { mtgcbApi } from '@/api/mtgcbApi';
import { ApiResponse } from '@/api/types/apiTypes';

const ALL_LISTS = { type: 'Lists' as const, id: 'ALL' };
const listTag = (id: number) => ({ type: 'Lists' as const, id });

// Card search results carry each card's lists, so anything that changes which cards are on which
// list also refreshes the cards on screen.
const cardChangeTags = (listIds: number[]) => [ALL_LISTS, ...listIds.map(listTag), 'Cards' as const];

export const listsApi = mtgcbApi.injectEndpoints({
  endpoints: (builder) => ({
    // Every list by name, for the dropdowns that name lists. No totals: with `summary=false`
    // the API reads no cards, which is what made this slow for someone with many big lists.
    getLists: builder.query<ApiResponse<List[]>, void>({
      query: () => ({ url: '/lists', params: { summary: false } }),
      providesTags: [ALL_LISTS],
    }),

    // One page of the lists page, with each list's totals.
    getListsPage: builder.query<ApiResponse<ListsPage>, ListsPageRequest>({
      query: (params) => ({ url: '/lists/page', params }),
      providesTags: [ALL_LISTS],
    }),

    getList: builder.query<
      ApiResponse<ListDetail>,
      {
        listId: number;
        priceType?: ListPriceType;
        revealBought?: boolean;
        sortBy?: ListSortBy;
        sortDirection?: ListSortDirection;
      }
    >({
      query: ({ listId, priceType, revealBought, sortBy, sortDirection }) => ({
        url: `/lists/${listId}`,
        params: {
          ...(priceType && { priceType }),
          ...(revealBought && { revealBought: true }),
          ...(sortBy && { sortBy }),
          ...(sortDirection && { sortDirection }),
        },
      }),
      providesTags: (_result, _error, { listId }) => [listTag(listId)],
    }),

    // `marker` is this browser's gift marker id (see giftMarker.ts). It is not a secret: it only
    // asks the API to point out which marks on a gift list are this browser's own.
    getSharedList: builder.query<
      ApiResponse<ListDetail>,
      { token: string; priceType?: ListPriceType; marker?: string; sortBy?: ListSortBy; sortDirection?: ListSortDirection }
    >({
      query: ({ token, priceType, marker, sortBy, sortDirection }) => ({
        url: `/lists/shared/${encodeURIComponent(token)}`,
        params: {
          ...(priceType ? { priceType } : {}),
          ...(marker ? { marker } : {}),
          ...(sortBy ? { sortBy } : {}),
          ...(sortDirection ? { sortDirection } : {}),
        },
      }),
      providesTags: (result) => (result?.data ? [listTag(result.data.id)] : []),
    }),

    createList: builder.mutation<ApiResponse<List>, CreateListRequest>({
      query: (body) => ({ url: '/lists', method: 'POST', body }),
      invalidatesTags: (result) => (result?.success ? [ALL_LISTS] : []),
    }),

    updateList: builder.mutation<ApiResponse<List>, { listId: number; body: UpdateListRequest }>({
      query: ({ listId, body }) => ({ url: `/lists/${listId}`, method: 'PUT', body }),
      // A rename shows up in the list pills on cards.
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    deleteList: builder.mutation<ApiResponse<{ message: string }>, number>({
      query: (listId) => ({ url: `/lists/${listId}`, method: 'DELETE' }),
      invalidatesTags: (result, _error, listId) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    resetListShareToken: builder.mutation<ApiResponse<List>, number>({
      // The base query always sends a JSON content type, and the API refuses that with no body.
      query: (listId) => ({ url: `/lists/${listId}/share-token`, method: 'POST', body: {} }),
      invalidatesTags: (result, _error, listId) => (result?.success ? [ALL_LISTS, listTag(listId)] : []),
    }),

    addCardToList: builder.mutation<ApiResponse<ListEntryChange>, { listId: number; body: AddListCardRequest }>({
      query: ({ listId, body }) => ({ url: `/lists/${listId}/cards`, method: 'POST', body }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    // Moves a card in the owner's own order ("My order"): to just before another card, or to the
    // end with null. Only the order changes, so the cards on other pages need no refresh.
    moveCardOnList: builder.mutation<
      ApiResponse<{ message: string }>,
      { listId: number; cardId: number; beforeCardId: number | null }
    >({
      query: ({ listId, cardId, beforeCardId }) => ({
        url: `/lists/${listId}/cards/${cardId}/position`,
        method: 'PUT',
        body: { beforeCardId },
      }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? [listTag(listId)] : []),
    }),

    // The owner clears what visitors marked as bought on one card of a gift list.
    clearCardBought: builder.mutation<ApiResponse<ListEntryChange>, { listId: number; cardId: number }>({
      query: ({ listId, cardId }) => ({ url: `/lists/${listId}/cards/${cardId}/bought`, method: 'DELETE' }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    setCardOnList: builder.mutation<
      ApiResponse<ListEntryChange>,
      { listId: number; cardId: number; body: SetListCardRequest }
    >({
      query: ({ listId, cardId, body }) => ({ url: `/lists/${listId}/cards/${cardId}`, method: 'PUT', body }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    removeCardFromList: builder.mutation<ApiResponse<{ message: string }>, { listId: number; cardId: number }>({
      query: ({ listId, cardId }) => ({ url: `/lists/${listId}/cards/${cardId}`, method: 'DELETE' }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    massAddCardsToList: builder.mutation<
      ApiResponse<MassAddListCardsResult>,
      { listId: number; body: MassAddListCardsRequest }
    >({
      query: ({ listId, body }) => ({ url: `/lists/${listId}/cards/mass`, method: 'POST', body }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    addCardsToListByName: builder.mutation<
      ApiResponse<AddListCardsByNameResult>,
      { listId: number; cards: NamedListCard[] }
    >({
      query: ({ listId, cards }) => ({ url: `/lists/${listId}/cards/by-name`, method: 'POST', body: { cards } }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    // Checks several cards off at once, or unchecks them. Only on a list checked off by hand.
    checkCardsOnList: builder.mutation<
      ApiResponse<CheckListCardsResult>,
      { listId: number; cardIds: number[]; done: boolean }
    >({
      query: ({ listId, cardIds, done }) => ({ url: `/lists/${listId}/cards/done`, method: 'POST', body: { cardIds, done } }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    removeCardsFromList: builder.mutation<ApiResponse<RemoveListCardsResult>, { listId: number; cardIds: number[] }>({
      query: ({ listId, cardIds }) => ({ url: `/lists/${listId}/cards/remove`, method: 'POST', body: { cardIds } }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    copyCardsToList: builder.mutation<
      ApiResponse<CopyListCardsResult>,
      { listId: number; cardIds: number[]; targetListId: number; move?: boolean }
    >({
      query: ({ listId, cardIds, targetListId, move }) => ({
        url: `/lists/${listId}/cards/copy`,
        method: 'POST',
        body: { cardIds, targetListId, ...(move && { move: true }) },
      }),
      invalidatesTags: (result, _error, { listId, targetListId }) =>
        result?.success ? cardChangeTags([listId, targetListId]) : [],
    }),

    // The printings a card on the list can be pinned to, newest first.
    getListCardPrintings: builder.query<
      ApiResponse<ListCardPrinting[]>,
      { listId: number; cardId: number; priceType?: ListPriceType }
    >({
      query: ({ listId, cardId, priceType }) => ({
        url: `/lists/${listId}/cards/${cardId}/printings`,
        params: { ...(priceType && { priceType }) },
      }),
      providesTags: (_result, _error, { listId }) => [listTag(listId)],
    }),

    // The printings of a card that is not on the list yet, to pick one from.
    getListPrintingsOfCard: builder.query<
      ApiResponse<ListCardPrinting[]>,
      { listId: number; cardId: number; priceType?: ListPriceType }
    >({
      query: ({ listId, cardId, priceType }) => ({
        url: `/lists/${listId}/printings/${cardId}`,
        params: { ...(priceType && { priceType }) },
      }),
      providesTags: (_result, _error, { listId }) => [listTag(listId)],
    }),

    // Pins a card to one exact printing. The card's id on the list becomes that printing's.
    changeListCardPrinting: builder.mutation<
      ApiResponse<ChangeListCardPrintingResult>,
      { listId: number; cardId: number; printingCardId: number }
    >({
      query: ({ listId, cardId, printingCardId }) => ({
        url: `/lists/${listId}/cards/${cardId}/printing`,
        method: 'PUT',
        body: { printingCardId },
      }),
      invalidatesTags: (result, _error, { listId }) => (result?.success ? cardChangeTags([listId]) : []),
    }),

    copyCardToList: builder.mutation<
      ApiResponse<ListEntryChange>,
      { listId: number; cardId: number; targetListId: number }
    >({
      query: ({ listId, cardId, targetListId }) => ({
        url: `/lists/${listId}/cards/${cardId}/copy`,
        method: 'POST',
        body: { targetListId },
      }),
      invalidatesTags: (result, _error, { targetListId }) => (result?.success ? cardChangeTags([targetListId]) : []),
    }),
  }),
});

export const {
  useGetListsQuery,
  useGetListsPageQuery,
  useGetListQuery,
  useGetSharedListQuery,
  useCreateListMutation,
  useUpdateListMutation,
  useDeleteListMutation,
  useResetListShareTokenMutation,
  useAddCardToListMutation,
  useClearCardBoughtMutation,
  useMoveCardOnListMutation,
  useSetCardOnListMutation,
  useRemoveCardFromListMutation,
  useMassAddCardsToListMutation,
  useAddCardsToListByNameMutation,
  useCheckCardsOnListMutation,
  useRemoveCardsFromListMutation,
  useCopyCardsToListMutation,
  useCopyCardToListMutation,
  useGetListCardPrintingsQuery,
  useGetListPrintingsOfCardQuery,
  useChangeListCardPrintingMutation,
} = listsApi;
