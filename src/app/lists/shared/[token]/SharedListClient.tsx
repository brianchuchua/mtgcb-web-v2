'use client';

import { Box, CircularProgress, Paper, Typography } from '@mui/material';
import { useParams } from 'next/navigation';
import { useGetSharedListQuery } from '@/api/lists/listsApi';
import { useGiftMarkerId } from '@/features/lists/giftMarker';
import type { ListPriceType } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { usePriceType } from '@/contexts/DisplaySettingsContext';
import { apiErrorStatus } from '@/features/lists/apiErrorMessage';
import { VisitorListView } from '@/features/lists/components/VisitorListView';
import { useVisitorSort } from '@/features/lists/visitorSort';
import { useAuth } from '@/hooks/useAuth';

const SHARE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

// A list opened by its share link. No login needed. Its owner, when logged in, gets it as a
// preview: the same page, with nothing to mark.
export function SharedListClient() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';
  const isValidToken = SHARE_TOKEN_PATTERN.test(token);
  const [displayPriceType] = usePriceType();
  const priceType = displayPriceType.toLowerCase() as ListPriceType;
  // Set once this browser has marked a card on any gift list. It lets the page offer Undo on
  // this browser's own marks and on nobody else's.
  const marker = useGiftMarkerId();
  const { sort, setSort, sortBy, sortDirection } = useVisitorSort(`token:${token}`);
  const { data, isLoading, error } = useGetSharedListQuery(
    { token, priceType, marker, sortBy, sortDirection },
    { skip: !isValidToken },
  );
  const { user, isLoading: isAuthLoading } = useAuth();

  // Waits for the login check so the owner never gets a moment with the visitor's buttons.
  if (isLoading || (isValidToken && isAuthLoading)) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }
  if (data?.data) {
    const isOwner = user?.userId !== undefined && Number(user.userId) === data.data.userId;
    return (
      <VisitorListView list={data.data} shareToken={token} ownerPreview={isOwner} sort={sort} onSortChange={setSort} />
    );
  }
  if (error && apiErrorStatus(error) !== 404) {
    return (
      <Notice kind="error" data-testid="list-error">
        Could not load this list. Try again later.
      </Notice>
    );
  }
  return (
    <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="list-not-found">
      <Typography variant="h6" color="text.secondary" gutterBottom>
        This link does not work
      </Typography>
      <Typography variant="body2" color="text.secondary">
        The list may have been made private or its owner made a new link.
      </Typography>
    </Paper>
  );
}
