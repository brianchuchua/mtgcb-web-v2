'use client';

import { Box, CircularProgress } from '@mui/material';
import { Suspense } from 'react';
import { ListsClient } from './ListsClient';
import { withAuth } from '@/components/auth/withAuth';

function ListsPage() {
  return (
    <Suspense
      fallback={
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      }
    >
      <ListsClient />
    </Suspense>
  );
}

export default withAuth(ListsPage);
