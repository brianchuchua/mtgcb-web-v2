/**
 * What a link preview may say about a list: read from the visitor endpoints, so it is exactly
 * what a logged-out visitor is sent. Used by the page's metadata and by /api/og/list.
 *
 * A private list, a missing one and a replaced share link all come back null.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_MTGCB_API_BASE_URL || '';
const CACHE_SECONDS = 3600;
const TIMEOUT_MS = 3000;

export type ListPreviewKind = 'plain' | 'wishlist' | 'trade';

export interface ListPreview {
  name: string;
  ownerUsername: string;
  type: ListPreviewKind;
  isGift: boolean;
  // Different cards on the list.
  entryCount: number;
  totalQuantity: number;
  remainingQuantity: number;
  // Null when the owner does not share progress.
  percentage: number | null;
  // Null when the owner does not share prices.
  totalValue: number | null;
  remainingValue: number | null;
  // The picture to draw for each card, in the order a visitor sees the list.
  cardIds: number[];
}

export const isShareToken = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export const fetchListPreview = async (which: { token: string }): Promise<ListPreview | null> => {
  const path = `/lists/shared/${which.token}`;
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return toListPreview((await response.json())?.data);
  } catch {
    return null;
  }
};

const numberOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export const toListPreview = (data: any): ListPreview | null => {
  if (!data || typeof data.name !== 'string' || !data.name.trim() || typeof data.ownerUsername !== 'string') return null;
  const summary = data.summary ?? {};
  const type: ListPreviewKind = data.type === 'wishlist' || data.type === 'trade' ? data.type : 'plain';
  const entries: any[] = Array.isArray(data.entries) ? data.entries : [];
  return {
    name: data.name,
    ownerUsername: data.ownerUsername,
    type,
    isGift: data.isGift === true,
    entryCount: numberOrNull(summary.entryCount) ?? entries.length,
    totalQuantity: numberOrNull(summary.totalQuantity) ?? 0,
    remainingQuantity: numberOrNull(summary.remainingQuantity) ?? 0,
    percentage: data.shareProgress === true ? numberOrNull(summary.percentage) : null,
    totalValue: numberOrNull(summary.totalValue),
    remainingValue: numberOrNull(summary.remainingValue),
    // An any-printing card is drawn as its cheapest printing, as on the list page.
    cardIds: entries
      .map((entry) => Number(entry?.printing === 'any' ? (entry?.cheapestCardId ?? entry?.cardId) : entry?.cardId))
      .filter((cardId) => Number.isInteger(cardId) && cardId > 0),
  };
};

// "Gift list", "Wishlist", "Trade list" or "List".
export const listKindLabel = (list: Pick<ListPreview, 'type' | 'isGift'>): string => {
  if (list.isGift) return 'Gift list';
  if (list.type === 'wishlist') return 'Wishlist';
  if (list.type === 'trade') return 'Trade List';
  return 'List';
};

const cards = (count: number): string => `${count} ${count === 1 ? 'card' : 'cards'}`;

const money = (value: number): string =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface ListPreviewStats {
  countLabel: string;
  count: string;
  progress: { label: string; value: string } | null;
  value: { label: string; value: string } | null;
}

// The numbers under the pictures. A wishlist counts what is still wanted; the others count what
// is on the list. Progress and prices are left out unless the owner shares them.
export const listPreviewStats = (list: ListPreview): ListPreviewStats => {
  const wishlist = list.type === 'wishlist';
  const count = wishlist ? list.remainingQuantity : list.type === 'trade' ? list.remainingQuantity : list.totalQuantity;
  const worth = wishlist || list.type === 'trade' ? list.remainingValue : list.totalValue;
  return {
    countLabel: wishlist ? 'Still wanted' : list.type === 'trade' ? 'Up for trade' : 'On this list',
    count: cards(count),
    progress:
      wishlist && !list.isGift && list.percentage !== null && list.percentage > 0
        ? { label: 'Acquired', value: `${Math.round(list.percentage)}%` }
        : null,
    value:
      worth !== null && worth > 0
        ? { label: wishlist ? 'Cost to buy' : list.type === 'trade' ? 'Trade value' : 'List value', value: money(worth) }
        : null,
  };
};

// The page title and description for a list a visitor may see.
export const listPreviewText = (list: ListPreview): { title: string; description: string } => {
  const kind = listKindLabel(list);
  const stats = listPreviewStats(list);
  const count = list.type === 'plain' ? cards(list.totalQuantity) : `${stats.count} ${stats.countLabel.toLowerCase()}`;
  return {
    title: `${list.name} - ${list.ownerUsername}'s ${kind}`,
    description: list.isGift
      ? `${list.ownerUsername}'s gift list on MTG Collection Builder. ${count}.`
      : `${list.ownerUsername}'s ${kind.toLowerCase()} on MTG Collection Builder. ${count}.`,
  };
};
