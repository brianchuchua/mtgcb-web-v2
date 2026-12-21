'use client';

import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Box, Link, Typography } from '@mui/material';
import NextLink from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { Pagination } from '@/components/pagination';
import SetIcon from '@/components/sets/SetIcon';
import { CardsProps } from '@/features/browse/types/browseController';
import { useIndependentBrowseController } from '@/features/browse/useIndependentBrowseController';
import { CardGrid, CardTable, ErrorBanner } from '@/features/browse/views';
import capitalize from '@/utils/capitalize';
import { formatReleaseDate } from '@/utils/releaseDate';
import pluralize from '@/utils/pluralize';
import { useGetSetsQuery } from '@/api/browse/browseApi';
import { useGetLocationHierarchyQuery } from '@/api/locations/locationsApi';
import { CollectionProgressBar } from '@/components/collections/CollectionProgressBar';
import { useSetPriceType } from '@/hooks/useSetPriceType';
import { getCollectionSetUrl } from '@/utils/collectionUrls';

interface SubsetSectionProps {
  subset: any;
  searchParams: any;
  onRegisterToggle?: (toggleFn: () => void) => void;
  isOwnCollection?: boolean;
  userId?: number;
  goalId?: number;
  /** Expand automatically, e.g. when the main set list is empty but this subset still has cards for the filter */
  autoExpand?: boolean;
}

export default React.forwardRef<HTMLDivElement, SubsetSectionProps>(function SubsetSection(
  { subset, searchParams, onRegisterToggle, isOwnCollection = false, userId, goalId, autoExpand = false },
  ref,
) {
  const [isActive, setIsActive] = useState(autoExpand);

  useEffect(() => {
    if (autoExpand) setIsActive(true);
  }, [autoExpand]);
  const setPriceType = useSetPriceType();

  // Fetch user locations for the "Add card to location" button
  const { data: locationsResponse } = useGetLocationHierarchyQuery(undefined, {
    skip: !isOwnCollection,
  });
  const hasLocations = (locationsResponse?.data || []).length > 0;

  // Use independent controller that doesn't interfere with main set
  const browseController = useIndependentBrowseController({
    setId: subset.id,
    enabled: isActive,
    searchParams: searchParams,
    userId: userId,
    goalId: goalId,
  });

  // Fetch collection data for the subset when expanded and userId is provided
  const { data: subsetCollectionData } = useGetSetsQuery(
    {
      limit: 1,
      slug: subset.slug,
      userId: userId,
      priceType: setPriceType,
      goalId: goalId,
    },
    {
      skip: !isActive || !userId,
    },
  );

  const subsetWithCollectionData = subsetCollectionData?.data?.sets?.[0];

  const handleToggleSubset = useCallback(() => {
    setIsActive(!isActive);
  }, [isActive]);

  const handleLinkClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent the toggle from firing
  }, []);

  // Register the toggle function with parent on mount
  useEffect(() => {
    if (onRegisterToggle) {
      onRegisterToggle(() => {
        if (!isActive) {
          setIsActive(true);
        }
      });
    }
  }, [onRegisterToggle, isActive]);

  const formatSetCategoryAndType = (set: any) => {
    const category = set.category ? capitalize(set.category) : null;
    const type = set.setType ? capitalize(set.setType) : null;

    if (category && type) return `${category} Set - ${type}`;
    if (category) return `${category} Set`;
    if (type) return type;
    return 'Special Set';
  };

  const goalCounts = getGoalCounts(subset, goalId, userId);
  const isCardGridView = isActive && browseController.view === 'cards' && browseController.viewMode === 'grid';
  const isCardTableView = isActive && browseController.view === 'cards' && browseController.viewMode === 'table';
  const cardsProps = browseController.cardsProps as CardsProps;

  return (
    <Box ref={ref} sx={{ mb: 1, borderRadius: 2, overflow: 'hidden' }}>
      <Box
        sx={{
          p: 2,
          mb: 1,
          backgroundColor: '#22262c',
          cursor: 'pointer',
          '&:hover': {
            backgroundColor: 'action.hover',
          },
        }}
        onClick={handleToggleSubset}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {subset.code && (
            <Link
              component={NextLink}
              href={userId ? getCollectionSetUrl(userId, subset.slug, goalId) : `/browse/sets/${subset.slug}`}
              onClick={handleLinkClick}
              sx={{
                display: 'flex',
                '&:hover': {
                  opacity: 0.8,
                },
                textDecoration: 'none',
              }}
            >
              <SetIcon code={subset.code} size="2x" fixedWidth />
            </Link>
          )}
          <Box sx={{ flex: 1 }}>
            <Typography fontWeight="500">
              <Link
                component={NextLink}
                href={userId ? getCollectionSetUrl(userId, subset.slug, goalId) : `/browse/sets/${subset.slug}`}
                onClick={handleLinkClick}
                sx={{
                  textDecoration: 'none',
                  color: 'inherit',
                  display: 'inline',
                  '&:hover': {
                    textDecoration: 'underline',
                    textDecorationColor: 'primary.main',
                    color: 'primary.main',
                  },
                }}
              >
                {subset.name}
              </Link>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {formatSetCategoryAndType(subset)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {subset.releasedAt && formatReleaseDate(subset.releasedAt)} •{' '}
              {goalCounts
                ? `${goalCounts.owned}/${goalCounts.total} collected for goal`
                : subset.cardCount
                  ? `${subset.cardCount} ${pluralize(subset.cardCount, 'card')}`
                  : 'N/A'}
              {goalCounts && goalCounts.missing > 0 && (
                <Box component="span" sx={{ color: 'warning.main' }}>
                  {' '}• {goalCounts.missing} missing
                </Box>
              )}
            </Typography>
          </Box>
          {isActive ? <ExpandLessIcon color="primary" /> : <ExpandMoreIcon color="primary" />}
        </Box>
      </Box>

      {isActive && (
        <Box>
          {/* Header for Subset */}
          {userId && subsetWithCollectionData ? (
            // Collection view header with stats
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                mb: 3,
                mt: 2,
              }}
            >
              <Link
                component={NextLink}
                href={userId ? getCollectionSetUrl(userId, subsetWithCollectionData.slug, goalId) : `/browse/sets/${subsetWithCollectionData.slug}`}
                sx={(theme) => ({
                  textDecoration: 'none',
                  color: 'inherit',
                  '&:hover': {
                    textDecoration: 'underline',
                    textDecorationColor: theme.palette.primary.main,
                  },
                })}
              >
                <Typography variant="h5" fontWeight="500" sx={{ color: 'primary.main', mb: 1 }}>
                  {subsetWithCollectionData.name}
                </Typography>
              </Link>
              
              {subsetWithCollectionData.code && (
                <Box sx={{ mb: 2 }}>
                  <SetIcon code={subsetWithCollectionData.code} size="3x" fixedWidth />
                </Box>
              )}
              
              {subsetWithCollectionData.uniquePrintingsCollectedInSet !== undefined && (
                <>
                  <Typography variant="h6" color="text.secondary" sx={{ mb: 0 }}>
                    {subsetWithCollectionData.uniquePrintingsCollectedInSet}/{subsetWithCollectionData.cardCount || 0}
                  </Typography>

                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                    ({subsetWithCollectionData.totalCardsCollectedInSet || 0} total {pluralize(subsetWithCollectionData.totalCardsCollectedInSet || 0, 'card')} collected)
                  </Typography>

                  <Typography variant="h6" color="text.secondary" sx={{}}>
                    Set value: $
                    {(subsetWithCollectionData.totalValue || 0).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </Typography>

                  <Box sx={{ mt: 1, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <CollectionProgressBar
                      percentage={subsetWithCollectionData.percentageCollected || 0}
                      height={24}
                      showLabel={true}
                      labelFormat="long"
                      maxWidth="400px"
                    />
                  </Box>
                </>
              )}
            </Box>
          ) : (
            // Browse view header (non-collection)
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                mb: 3,
                mt: 2,
              }}
            >
              <Link
                component={NextLink}
                href={userId ? getCollectionSetUrl(userId, subset.slug, goalId) : `/browse/sets/${subset.slug}`}
                sx={(theme) => ({
                  textDecoration: 'none',
                  color: 'inherit',
                  '&:hover': {
                    textDecoration: 'underline',
                    textDecorationColor: theme.palette.primary.main,
                  },
                })}
              >
                <Typography variant="h5" fontWeight="500" sx={{ color: 'primary.main', mb: 1 }}>
                  {subset.name}
                </Typography>
              </Link>
              
              <Typography variant="body1" color="text.secondary">
                {formatSetCategoryAndType(subset)}
              </Typography>
              
              <Typography variant="body1" color="text.secondary">
                {subset.releasedAt && formatReleaseDate(subset.releasedAt)}
              </Typography>
              
              {subset.code && (
                <Box sx={{ my: 1 }}>
                  <SetIcon code={subset.code} size="3x" fixedWidth />
                </Box>
              )}
              
              <Typography variant="body1" color="text.secondary">
                {subset.cardCount ? `${subset.cardCount} ${pluralize(subset.cardCount, 'card')}` : 'N/A'}
              </Typography>
            </Box>
          )}

          <Pagination {...browseController.paginationProps} hideContentTypeToggle={true} printTitle={subset.name} />

          {browseController.error ? (
            <ErrorBanner type={browseController.view} />
          ) : (
            <>
              {isCardGridView && <CardGrid {...cardsProps} isOwnCollection={isOwnCollection} goalId={goalId ? goalId.toString() : undefined} hasLocations={hasLocations} />}
              {isCardTableView && <CardTable {...cardsProps} isOwnCollection={isOwnCollection} goalId={goalId ? goalId.toString() : undefined} hasLocations={hasLocations} />}
            </>
          )}

          <Pagination {...browseController.paginationProps} position="bottom" hideContentTypeToggle={true} />
        </Box>
      )}
    </Box>
  );
});

// With a goal attached, the sets search returns goal-scoped counts per subset:
// cardCount is the number of goal names in the subset and uniquePrintingsCollectedInSet
// is how many of those the user owns (any printing when the goal allows it).
function getGoalCounts(subset: any, goalId?: number, userId?: number) {
  if (!goalId || !userId) return null;
  const total = Number(subset?.cardCount);
  const owned = Number(subset?.uniquePrintingsCollectedInSet);
  if (!Number.isFinite(total) || !Number.isFinite(owned)) return null;
  return { total, owned, missing: Math.max(total - owned, 0) };
}
