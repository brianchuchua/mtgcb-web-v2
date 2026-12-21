import { Box, CircularProgress } from '@mui/material';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SharedListClient } from './SharedListClient';
import { listPageMetadata } from '@/utils/seo/listPageMetadata';
import { isShareToken } from '@/utils/seo/listPreview';

// The link preview of a shared list, for whoever the link is sent to.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return isShareToken(token) ? listPageMetadata({ token }) : {};
}

export default function SharedListPage() {
  return (
    <Suspense
      fallback={
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      }
    >
      <SharedListClient />
    </Suspense>
  );
}
