import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { fetchListPreview, listPreviewText } from './listPreview';

// The title, description and preview picture of a shared list's page. The picture's address
// carries the share token, as the collection's carries its share token.
export const listPageMetadata = async (which: { token: string }): Promise<Metadata> => {
  const host = (await headers()).get('host');
  let ogImageUrl: string | undefined;
  if (host) {
    const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
    const imageUrl = new URL(`${protocol}://${host}/api/og/list`);
    imageUrl.searchParams.set('token', which.token);
    if (process.env.NEXT_PUBLIC_IMAGE_CACHE_DATE) {
      imageUrl.searchParams.set('v', process.env.NEXT_PUBLIC_IMAGE_CACHE_DATE);
    }
    ogImageUrl = imageUrl.toString();
  }

  const list = await fetchListPreview(which);
  const text = list ? listPreviewText(list) : null;
  const title = text ? `${text.title} - MTG Collection Builder` : 'MTG Collection Builder';
  const description = text?.description ?? 'Track and manage your Magic: The Gathering collection!';

  return {
    // The lists layout titles the page "Lists" when nothing about the list may be said.
    ...(text && { title: { absolute: title } }),
    description,
    // A share link is for the people it was sent to, and no list page is worth indexing.
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: 'website',
      ...(ogImageUrl && { images: [{ url: ogImageUrl, width: 1200, height: 630, alt: text?.title ?? 'MTG Collection Builder' }] }),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      ...(ogImageUrl && { images: [ogImageUrl] }),
    },
  };
};
