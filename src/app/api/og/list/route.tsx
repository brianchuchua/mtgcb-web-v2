import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { OG_IMAGE_HEADERS } from '../cacheHeaders';
import { type ListPreview, fetchListPreview, isShareToken, listKindLabel, listPreviewStats } from '@/utils/seo/listPreview';

export const runtime = 'edge';

const LOGO = 'https://r2.mtgcollectionbuilder.com/images/mtgcb-logo.png';
// How many card pictures the preview draws. One slot goes to "+N more" when there are more.
const PICTURES = 6;
const CARD_WIDTH = 158;
const CARD_HEIGHT = 220;

const cardImage = (cardId: number) =>
  `https://r2.mtgcollectionbuilder.com/cards/images/normal/${cardId}.jpg?v=${process.env.NEXT_PUBLIC_IMAGE_CACHE_DATE || '20241220'}`;

// The link preview for a list shared by link, found by the link's token. It
// draws only what a visitor is sent, so prices and progress appear only where the owner shares
// them. A gift list's bought marks are never drawn.
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    if (!token) {
      return new Response('Missing token', { status: 400 });
    }
    if (!isShareToken(token)) {
      return new Response('Invalid token', { status: 400 });
    }

    const list = await fetchListPreview({ token });

    return new ImageResponse(list ? <ListImage list={list} /> : <PrivateImage />, {
      width: 1200,
      height: 630,
      headers: OG_IMAGE_HEADERS,
    });
  } catch (error) {
    return new Response(`Failed to generate image: ${(error as Error).message}`, { status: 500 });
  }
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      height: '100%',
      background: 'linear-gradient(135deg, #050a30 0%, #2e0845 100%)',
      padding: 60,
      fontFamily: 'system-ui, -apple-system, sans-serif',
      position: 'relative',
    }}
  >
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: '200px',
        background: 'linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.3))',
      }}
    />
    {children}
  </div>
);

const Header = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 30 }}>
    <img src={LOGO} alt="MTG Collection Builder" width={120} height={120} style={{ objectFit: 'contain' }} />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 0 }}>
      <div
        style={{
          display: 'block',
          fontSize: 60,
          fontWeight: 700,
          color: '#ffffff',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: 'block',
          fontSize: 32,
          color: '#999999',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: '100%',
        }}
      >
        {subtitle}
      </div>
    </div>
  </div>
);

const ListImage = ({ list }: { list: ListPreview }) => {
  const stats = listPreviewStats(list);
  const hidden = list.cardIds.length > PICTURES ? list.cardIds.length - (PICTURES - 1) : 0;
  const pictures = hidden > 0 ? list.cardIds.slice(0, PICTURES - 1) : list.cardIds;

  return (
    <Frame>
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', position: 'relative' }}>
        <Header title={list.name} subtitle={`${listKindLabel(list)} by ${list.ownerUsername} on MTG CB`} />

        <div style={{ display: 'flex', flex: 1, alignItems: 'center', gap: 22 }}>
          {pictures.map((cardId) => (
            <img
              key={cardId}
              src={cardImage(cardId)}
              alt=""
              width={CARD_WIDTH}
              height={CARD_HEIGHT}
              style={{ borderRadius: 8, boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)' }}
            />
          ))}
          {hidden > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
                borderRadius: 8,
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
                border: '2px solid rgba(255, 255, 255, 0.12)',
              }}
            >
              <div style={{ display: 'flex', fontSize: 44, fontWeight: 700, color: '#ffffff' }}>+{hidden}</div>
              <div style={{ display: 'flex', fontSize: 24, color: '#999999' }}>more</div>
            </div>
          )}
          {pictures.length === 0 && (
            <div style={{ display: 'flex', fontSize: 34, color: '#999999' }}>No cards on this list yet</div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Stat label={stats.countLabel} value={stats.count} color="#ffffff" />
          {stats.progress && <Stat label={stats.progress.label} value={stats.progress.value} color="#42a5f5" centered />}
          {stats.value && <Stat label={stats.value.label} value={stats.value.value} color="#ff9800" right />}
        </div>
      </div>
    </Frame>
  );
};

interface StatProps {
  label: string;
  value: string;
  color: string;
  right?: boolean;
  centered?: boolean;
}

const Stat = ({ label, value, color, right, centered }: StatProps) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      alignItems: right ? 'flex-end' : centered ? 'center' : 'flex-start',
    }}
  >
    <div style={{ display: 'flex', fontSize: 22, color: '#999999', textTransform: 'uppercase', letterSpacing: '2px' }}>
      {label}
    </div>
    <div style={{ display: 'flex', fontSize: 56, fontWeight: 700, color }}>{value}</div>
  </div>
);

// A private list, a list that is gone, or a link that was replaced: nothing about it is drawn.
const PrivateImage = () => (
  <Frame>
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column', gap: 30, position: 'relative' }}>
      <Header title="Private List" subtitle="on MTG Collection Builder" />
      <div style={{ display: 'flex', flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 60,
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            borderRadius: 20,
            border: '2px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <svg width="80" height="80" viewBox="0 0 24 24" fill="none" style={{ marginBottom: 30 }}>
            <path
              d="M12 2C9.243 2 7 4.243 7 7v3H6a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2v-8a2 2 0 00-2-2h-1V7c0-2.757-2.243-5-5-5zM9 7c0-1.654 1.346-3 3-3s3 1.346 3 3v3H9V7zm4 10.723V19a1 1 0 11-2 0v-1.277a2 2 0 112 0z"
              fill="#666666"
            />
          </svg>
          <div style={{ display: 'flex', fontSize: 36, color: '#999999' }}>This list is not publicly visible</div>
        </div>
      </div>
    </div>
  </Frame>
);
