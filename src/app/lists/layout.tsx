import type { Metadata } from 'next';
import { ReactNode } from 'react';
import { SITE_NAME } from '@/utils/seo/pageMetadata';

// A plain title here would drop the root template for the list pages below.
export const metadata: Metadata = {
  title: { absolute: `Lists - ${SITE_NAME}`, template: `%s - ${SITE_NAME}` },
};

export default function ListsLayout({ children }: { children: ReactNode }) {
  return children;
}
