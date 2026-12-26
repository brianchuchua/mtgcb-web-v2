import { useRouter } from 'next/navigation';
import { useMemo, useCallback, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useGetCardsQuery, useGetGoalSummaryQuery } from '@/api/browse/browseApi';
import { CardModel } from '@/api/browse/types';
import { isUnassignedLocation } from '@/api/locations/types';
import { mapApiCardsToCardItems } from '@/features/browse/mappers';
import { selectSelectedGoalId, selectShowGoals, selectSelectedLocationId, selectSelectedListId, selectIncludeChildLocations } from '@/redux/slices/browse';
import { usePriceType } from '@/hooks/usePriceType';
import { generateCardSlug, generateCardUrl } from '@/utils/cards/generateCardSlug';
import { buildApiParamsFromSearchParams } from '@/utils/searchParamsConverter';
import { useCardDisplaySettings, useCollectionSettings } from '@/contexts/DisplaySettingsContext';
import { getCollectionCardUrl } from '@/utils/collectionUrls';
import { useIncludeLists, useLoggedInUserId } from '@/features/lists/useListsDisplay';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { setCompilationState } from '@/redux/slices/compilationSlice';

// Edits made in this tab refetch the summary through cache tags right away. This bounds
// everything else (another device, the nightly price update) while the user keeps paging.
export const GOAL_SUMMARY_MAX_AGE_MS = 60_000;

interface UseCardDataProps {
  searchParams: any;
  pagination: {
    currentPage: number;
    pageSize: number;
  };
  skip: boolean;
  userId?: number;
}

export function useCardData({ searchParams, pagination, skip, userId }: UseCardDataProps) {
  const router = useRouter();
  const priceType = usePriceType();
  const selectedGoalId = useSelector(selectSelectedGoalId);
  const showGoals = useSelector(selectShowGoals);
  const selectedLocationId = useSelector(selectSelectedLocationId);
  const includeChildLocations = useSelector(selectIncludeChildLocations);
  const cardDisplaySettings = useCardDisplaySettings();
  const collectionSettings = useCollectionSettings();
  const includeLists = useIncludeLists();
  const selectedListId = useSelector(selectSelectedListId);
  const isOwnCollection = useLoggedInUserId() === userId && userId !== undefined;

  const apiArgs = useMemo(() => {

    const params = buildApiParamsFromSearchParams(searchParams, 'cards');
    const selectFields: Array<keyof CardModel> = [
      'name',
      'setId',
      'setName',
      'tcgplayerId',
      'market',
      'low',
      'average',
      'high',
      'foil',
      // Card Kingdom URL fields needed so the buy menu can show regular/foil
      // options on grid + table views (e.g. /collections/[userId]?contentType=cards).
      // Prices aren't strictly required here but they're cheap to include and let
      // future grid features show CK prices without another round-trip.
      'cardKingdomUrl',
      'cardKingdomFoilUrl',
      'cardKingdomRetail',
      'cardKingdomFoil',
      // Journey's End equivalents — same reasoning as the Card Kingdom fields above.
      'journeysEndUrl',
      'journeysEndFoilUrl',
      'journeysEndRetail',
      'journeysEndFoil',
      'collectorNumber',
      'mtgcbCollectorNumber',
      'rarity',
      'rarityNumeric',
      'type',
      'artist',
      'manaCost',
      // For the printed checklist.
      'colors_array',
      'color_identities_array',
      'convertedManaCost',
      'powerNumeric',
      'toughnessNumeric',
      'loyaltyNumeric',
      'releaseDate',
      'canBeFoil',
      'canBeNonFoil',
      // Surfaces double-sided cards to the grid so CardItem can render the flip overlay.
      'backScryfallId',
    ];

    // Add quantity fields when userId is present
    if (userId) {
      selectFields.push('quantityReg', 'quantityFoil');
      // `deprecated` only surfaces in user-scoped paths (the API hides deprecated cards
      // from anonymous browse), so it rides along with the collection fields. Without it
      // in the select whitelist the response strips it and CardItem can't show the chip.
      selectFields.push('deprecated');
      if (cardDisplaySettings.locationsIsVisible || collectionSettings.tableLocationsIsVisible) {
        selectFields.push('locations');
      }
    }

    // Add goal progress fields when goal is selected
    if (selectedGoalId && userId) {
      selectFields.push(
        'goalTargetQuantityReg',
        'goalTargetQuantityFoil',
        'goalTargetQuantityAll',
        'goalRegMet',
        'goalFoilMet',
        'goalAllMet',
        'goalFullyMet',
        'goalRegNeeded',
        'goalFoilNeeded',
        'goalAllNeeded',
        // Cross-set goal tracking fields
        'goalMetByOtherSets',
        'goalContributingSetIds',
        'goalContributingVersions'
      );
    }

    const result = {
      ...params,
      ...(userId && {
        userId,
        priceType,
        includeLocations: cardDisplaySettings.locationsIsVisible || collectionSettings.tableLocationsIsVisible
      }),
      // Lists belong to whoever is logged in, not to the collection being viewed.
      ...(includeLists && { includeLists: true }),
      // Goal progress (goalSummary) comes from useGetGoalSummaryQuery below, not from each page.
      ...(selectedGoalId && userId && {
        goalId: selectedGoalId,
        ...(showGoals !== 'all' && { showGoals })
      }),
      // selectedLocationId can be -1 (unassigned sentinel) or a positive Location ID. Both are
      // truthy. includeChildLocations doesn't apply to the unassigned sentinel — omit it so the
      // backend doesn't get a meaningless param.
      ...(selectedLocationId && userId && {
        locationId: selectedLocationId,
        ...(isUnassignedLocation(selectedLocationId) ? {} : { includeChildLocations }),
      }),
      // The list filter is one of your own lists, on your own collection only. The API matches
      // nothing for a list that is not the caller's.
      ...(selectedListId && isOwnCollection && { listId: selectedListId }),
      limit: pagination.pageSize,
      offset: (pagination.currentPage - 1) * pagination.pageSize,
      sortBy: params.sortBy || 'releasedAt',
      sortDirection: params.sortDirection || ('asc' as const),
      select: selectFields,
    };

    return result;
  }, [searchParams, pagination, userId, priceType, selectedGoalId, showGoals, selectedLocationId, includeChildLocations, cardDisplaySettings.locationsIsVisible, collectionSettings.tableLocationsIsVisible, includeLists, selectedListId, isOwnCollection]);

  const queryConfig = {
    refetchOnFocus: false,
    refetchOnReconnect: false,
  };

  const dispatch = useAppDispatch();
  const compilationState = useAppSelector((state) => state.compilation);

  const {
    data: cardsSearchResult,
    isLoading,
    isFetching,
    error,
    refetch: refetchCards,
    fulfilledTimeStamp: cardsFulfilledAt,
  } = useGetCardsQuery(apiArgs, {
    ...queryConfig,
    skip,
  });

  const goalSummaryArgs = useMemo(
    () => (selectedGoalId && userId ? { userId, goalId: selectedGoalId, priceType } : null),
    [selectedGoalId, userId, priceType],
  );
  const skipGoalSummary = skip || !goalSummaryArgs;
  const {
    data: goalSummaryResult,
    refetch: refetchGoalSummary,
    fulfilledTimeStamp: goalSummaryFulfilledAt,
    isFetching: isFetchingGoalSummary,
    isLoading: isGoalSummaryLoading,
  } = useGetGoalSummaryQuery(goalSummaryArgs ?? { userId: 0, goalId: 0, priceType }, {
    ...queryConfig,
    skip: skipGoalSummary,
  });

  useEffect(() => {
    if (skipGoalSummary || isFetchingGoalSummary || !cardsFulfilledAt || !goalSummaryFulfilledAt) {
      return;
    }
    const summaryIsOld = cardsFulfilledAt - goalSummaryFulfilledAt > GOAL_SUMMARY_MAX_AGE_MS;
    // The summary request can land mid-compile while the page request lands after it. Only a
    // page answered after the summary counts, so this fires once and can't loop.
    const summaryMissedCompile =
      cardsFulfilledAt > goalSummaryFulfilledAt &&
      !!goalSummaryResult?.data?.compilationInProgress &&
      !!cardsSearchResult?.data &&
      !cardsSearchResult.data.compilationInProgress;
    if (summaryIsOld || summaryMissedCompile) {
      refetchGoalSummary();
    }
  }, [
    cardsFulfilledAt,
    goalSummaryFulfilledAt,
    skipGoalSummary,
    isFetchingGoalSummary,
    refetchGoalSummary,
    goalSummaryResult,
    cardsSearchResult,
  ]);

  // The compilation retry loop calls this; the summary has to come back with the cards once
  // the goal finishes compiling.
  const refetch = useCallback(() => {
    refetchCards();
    if (!skipGoalSummary) {
      refetchGoalSummary();
    }
  }, [refetchCards, refetchGoalSummary, skipGoalSummary]);

  // Handle compilation state detection
  useEffect(() => {
    // Don't handle compilation state if this hook is skipped
    if (skip) return;
    
    // Only handle compilation if we actually have a goalId in the request
    const hasGoalInRequest = selectedGoalId && userId;
    
    if (cardsSearchResult?.data?.compilationInProgress) {
      dispatch(setCompilationState({
        isCompiling: true,
        message: cardsSearchResult.data.message || 'Your collection goal is being updated...',
        goalId: hasGoalInRequest ? selectedGoalId : null,
      }));
    } else if (hasGoalInRequest && compilationState.isCompiling && compilationState.goalId === selectedGoalId && cardsSearchResult?.data) {
      // Only clear if we have a response AND it's not showing compilation
      dispatch(setCompilationState({
        isCompiling: false,
        message: null,
        goalId: null,
      }));
    }
  }, [cardsSearchResult, selectedGoalId, userId, compilationState.isCompiling, compilationState.goalId, dispatch, skip]);

  const items = useMemo(
    () => {
      if (cardsSearchResult?.data) {
        return mapApiCardsToCardItems(cardsSearchResult.data.cards || []);
      }
      return [];
    },
    // Include a more specific dependency that will change when data updates
    [cardsSearchResult?.data?.cards],
  );

  const total = cardsSearchResult?.data?.totalCount || 0;

  const displayItems = items;

  const handleCardClick = useCallback(
    (cardId: string, cardName?: string) => {
      // Generate the slug part of the URL
      const cardSlug = cardName ? generateCardSlug(cardName) : 'unknown';
      
      // Context-aware navigation: if we have a userId, navigate to collection context
      const cardUrl = userId 
        ? getCollectionCardUrl(userId, cardSlug, cardId)
        : `/browse/cards/${cardSlug}/${cardId}`;
      
      router.push(cardUrl);
    },
    [router, userId],
  );

  return {
    items: displayItems,
    rawItems: items,
    apiCards: cardsSearchResult?.data?.cards,
    priceType,
    total,
    isLoading: isLoading && !cardsSearchResult, // Only true on initial load
    isFetching,
    error,
    apiArgs,
    handleCardClick,
    refetch,
    username: cardsSearchResult?.data?.username,
    collectionSummary: cardsSearchResult?.data ? {
      totalCardsCollected: cardsSearchResult.data.totalCardsCollected,
      uniquePrintingsCollected: cardsSearchResult.data.uniquePrintingsCollected,
      numberOfCardsInMagic: cardsSearchResult.data.numberOfCardsInMagic,
      percentageCollected: cardsSearchResult.data.percentageCollected,
      totalValue: cardsSearchResult.data.totalValue,
      hideCollectionValue: cardsSearchResult.data.hideCollectionValue,
    } : undefined,
    goalSummary: skipGoalSummary ? undefined : goalSummaryResult?.data?.goalSummary,
    goalSummaryLoading: !skipGoalSummary && isGoalSummaryLoading,
  };
}
