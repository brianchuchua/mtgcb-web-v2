import type { ListDetail, ListEntry } from '@/api/lists/types';
import type { CardItemProps } from '@/components/cards/CardItem';
import {
  boughtFoil,
  boughtReg,
  haveQuantity,
  isEntryDone,
  remainingFoil,
  remainingQuantity,
  remainingReg,
  showsOwned,
  totalQuantity,
} from '@/features/lists/listMath';
import { LIST_TYPE_INFO, entryName, finishText, quantityText, quantityWord } from '@/features/lists/listText';
import { generateCardSlug, generateCardUrl } from '@/utils/cards/generateCardSlug';

type TileList = Pick<ListDetail, 'type' | 'tracking'>;

// Where a card stands on its list, in a word or two: "Want 2", "1 of 4", "Got", "4 on list".
// A plain list says "on list" so the number is not taken for how many are owned.
export const tileLabel = (list: TileList, entry: ListEntry, visitor = false): string => {
  const total = totalQuantity(entry);
  const onList = `${total} on list`;
  if (list.tracking === 'off') return list.type === 'plain' ? onList : `x${total}`;
  if (isEntryDone(list, entry)) return LIST_TYPE_INFO[list.type].tick;
  if (list.type === 'plain') return onList;
  return `${quantityWord(list.type, visitor)} ${remainingQuantity(entry)}`;
};

// The owner's label is how many are on the list, finish included ("Want 1 + 1 foil"), because it
// is the button that opens the card's panel. Each number after it carries its noun: "have" for
// what was checked off by hand, "Own" for the collection on a list that counts it. A finished
// card keeps its word ("Acquired").
// The amount alone, for a tile whose status has its own button: "Want 2" whether or not the
// card is acquired, so the tile never says "Acquired" twice (Brian, 2026-12-18).
export const amountLabel = (list: TileList, entry: ListEntry): string => {
  // Not done: the usual label, which also says how many of a partly checked card there are.
  if (!isEntryDone(list, entry)) return ownerLabel(list, entry);
  const amount = quantityText(entry.quantityReg, entry.quantityFoil);
  const onList = list.type === 'plain' ? `${amount} on list` : `${LIST_TYPE_INFO[list.type].quantity} ${amount}`;
  return showsOwned(list) ? `${onList} · Own ${quantityText(entry.ownedReg ?? 0, entry.ownedFoil ?? 0)}` : onList;
};

export const ownerLabel = (list: TileList, entry: ListEntry): string => {
  if (isEntryDone(list, entry)) return tileLabel(list, entry);
  const amount = quantityText(entry.quantityReg, entry.quantityFoil);
  const onList = list.type === 'plain' ? `${amount} on list` : `${LIST_TYPE_INFO[list.type].quantity} ${amount}`;
  if (showsOwned(list)) return `${onList} · Own ${quantityText(entry.ownedReg ?? 0, entry.ownedFoil ?? 0)}`;
  const have = list.tracking === 'ticks' ? haveQuantity(entry) : 0;
  return have > 0 ? `${onList} · have ${have}` : onList;
};

// The API has already picked the price for the chosen price type (and fallen back when that one
// is missing). A foil price goes under every type. A regular price goes under the type it came
// from, so the tile's own info button says when that is not the type chosen, as on Browse.
const everyType = (price: number | null) =>
  price ? { market: price, low: price, average: price, high: price } : null;

// Only the finishes on the list are priced: a card wanted in foil shows its foil price alone.
export const tilePrices = (
  entry: Pick<ListEntry, 'quantityReg' | 'quantityFoil' | 'priceReg' | 'priceFoil' | 'priceRegType'>,
): NonNullable<CardItemProps['prices']> => ({
  normal:
    entry.quantityReg > 0
      ? entry.priceReg && entry.priceRegType
        ? { [entry.priceRegType]: entry.priceReg }
        : everyType(entry.priceReg)
      : null,
  foil: entry.quantityFoil > 0 ? everyType(entry.priceFoil) : null,
});

// Where a card's name and picture lead. The owner goes to the card in their own collection, as
// from their collection pages. Anyone else, the owner's share link preview included, goes to Browse.
export const entryCardUrl = (
  list: Pick<ListDetail, 'viewer' | 'userId'> | undefined,
  entry: Pick<ListEntry, 'cardId' | 'name' | 'pureName' | 'printing' | 'cheapestCardId'>,
): string => {
  const cardName = entry.pureName || entry.name;
  // The printing in the picture: an any-printing card opens its cheapest printing.
  const cardId = entryImageId(entry);
  return list?.viewer === 'owner' && list.userId
    ? `/collections/${list.userId}/cards/${generateCardSlug(cardName)}/${cardId}`
    : generateCardUrl(cardName, cardId);
};

// Which printing's picture a card on a list shows. An any-printing card shows its cheapest
// printing, the one its price and the Buy button mean, not whichever printing it was added as.
export const entryImageId = (entry: Pick<ListEntry, 'cardId' | 'printing' | 'cheapestCardId'>): string =>
  String(entry.printing === 'any' && entry.cheapestCardId ? entry.cheapestCardId : entry.cardId);

// A list entry as the card tile Browse draws. Collection quantities are left out on purpose: the
// numbers on a list are the list's own.
export const tileCard = (entry: ListEntry, list?: Pick<ListDetail, 'viewer' | 'userId'>): CardItemProps => {
  const anyPrinting = entry.printing === 'any';
  return {
    id: String(entry.cardId),
    imageId: entryImageId(entry),
    name: entryName(entry),
    href: entryCardUrl(list, entry),
    setName: entry.setName ?? undefined,
    setSlug: entry.setSlug ?? undefined,
    setCode: entry.setCode ?? undefined,
    collectorNumber: entry.collectorNumber ?? undefined,
    rarity: entry.rarity ?? undefined,
    setLabel: anyPrinting ? 'Any printing' : undefined,
    // An any-printing card is bought as its cheapest printing, the way the Buy button sends it.
    tcgplayerId: (anyPrinting ? entry.cheapestTcgplayerId : entry.tcgplayerId) ?? undefined,
    prices: tilePrices(entry),
    cardKingdomUrl: entry.cardKingdomUrl,
    cardKingdomFoilUrl: entry.cardKingdomFoilUrl,
    journeysEndUrl: entry.journeysEndUrl,
    journeysEndFoilUrl: entry.journeysEndFoilUrl,
    canBeFoil: entry.canBeFoil,
    canBeNonFoil: entry.canBeNonFoil,
    backScryfallId: entry.backScryfallId,
  };
};

// A visitor's tile says what the table's row says: the copies still left with the finish named
// ("Wants 2 regular"), or what was bought on a tile under "Already bought".
export const visitorTileLabel = (
  list: TileList & Pick<ListDetail, 'isGift'>,
  entry: ListEntry,
  boughtSection = false,
): string => {
  if (list.type === 'trade') {
    return `${quantityWord('trade', true)} ${finishText(entry.quantityReg - entry.haveReg, entry.quantityFoil - entry.haveFoil)}`;
  }
  if (boughtSection && list.isGift) return `Bought ${finishText(boughtReg(entry), boughtFoil(entry))}`;
  const leftReg = Math.max(0, remainingReg(entry) - (list.isGift ? boughtReg(entry) : 0));
  const leftFoil = Math.max(0, remainingFoil(entry) - (list.isGift ? boughtFoil(entry) : 0));
  if (leftReg + leftFoil === 0) return tileLabel(list, entry, true);
  const amount = finishText(leftReg, leftFoil);
  return list.type === 'plain' ? `${amount} on list` : `${quantityWord(list.type, true)} ${amount}`;
};
