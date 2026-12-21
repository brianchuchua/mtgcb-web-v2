'use client';

import { Box } from '@mui/material';
import React, { useState } from 'react';
import { SearchDescription } from '@/components/browse/SearchDescription';
import { Pagination } from '@/components/pagination';
import SetDisplay, { SetDisplayProps } from '@/components/sets/SetDisplay';
import Breadcrumbs from '@/components/ui/breadcrumbs';
import { CardsProps } from '@/features/browse/types/browseController';
import { useBrowseController } from '@/features/browse/useBrowseController';
import { useQuickNavReset } from '@/features/browse/hooks/useQuickNavReset';
import { CardGrid, CardTable, ErrorBanner } from '@/features/browse/views';
import { cardIdsOnPage } from '@/features/lists/addToList';
import { AddAllToListButton, MassAddToListPanel } from '@/features/lists/components/MassAddToListPanel';
import { useIsLoggedIn } from '@/features/lists/useListsDisplay';

export default function BrowseClient() {
  const browseController = useBrowseController();

  // Reset browse form state when Quick Search or Jump to Set is used
  useQuickNavReset();

  const isCardGridView = browseController.view === 'cards' && browseController.viewMode === 'grid';
  const isCardTableView = browseController.view === 'cards' && browseController.viewMode === 'table';
  const isSetGridView = browseController.view === 'sets' && browseController.viewMode === 'grid';
  const isSetTableView = browseController.view === 'sets' && browseController.viewMode === 'table';

  const cardsProps = browseController.cardsProps as CardsProps;
  const setsProps = browseController.setsProps as SetDisplayProps;

  const isLoggedIn = useIsLoggedIn();
  const [isMassListOpen, setIsMassListOpen] = useState(false);
  const pageCardIds = browseController.view === 'cards' ? cardIdsOnPage(cardsProps?.items) : [];
  const showListsAction = isLoggedIn && pageCardIds.length > 0;

  return (
    <Box>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Browse' }]} />
      <Pagination
        {...browseController.paginationProps}
        additionalAction={
          showListsAction ? <AddAllToListButton onClick={() => setIsMassListOpen((open) => !open)} /> : undefined
        }
      />
      {isLoggedIn && (
        <MassAddToListPanel
          isOpen={isMassListOpen && showListsAction}
          cardIds={pageCardIds}
          onClose={() => setIsMassListOpen(false)}
        />
      )}
      <SearchDescription />

      {browseController.error ? (
        <ErrorBanner type={browseController.view} />
      ) : (
        <>
          {isCardGridView && <CardGrid {...cardsProps} />}
          {isCardTableView && <CardTable {...cardsProps} />}
          {isSetGridView && <SetDisplay {...setsProps} viewMode="grid" data-testid="sets-grid" />}
          {isSetTableView && <SetDisplay {...setsProps} viewMode="table" data-testid="sets-table" />}
        </>
      )}

      <Pagination {...browseController.paginationProps} position="bottom" />
    </Box>
  );
}
