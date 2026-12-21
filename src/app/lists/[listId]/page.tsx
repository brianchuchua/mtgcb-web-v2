import { Box, CircularProgress } from '@mui/material';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListDetailClient } from './ListDetailClient';

// The owner's page. It says nothing about the list in its tags: a list is shown to other people
// only by its share link, and that page (/lists/shared/[token]) has the preview.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Not behind withAuth: anyone who is not the owner is told the list was not found.
export default function ListPage() {
  return (
    <Suspense
      fallback={
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      }
    >
      <ListDetailClient />
    </Suspense>
  );
}
