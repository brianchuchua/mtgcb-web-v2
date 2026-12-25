'use client';

import AutoFixHigh from '@mui/icons-material/AutoFixHigh';
import LocationOn from '@mui/icons-material/LocationOn';
import MoreVert from '@mui/icons-material/MoreVert';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Box, Button, ListItemIcon, ListItemText, Menu, MenuItem, Stack, Tooltip, Typography } from '@mui/material';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSnackbar } from 'notistack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  useMassEntryCollectionMutation,
  useMassUpdateCollectionMutation,
  useMassUpdateLocationsMutation,
} from '@/api/collections/collectionsApi';
import { useGetLocationHierarchyQuery } from '@/api/locations/locationsApi';
import SubsetSection from '@/app/browse/sets/[setSlug]/SubsetSection';
import { SearchDescription } from '@/components/browse/SearchDescription';
import { CollectionHeader } from '@/components/collections/CollectionHeader';
import { CollectionProgressBar } from '@/components/collections/CollectionProgressBar';
import CompletionConfetti from '@/components/collections/CompletionConfetti';
import { CollectionEffectLayer } from '@/features/effects/CollectionEffectLayer';
import { EffectSwitchButton } from '@/features/effects/EffectSwitchButton';
import { DeprecatedCardsBanner } from '@/components/collections/DeprecatedCardsBanner';
import { InvalidShareLinkBanner } from '@/components/collections/InvalidShareLinkBanner';
import MassEntryConfirmDialog from '@/components/collections/MassEntryConfirmDialog';
import MassEntryPanel, { MassEntryFormData } from '@/components/collections/MassEntryPanel';
import MassUpdateConfirmDialog from '@/components/collections/MassUpdateConfirmDialog';
import MassUpdateLocationPanel, { MassUpdateLocationFormData } from '@/components/collections/MassUpdateLocationPanel';
import MassUpdatePanel, { MassUpdateFormData } from '@/components/collections/MassUpdatePanel';
import { ShareCollectionButton } from '@/components/collections/ShareCollectionButton';
import { SharedCollectionBanner } from '@/components/collections/SharedCollectionBanner';
import { EditGoalMenuItem } from '@/components/goals/EditGoalMenuItem';
import { Pagination } from '@/components/pagination';
import { TOOLBAR_BUTTON_HEIGHT, TOOLBAR_ICON_BUTTON_WIDTH } from '@/components/pagination/toolbarButtonSize';
import SubsetDropdown from '@/components/pagination/SubsetDropdown';
import { NoteCallout } from '@/components/notes/NoteCallout';
import SetIcon from '@/components/sets/SetIcon';
import { SetNavigationButtons } from '@/components/sets/SetNavigationButtons';
import { SetPageBuyButton } from '@/components/sets/SetPageBuyButton';
import Breadcrumbs from '@/components/ui/breadcrumbs';
import { useShareTokenContext } from '@/contexts/ShareTokenContext';
import { useQuickNavReset } from '@/features/browse/hooks/useQuickNavReset';
import { CardsProps } from '@/features/browse/types/browseController';
import { CardGrid, CardTable, ErrorBanner, PrivacyErrorBanner } from '@/features/browse/views';
import InfoBanner from '@/features/browse/views/InfoBanner';
import { useCollectionBrowseController } from '@/features/collections/useCollectionBrowseController';
import { MassAddToListMenuItem, MassAddToListPanel } from '@/features/lists/components/MassAddToListPanel';
import { useAuth } from '@/hooks/useAuth';
import { useCardSearchParams } from '@/hooks/useBrowseSearchParams';
import { useConfettiBurst, useGoalCompletionTrigger, useSetCompletionTrigger } from '@/hooks/useConfetti';
import { useInitialUrlSync } from '@/hooks/useInitialUrlSync';
import { useMoney } from '@/hooks/useMoney';
import { useSetNavigation } from '@/hooks/useSetNavigation';
import { useSetPageFilter } from '@/hooks/useSetPageFilter';
import { useSetPriceType } from '@/hooks/useSetPriceType';
import {
  clearSelectedGoal,
  clearSelectedLocation,
  resetSearch,
  selectIncludeSubsetsInSets,
  selectSelectedGoalId,
  selectShowGoals,
  setSelectedGoalId,
} from '@/redux/slices/browse';
import capitalize from '@/utils/capitalize';
import { getCollectionUrl } from '@/utils/collectionUrls';
import pluralize from '@/utils/pluralize';

// Allow time for CSS animation to complete before scrolling
const SUBSET_EXPANSION_DELAY_MS = 100;

interface CollectionSetClientProps {
  userId: number;
  setSlug: string;
}

export const CollectionSetClient: React.FC<CollectionSetClientProps> = ({ userId, setSlug }) => {
  const dispatch = useDispatch();
  const money = useMoney();
  const searchParams = useSearchParams();

  // Sync goalId from URL to Redux on mount
  useInitialUrlSync({ syncView: false, syncGoalId: true });

  const setPriceType = useSetPriceType();
  const subsetRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const subsetToggleRefs = useRef<Record<string, () => void>>({});

  // Get current search parameters and preferences
  const cardSearchParams = useCardSearchParams();
  const includeSubsetsInSets = useSelector(selectIncludeSubsetsInSets);
  const selectedGoalId = useSelector(selectSelectedGoalId);
  const showGoals = useSelector(selectShowGoals);

  // Check if we're waiting for goalId to sync from URL
  const goalIdParam = searchParams?.get('goalId');
  const hasGoalInUrl = goalIdParam !== null;
  const goalIdFromUrl = goalIdParam ? parseInt(goalIdParam) : null;
  const isWaitingForGoalSync = hasGoalInUrl && !isNaN(goalIdFromUrl!) && goalIdFromUrl !== selectedGoalId;

  // Fetch set data and manage set filter
  const { set, subsets, parentSet, isSetLoading, isSubsetsLoading, isSetFetching, isReady, isSuccess } = useSetPageFilter({
    setSlug,
    priceType: setPriceType,
    includeSubsetsInSets,
    userId: userId,
    goalId: selectedGoalId || null,
    showGoals,
    skipQueries: isWaitingForGoalSync,
  });

  const browseController = useCollectionBrowseController({
    userId,
    isSetSpecificPage: true,
    // Skip cards until we have the correct set filter applied
    skipCardsUntilReady: !isReady,
  });

  // Reset browse form state when Quick Search or Jump to Set is used
  useQuickNavReset();

  const { user } = useAuth();
  const { shareToken, isViewingSharedCollection } = useShareTokenContext();
  const isOwnCollection = user?.userId === userId;
  const { enqueueSnackbar } = useSnackbar();

  // Fetch user locations for the "Add card to location" button
  const { data: locationsResponse } = useGetLocationHierarchyQuery(undefined, {
    skip: !isOwnCollection,
  });
  const hasLocations = (locationsResponse?.data || []).length > 0;

  // Check if we have a share token but got a privacy error (403)
  const hasInvalidShareLink =
    shareToken &&
    isViewingSharedCollection(userId) &&
    browseController.error?.data?.error?.code === 'COLLECTION_PRIVATE';

  // Menu state
  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const isMenuOpen = Boolean(menuAnchorEl);

  // Mass Update state (set-level, when no goalId)
  const [isMassUpdateOpen, setIsMassUpdateOpen] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [massUpdateFormData, setMassUpdateFormData] = useState<MassUpdateFormData | null>(null);
  const [massUpdateCollection, { isLoading: isMassUpdateLoading }] = useMassUpdateCollectionMutation();

  // Mass Entry state (page-level, when goalId is selected)
  const [isMassEntryOpen, setIsMassEntryOpen] = useState(false);
  const [showMassEntryConfirmDialog, setShowMassEntryConfirmDialog] = useState(false);
  const [massEntryFormData, setMassEntryFormData] = useState<MassEntryFormData | null>(null);
  const [massEntryCollection, { isLoading: isMassEntryLoading }] = useMassEntryCollectionMutation();

  // Mass Update Location state
  const [isMassUpdateLocationOpen, setIsMassUpdateLocationOpen] = useState(false);
  const [massUpdateLocations, { isLoading: isMassUpdateLocationLoading }] = useMassUpdateLocationsMutation();

  const pathname = usePathname();

  const setName = isSetLoading ? '' : set?.name || 'Set not found';

  const { previousSet, nextSet, handleSetNavigation } = useSetNavigation({
    currentSetId: set?.id,
    baseUrl: getCollectionUrl({ userId }),
    preserveParams: {
      goalId: selectedGoalId || undefined,
    },
  });
  const username =
    browseController.setsProps && 'username' in browseController.setsProps
      ? browseController.setsProps.username
      : browseController.cardsProps && 'username' in browseController.cardsProps
        ? browseController.cardsProps.username
        : '';
  const collectionSummary =
    browseController.setsProps && 'collectionSummary' in browseController.setsProps
      ? browseController.setsProps.collectionSummary
      : browseController.cardsProps && 'collectionSummary' in browseController.cardsProps
        ? browseController.cardsProps.collectionSummary
        : null;
  const goalSummary =
    browseController.setsProps && 'goalSummary' in browseController.setsProps
      ? browseController.setsProps.goalSummary
      : browseController.cardsProps && 'goalSummary' in browseController.cardsProps
        ? browseController.cardsProps.goalSummary
        : null;

  const { showConfetti, recycleConfetti, handleConfettiComplete, celebrate } = useConfettiBurst();
  useSetCompletionTrigger({
    resetKey: `${setSlug}|${selectedGoalId ?? ''}|${includeSubsetsInSets}`,
    isSettled: !isWaitingForGoalSync && !isSetLoading && !isSetFetching && Boolean(set),
    percentageCollected: set?.percentageCollected,
    celebrate,
  });
  useGoalCompletionTrigger({ goalId: selectedGoalId, goalSummary, enabled: isOwnCollection, celebrate });

  // Determine if values should be hidden (for non-owners viewing collections with hideCollectionValue enabled)
  // For non-owners, hide values until we confirm hideCollectionValue is explicitly false
  const shouldHideValue = !isOwnCollection && collectionSummary?.hideCollectionValue !== false;

  const handleSubsetSelect = useCallback((subsetId: string) => {
    // First, open/expand the subset
    const toggleFunction = subsetToggleRefs.current[subsetId];
    if (toggleFunction) {
      toggleFunction();
    }

    // Then scroll to it after a brief delay to allow expansion
    setTimeout(() => {
      const element = subsetRefs.current[subsetId];
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, SUBSET_EXPANSION_DELAY_MS);
  }, []);

  // Menu handlers
  const handleMenuOpen = useCallback((event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchorEl(event.currentTarget);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuAnchorEl(null);
  }, []);

  // Mass Update handlers
  const handleMassUpdateToggle = useCallback(() => {
    setIsMassUpdateOpen(!isMassUpdateOpen);
    setMenuAnchorEl(null);
  }, [isMassUpdateOpen]);

  const handleMassUpdateSubmit = useCallback((formData: MassUpdateFormData) => {
    setMassUpdateFormData(formData);
    setShowConfirmDialog(true);
  }, []);

  const handleMassUpdateCancel = useCallback(() => {
    setIsMassUpdateOpen(false);
  }, []);

  const handleConfirmMassUpdate = useCallback(async () => {
    if (!massUpdateFormData || !set?.id) return;

    try {
      const response = await massUpdateCollection({
        mode: massUpdateFormData.mode,
        setId: parseInt(set.id),
        updates: [
          {
            rarity: massUpdateFormData.rarity,
            quantityReg: massUpdateFormData.quantityReg,
            quantityFoil: massUpdateFormData.quantityFoil,
          },
        ],
      }).unwrap();

      if (response.success) {
        const updatedCount = response.data?.updatedCards || 0;
        const totalSkipped = response.data?.totalSkipped;

        // Special case: No cards could be updated
        if (updatedCount === 0 && totalSkipped && (totalSkipped.cannotBeFoil > 0 || totalSkipped.cannotBeNonFoil > 0)) {
          const skippedCount = totalSkipped.cannotBeFoil + totalSkipped.cannotBeNonFoil;
          let message = `0 cards updated. All ${skippedCount} card${skippedCount !== 1 ? 's have' : ' has'} foil restrictions. `;

          // Add specific details
          if (totalSkipped.cannotBeFoil > 0 && totalSkipped.cannotBeNonFoil > 0) {
            message += `${totalSkipped.cannotBeFoil} card${totalSkipped.cannotBeFoil !== 1 ? 's' : ''} cannot be foil and ${totalSkipped.cannotBeNonFoil} card${totalSkipped.cannotBeNonFoil !== 1 ? 's' : ''} cannot be non-foil.`;
          } else if (totalSkipped.cannotBeFoil > 0) {
            message += `These card${totalSkipped.cannotBeFoil !== 1 ? "s don't" : " doesn't"} exist in foil.`;
          } else if (totalSkipped.cannotBeNonFoil > 0) {
            message += `These card${totalSkipped.cannotBeNonFoil !== 1 ? "s don't" : " doesn't"} exist in non-foil.`;
          }

          enqueueSnackbar(message, {
            variant: 'warning',
            autoHideDuration: 6000, // Display for 6 seconds
          });
        } else if (updatedCount === 0) {
          enqueueSnackbar(`No cards needed updating in ${set.name}`, { variant: 'info' });
        } else {
          // Normal case: Some or all cards were updated
          let message = `Updated ${updatedCount} ${pluralize(updatedCount, 'card')} in ${set.name}`;

          // Add information about skipped cards if any
          if (totalSkipped && (totalSkipped.cannotBeFoil > 0 || totalSkipped.cannotBeNonFoil > 0)) {
            const skippedCount = totalSkipped.cannotBeFoil + totalSkipped.cannotBeNonFoil;
            message += `. ${skippedCount} card${skippedCount !== 1 ? 's were' : ' was'} skipped: `;

            // Add specific details
            if (totalSkipped.cannotBeFoil > 0 && totalSkipped.cannotBeNonFoil > 0) {
              message += `${totalSkipped.cannotBeFoil} cannot be foil, ${totalSkipped.cannotBeNonFoil} cannot be non-foil.`;
            } else if (totalSkipped.cannotBeFoil > 0) {
              message += `${totalSkipped.cannotBeFoil} cannot be foil.`;
            } else if (totalSkipped.cannotBeNonFoil > 0) {
              message += `${totalSkipped.cannotBeNonFoil} cannot be non-foil.`;
            }

            enqueueSnackbar(message, {
              variant: 'warning',
              autoHideDuration: 6000, // Display for 6 seconds
            });
          } else {
            enqueueSnackbar(message, {
              variant: 'success',
            });
          }
        }

        setIsMassUpdateOpen(false);
        setShowConfirmDialog(false);
        setMassUpdateFormData(null);
      }
    } catch (error: any) {
      enqueueSnackbar(error?.data?.error?.message || 'Failed to update collection', { variant: 'error' });
    }
  }, [massUpdateFormData, set, massUpdateCollection, enqueueSnackbar]);

  const handleCancelConfirm = useCallback(() => {
    setShowConfirmDialog(false);
    setMassUpdateFormData(null);
  }, []);

  // Get visible card IDs for mass entry (page-level updates when goalId is selected)
  const visibleCardIds = React.useMemo(() => {
    if (browseController.view === 'cards' && browseController.cardsProps && 'items' in browseController.cardsProps) {
      return browseController.cardsProps.items.map((card) => parseInt(card.id));
    }
    return [];
  }, [browseController.view, browseController.cardsProps]);

  // Get visible card IDs for mass location update - only cards they own
  const ownedVisibleCardIds = React.useMemo(() => {
    if (browseController.view === 'cards' && browseController.cardsProps && 'items' in browseController.cardsProps) {
      return browseController.cardsProps.items
        .filter((card) => (card.quantityReg && card.quantityReg > 0) || (card.quantityFoil && card.quantityFoil > 0))
        .map((card) => parseInt(card.id));
    }
    return [];
  }, [browseController.view, browseController.cardsProps]);

  // Mass add to a list
  const [isMassListOpen, setIsMassListOpen] = useState(false);

  // Mass Update Location handlers
  const handleMassUpdateLocationToggle = useCallback(() => {
    setIsMassUpdateLocationOpen(!isMassUpdateLocationOpen);
    setMenuAnchorEl(null);
  }, [isMassUpdateLocationOpen]);

  const handleMassUpdateLocationSubmit = useCallback(
    async (formData: MassUpdateLocationFormData) => {
      if (!ownedVisibleCardIds.length) {
        enqueueSnackbar('No owned cards available to update', { variant: 'error' });
        return;
      }

      try {
        const response = await massUpdateLocations({
          mode: formData.mode,
          cardIds: ownedVisibleCardIds,
          locationId: formData.locationId,
          quantityReg: formData.quantityReg,
          quantityFoil: formData.quantityFoil,
        }).unwrap();

        if (response.success && response.data) {
          const { successful, failed, operations, errors, warnings } = response.data;

          if (successful === 0 && failed > 0) {
            // Group errors by reason
            const errorGroups: Record<string, number> = {};
            if (errors) {
              errors.forEach((error) => {
                errorGroups[error.reason] = (errorGroups[error.reason] || 0) + 1;
              });
            }

            // Get the most common error reason for display
            const errorReasons = Object.keys(errorGroups);
            const primaryReason = errorReasons.length > 0 ? errorReasons[0] : null;

            let friendlyReason = '';
            if (primaryReason) {
              friendlyReason = primaryReason.toLowerCase();
              if (friendlyReason.includes('not found') || friendlyReason.includes('not in collection')) {
                friendlyReason = 'Cards not in collection';
              } else if (friendlyReason.includes('foil')) {
                friendlyReason = 'No foil version exists';
              } else if (friendlyReason.includes('regular')) {
                friendlyReason = 'No regular version exists';
              } else {
                friendlyReason = primaryReason;
              }
            }

            const skipMessage = friendlyReason
              ? `${failed} card${failed !== 1 ? 's' : ''} skipped (${friendlyReason})`
              : `${failed} card${failed !== 1 ? 's' : ''} skipped`;

            enqueueSnackbar(skipMessage, {
              variant: 'error',
            });
          } else if (successful > 0) {
            let message;

            // Match the single card dialog success messages
            if (formData.mode === 'remove') {
              message = 'Locations cleared';
            } else if (formData.mode === 'set' && operations.created > operations.updated) {
              message = 'Cards added to location';
            } else if (formData.mode === 'increment' || operations.updated > operations.created) {
              message = 'Location quantities updated';
            } else {
              message = `Updated ${successful} ${pluralize(successful, 'card')}`;
            }

            // Count unique cards that had quantities capped
            let cappedCardsCount = 0;
            if (warnings && warnings.length > 0) {
              const cappedCardIds = new Set<number>();
              warnings.forEach((warning) => {
                if (warning.message.includes('capped')) {
                  cappedCardIds.add(warning.cardId);
                }
              });
              cappedCardsCount = cappedCardIds.size;
            }

            if (failed > 0 || cappedCardsCount > 0) {
              const messageParts = [message];

              if (failed > 0) {
                // Group errors by reason for the warning message
                const errorGroups: Record<string, number> = {};
                if (errors) {
                  errors.forEach((error) => {
                    errorGroups[error.reason] = (errorGroups[error.reason] || 0) + 1;
                  });
                }

                // Get the primary skip reason
                const errorReasons = Object.keys(errorGroups);
                const primaryReason = errorReasons.length > 0 ? errorReasons[0] : null;

                let friendlyReason = '';
                if (primaryReason) {
                  const reason = primaryReason.toLowerCase();
                  if (reason.includes('not found') || reason.includes('not in collection')) {
                    friendlyReason = 'Cards not in collection';
                  } else if (reason.includes('foil')) {
                    friendlyReason = 'No foil version exists';
                  } else if (reason.includes('regular')) {
                    friendlyReason = 'No regular version exists';
                  } else {
                    friendlyReason = primaryReason;
                  }
                }

                messageParts.push(
                  `${failed} card${failed !== 1 ? 's' : ''} skipped${friendlyReason ? ` (${friendlyReason})` : ''}`,
                );
              }

              if (cappedCardsCount > 0) {
                messageParts.push(
                  `${cappedCardsCount} card${cappedCardsCount !== 1 ? 's' : ''} had quantities capped at maximum owned and unassigned to other locations`,
                );
              }

              const finalMessage = messageParts.join('. ');
              enqueueSnackbar(finalMessage, { variant: 'warning', autoHideDuration: 8000 });
            } else {
              enqueueSnackbar(message, { variant: 'success' });
            }
          }

          setIsMassUpdateLocationOpen(false);
        }
      } catch (error: any) {
        enqueueSnackbar(error?.data?.error?.message || 'Failed to update card locations', {
          variant: 'error',
        });
      }
    },
    [ownedVisibleCardIds, massUpdateLocations, enqueueSnackbar],
  );

  const handleMassUpdateLocationCancel = useCallback(() => {
    setIsMassUpdateLocationOpen(false);
  }, []);

  // Mass Entry handlers (page-level, when goalId is selected)
  const handleMassEntryToggle = useCallback(() => {
    setIsMassEntryOpen(!isMassEntryOpen);
    setMenuAnchorEl(null);
  }, [isMassEntryOpen]);

  const handleMassEntrySubmit = useCallback((formData: MassEntryFormData) => {
    setMassEntryFormData(formData);
    setShowMassEntryConfirmDialog(true);
  }, []);

  const handleMassEntryCancel = useCallback(() => {
    setIsMassEntryOpen(false);
  }, []);

  const handleConfirmMassEntry = useCallback(async () => {
    if (!massEntryFormData || !visibleCardIds.length) {
      enqueueSnackbar('No cards available to update', { variant: 'error' });
      return;
    }

    try {
      const response = await massEntryCollection({
        mode: massEntryFormData.mode,
        cardIds: visibleCardIds,
        updates: [
          {
            rarity: massEntryFormData.rarity,
            quantityReg: massEntryFormData.quantityReg,
            quantityFoil: massEntryFormData.quantityFoil,
          },
        ],
      }).unwrap();

      if (response.success && response.data) {
        const { updatedCards, totalSkipped } = response.data;

        if (updatedCards === 0 && totalSkipped) {
          const totalSkippedCount = (totalSkipped.cannotBeFoil || 0) + (totalSkipped.cannotBeNonFoil || 0);
          enqueueSnackbar(
            `${totalSkippedCount} ${pluralize(totalSkippedCount, 'card')} skipped due to foil constraints`,
            {
              variant: 'error',
            },
          );
        } else if (updatedCards === 0) {
          enqueueSnackbar('No cards needed updating', { variant: 'info' });
        } else {
          let message = `Updated ${updatedCards} ${pluralize(updatedCards, 'card')}`;

          if (totalSkipped) {
            const totalSkippedCount = (totalSkipped.cannotBeFoil || 0) + (totalSkipped.cannotBeNonFoil || 0);
            if (totalSkippedCount > 0) {
              message += `. ${totalSkippedCount} ${pluralize(totalSkippedCount, 'card')} skipped due to foil constraints`;
              enqueueSnackbar(message, { variant: 'warning', autoHideDuration: 6000 });
            } else {
              enqueueSnackbar(message, { variant: 'success' });
            }
          } else {
            enqueueSnackbar(message, { variant: 'success' });
          }
        }

        setIsMassEntryOpen(false);
        setShowMassEntryConfirmDialog(false);
        setMassEntryFormData(null);
      }
    } catch (error: any) {
      enqueueSnackbar(error?.data?.error?.message || 'Failed to mass update collection', {
        variant: 'error',
      });
    }
  }, [massEntryFormData, visibleCardIds, massEntryCollection, enqueueSnackbar]);

  const handleCancelMassEntryConfirm = useCallback(() => {
    setShowMassEntryConfirmDialog(false);
    setMassEntryFormData(null);
  }, []);

  const isCardGridView = browseController.view === 'cards' && browseController.viewMode === 'grid';
  const isCardTableView = browseController.view === 'cards' && browseController.viewMode === 'table';

  const cardsProps = browseController.cardsProps as CardsProps;

  // The main list only covers this set's own cards, while the goal header (and the buy button) can
  // fold subsets in. When every main-set card is complete for the goal, the "missing" filter leaves
  // the list empty even though subsets still hold missing cards — point the user at them.
  const isGoalMissingFilter = !!selectedGoalId && showGoals === 'incomplete';
  const mainListIsEmpty =
    isReady && cardsProps.loading === false && Array.isArray(cardsProps.items) && cardsProps.items.length === 0;
  const subsetsWithMissingGoalCards = isGoalMissingFilter
    ? subsets.filter((subset) => getMissingGoalCardCount(subset) > 0)
    : [];
  const shouldPointToSubsets = isGoalMissingFilter && mainListIsEmpty && subsetsWithMissingGoalCards.length > 0;
  const autoExpandedSubsetIds = new Set<string>(
    shouldPointToSubsets ? subsetsWithMissingGoalCards.map((subset) => subset.id) : [],
  );
  const jumpToFirstSubsetWithMissingCards = () => {
    const first = subsetsWithMissingGoalCards[0];
    const element = first ? subsetRefs.current[first.id] : null;
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const goalSubsetsEmptyState = shouldPointToSubsets ? (
    <InfoBanner
      title="All cards in the main set are complete for this goal"
      message={`Cards still missing for this goal are in ${subsetsWithMissingGoalCards.length} ${pluralize(
        subsetsWithMissingGoalCards.length,
        'subset',
      )}, expanded below.`}
      action={
        <Button variant="outlined" onClick={jumpToFirstSubsetWithMissingCards}>
          Jump to subsets
        </Button>
      }
    />
  ) : undefined;

  if (isSetLoading) {
    return (
      <Box>
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Collection', href: getCollectionUrl({ userId }) },
            { label: 'Sets', href: getCollectionUrl({ userId, contentType: 'sets' }) },
          ]}
        />
        <Box sx={{ fontWeight: 'bold', fontSize: '1.5rem', mb: 2 }}></Box>
      </Box>
    );
  }

  if (!set && !isSetLoading) {
    const handleResetSearch = () => {
      // Clear goal and location explicitly before resetting search
      // This ensures proper query invalidation (prevents double-click bug)
      dispatch(clearSelectedGoal());
      dispatch(clearSelectedLocation());

      // Reset all other search fields
      dispatch(resetSearch({ preserveGoal: false, preserveLocation: false }));
    };

    return (
      <Box>
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Collection', href: getCollectionUrl({ userId }) },
            { label: 'Sets', href: getCollectionUrl({ userId, contentType: 'sets' }) },
            { label: 'Set not found' },
          ]}
        />
        <InfoBanner
          title="Set not found or no cards found in it matching your criteria"
          message="The requested set might not exist, or there are no cards that match your current filter settings."
          action={
            <Button variant="outlined" startIcon={<RestartAltIcon />} onClick={handleResetSearch}>
              Reset Search
            </Button>
          }
        />
      </Box>
    );
  }

  const formatSetCategoryAndType = (set: any) => {
    const category = set.category ? capitalize(set.category) : null;
    const type = set.setType ? capitalize(set.setType) : null;

    if (category && type) return `${category} Set - ${type}`;
    if (category) return `${category} Set`;
    if (type) return type;
    return 'Special Set';
  };

  return (
    <Box>
      <CompletionConfetti show={showConfetti} recycle={recycleConfetti} onComplete={handleConfettiComplete} />
      <CollectionEffectLayer userId={userId} />
      {!hasInvalidShareLink && <SharedCollectionBanner username={username || 'User'} userId={userId} />}
      {isOwnCollection && set?.id && <DeprecatedCardsBanner userId={userId} setId={parseInt(set.id)} />}

      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Collection', href: getCollectionUrl({ userId }) },
          { label: 'Sets', href: getCollectionUrl({ userId, contentType: 'sets' }) },
          { label: setName || 'Loading...' },
        ]}
      />

      {/* Show CollectionHeader when viewing with a goal selected */}
      {selectedGoalId && collectionSummary && set && (
        <Box sx={{ position: 'relative' }}>
          <CollectionHeader
            username={username || ''}
            userId={userId}
            uniquePrintingsCollected={collectionSummary.uniquePrintingsCollected || 0}
            numberOfCardsInMagic={collectionSummary.numberOfCardsInMagic || 0}
            totalCardsCollected={collectionSummary.totalCardsCollected || 0}
            percentageCollected={collectionSummary.percentageCollected || 0}
            totalValue={collectionSummary.totalValue || 0}
            isLoading={false}
            goalSummary={goalSummary || undefined}
            view="cards"
            selectedGoalId={selectedGoalId}
            includeSubsetsInSets={includeSubsetsInSets}
            setInfo={{
              name: set.name,
              code: set.code || '',
              id: set.id,
              slug: setSlug,
              uniquePrintingsCollectedInSet: set.uniquePrintingsCollectedInSet || 0,
              cardCount: set.cardCount || '0',
              totalCardsCollectedInSet: set.totalCardsCollectedInSet || 0,
              totalValue: set.costToComplete?.totalValue || 0,
              percentageCollected: set.percentageCollected || 0,
              costToComplete: set.costToComplete?.goal || 0,
            }}
            hideValue={shouldHideValue}
          />
        </Box>
      )}

      {/* Show regular set header when NOT viewing with a goal */}
      {!selectedGoalId && (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            position: 'relative',
          }}
        >
          <SetNavigationButtons previousSet={previousSet} nextSet={nextSet} onNavigate={handleSetNavigation} />

          <Typography
            variant="h4"
            fontWeight="500"
            sx={(theme) => ({
              color: theme.palette.primary.main,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '100%',
              [theme.breakpoints.down('sm')]: {
                fontSize: '1.5rem',
                whiteSpace: 'normal',
                wordBreak: 'break-word',
              },
              [theme.breakpoints.up('sm')]: {
                whiteSpace: 'nowrap',
              },
            })}
          >
            {setName}
          </Typography>

          <Typography
            variant="body1"
            color="text.secondary"
            sx={{
              m: 0.5,
              minHeight: '24px', // Reserve space to prevent layout shift
              visibility: username ? 'visible' : 'hidden',
            }}
          >
            (Part of{' '}
            <Link
              href={getCollectionUrl({ userId })}
              style={{
                color: 'inherit',
                textDecoration: 'underline',
              }}
            >
              {username || 'User'}'s collection
            </Link>
            )
          </Typography>

          {set?.code && (
            <Box>
              <SetIcon code={set.code} size="5x" fixedWidth />
            </Box>
          )}

          {set && set.uniquePrintingsCollectedInSet !== undefined && (
            <>
              <Typography variant="h6" color="text.secondary" sx={{ mb: 0 }}>
                {set.uniquePrintingsCollectedInSet}/
                {includeSubsetsInSets && set.cardCountIncludingSubsets
                  ? set.cardCountIncludingSubsets
                  : set.cardCount || '0'}
              </Typography>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                ({set.totalCardsCollectedInSet || 0} total {pluralize(set.totalCardsCollectedInSet || 0, 'card')}{' '}
                collected
                {includeSubsetsInSets && set.cardCountIncludingSubsets ? ' including subsets' : ''})
              </Typography>

              {!shouldHideValue && (
                <Typography variant="h6" color="text.secondary" sx={{}}>
                  Set value:{' '}
                  <Box component="span" sx={{ color: 'success.main' }}>
                    {money(set.totalValue || 0)}
                  </Box>
                </Typography>
              )}

              <Box sx={{ mt: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <CollectionProgressBar
                  percentage={set.percentageCollected || 0}
                  height={24}
                  showLabel={true}
                  labelFormat="long"
                  maxWidth="400px"
                />
              </Box>

              {!shouldHideValue && (
                <SetPageBuyButton
                  set={set}
                  costToComplete={set.costToComplete}
                  includeSubsetsInSets={includeSubsetsInSets}
                  userId={userId}
                  isCollection={true}
                />
              )}
            </>
          )}

          <NoteCallout note={set?.note} label="Set notes" collapsible sx={{ mt: 2 }} />
        </Box>
      )}

      <Pagination
        {...browseController.paginationProps}
        hideContentTypeToggle={true}
        subsets={subsets}
        onSubsetSelect={handleSubsetSelect}
        parentSet={parentSet}
        currentPath={pathname}
        printTitle={set?.name}
        effectSwitch={<EffectSwitchButton userId={userId} />}
        userId={String(userId)}
        goalId={selectedGoalId ? String(selectedGoalId) : undefined}
        additionalAction={
          isOwnCollection && (
            <Stack direction="row" spacing={0.5}>
              <ShareCollectionButton
                userId={userId.toString()}
                username={username || user?.username || 'User'}
                isPublic={user?.isPublic || false}
                collectionName={set?.name}
                setSlug={setSlug}
              />
              {browseController.view === 'cards' && (
                <>
                  <Tooltip title="More actions">
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={handleMenuOpen}
                      disabled={isMassUpdateLoading || isMassEntryLoading}
                      data-testid="collection-set-more-actions"
                      sx={{
                        height: TOOLBAR_BUTTON_HEIGHT,
                        minWidth: TOOLBAR_ICON_BUTTON_WIDTH,
                        px: 1,
                      }}
                    >
                      <MoreVert />
                    </Button>
                  </Tooltip>
                  <Menu
                    anchorEl={menuAnchorEl}
                    open={isMenuOpen}
                    onClose={handleMenuClose}
                    anchorOrigin={{
                      vertical: 'bottom',
                      horizontal: 'right',
                    }}
                    transformOrigin={{
                      vertical: 'top',
                      horizontal: 'right',
                    }}
                  >
                    {selectedGoalId && <EditGoalMenuItem goalId={selectedGoalId} onClick={handleMenuClose} />}
                    <MenuItem onClick={selectedGoalId ? handleMassEntryToggle : handleMassUpdateToggle}>
                      <ListItemIcon>
                        <AutoFixHigh fontSize="small" />
                      </ListItemIcon>
                      <ListItemText>Mass Update</ListItemText>
                    </MenuItem>
                    {ownedVisibleCardIds.length > 0 && (
                      <MenuItem onClick={handleMassUpdateLocationToggle}>
                        <ListItemIcon>
                          <LocationOn fontSize="small" />
                        </ListItemIcon>
                        <ListItemText>Locations</ListItemText>
                      </MenuItem>
                    )}
                    {visibleCardIds.length > 0 && (
                      <MassAddToListMenuItem
                        onClick={() => {
                          setIsMassListOpen((open) => !open);
                          setMenuAnchorEl(null);
                        }}
                      />
                    )}
                  </Menu>
                </>
              )}
            </Stack>
          )
        }
      />
      <SearchDescription forceView="cards" />

      {/* Mass Update Panel (set-level, when no goalId) */}
      {isOwnCollection && browseController.view === 'cards' && !selectedGoalId && (
        <MassUpdatePanel
          isOpen={isMassUpdateOpen}
          onSubmit={handleMassUpdateSubmit}
          onCancel={handleMassUpdateCancel}
          isLoading={isMassUpdateLoading}
        />
      )}

      {/* Mass Entry Panel (page-level, when goalId is selected) */}
      {isOwnCollection && browseController.view === 'cards' && selectedGoalId && (
        <>
          <MassEntryPanel
            isOpen={isMassEntryOpen}
            onSubmit={handleMassEntrySubmit}
            onCancel={handleMassEntryCancel}
            isLoading={isMassEntryLoading}
            cardCount={visibleCardIds.length}
          />
          {massEntryFormData && (
            <MassEntryConfirmDialog
              open={showMassEntryConfirmDialog}
              onConfirm={handleConfirmMassEntry}
              onCancel={handleCancelMassEntryConfirm}
              formData={massEntryFormData}
              cardCount={visibleCardIds.length}
              isLoading={isMassEntryLoading}
            />
          )}
        </>
      )}

      {/* Mass Update Location Panel (available in both contexts) */}
      {isOwnCollection && browseController.view === 'cards' && (
        <MassUpdateLocationPanel
          isOpen={isMassUpdateLocationOpen}
          spaceAbove={selectedGoalId ? isMassEntryOpen : isMassUpdateOpen}
          onSubmit={handleMassUpdateLocationSubmit}
          onCancel={handleMassUpdateLocationCancel}
          isLoading={isMassUpdateLocationLoading}
          cardCount={ownedVisibleCardIds.length}
        />
      )}

      {isOwnCollection && browseController.view === 'cards' && (
        <MassAddToListPanel
          isOpen={isMassListOpen && visibleCardIds.length > 0}
          spaceAbove={(selectedGoalId ? isMassEntryOpen : isMassUpdateOpen) || isMassUpdateLocationOpen}
          cardIds={visibleCardIds}
          onClose={() => setIsMassListOpen(false)}
        />
      )}

      {browseController.error ? (
        hasInvalidShareLink ? (
          <InvalidShareLinkBanner username={browseController.cardsProps?.username} />
        ) : browseController.error?.data?.error?.code === 'COLLECTION_PRIVATE' ? (
          <PrivacyErrorBanner username={browseController.cardsProps?.username} />
        ) : (
          <ErrorBanner type={browseController.view} />
        )
      ) : (
        <>
          {isCardGridView && (
            <CardGrid
              {...cardsProps}
              isOwnCollection={isOwnCollection}
              goalId={selectedGoalId ? selectedGoalId.toString() : undefined}
              hasLocations={hasLocations}
              emptyStateComponent={goalSubsetsEmptyState}
            />
          )}
          {isCardTableView && (
            <CardTable
              {...cardsProps}
              isOwnCollection={isOwnCollection}
              goalId={selectedGoalId ? selectedGoalId.toString() : undefined}
              hasLocations={hasLocations}
              emptyStateComponent={goalSubsetsEmptyState}
            />
          )}
        </>
      )}

      <Pagination {...browseController.paginationProps} position="bottom" hideContentTypeToggle={true} />

      {subsets.length > 0 && (
        <Box sx={{ mt: 4 }}>
          <Typography variant="h5" fontWeight="500" sx={{ mb: 3, color: (theme) => theme.palette.primary.main }}>
            Subsets
          </Typography>
          {subsets.map((subset) => (
            <SubsetSection
              key={subset.id}
              subset={subset}
              searchParams={cardSearchParams}
              isOwnCollection={isOwnCollection}
              userId={userId}
              goalId={selectedGoalId || undefined}
              autoExpand={autoExpandedSubsetIds.has(subset.id)}
              ref={(el) => {
                if (el) {
                  subsetRefs.current[subset.id] = el;
                }
              }}
              onRegisterToggle={(toggleFn) => {
                subsetToggleRefs.current[subset.id] = toggleFn;
              }}
            />
          ))}
        </Box>
      )}

      {/* Mass Update Confirm Dialog */}
      {massUpdateFormData && (
        <MassUpdateConfirmDialog
          open={showConfirmDialog}
          onConfirm={handleConfirmMassUpdate}
          onCancel={handleCancelConfirm}
          formData={massUpdateFormData}
          setName={set?.name}
          isLoading={isMassUpdateLoading}
        />
      )}
    </Box>
  );
};

function getMissingGoalCardCount(subset: any): number {
  const total = Number(subset?.cardCount);
  const owned = Number(subset?.uniquePrintingsCollectedInSet);
  if (!Number.isFinite(total) || !Number.isFinite(owned)) return 0;
  return Math.max(total - owned, 0);
}
