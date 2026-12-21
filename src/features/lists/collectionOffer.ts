import type { ListEntry, ListSettings } from '@/api/lists/types';
import { cardCount, quantityText } from '@/features/lists/listText';

// What checking a card off offers to do to the collection. A wishlist checked off by hand
// offers to add the copies just acquired; a trade list offers to take out the copies traded.
export interface CollectionOffer {
  cardId: number;
  // Signed: what is sent to the collection in increment mode.
  quantityReg: number;
  quantityFoil: number;
  message: string;
  button: string;
  done: string;
}

type OfferList = Pick<ListSettings, 'type' | 'tracking'>;
type OfferEntry = Pick<
  ListEntry,
  'cardId' | 'name' | 'printing' | 'quantityReg' | 'quantityFoil' | 'doneReg' | 'doneFoil' | 'ownedReg' | 'ownedFoil'
>;

// `entry` is the card as it was before the check. Only the copies this check newly covers are
// offered: a card checked at 2, raised to 3 and checked again has one new copy, not three.
// Null when there is nothing to offer: a plain list, a wishlist that reads the collection
// already, an any-printing card (which printing was it?), or a trade with no copies to take out.
export const collectionOffer = (list: OfferList, entry: OfferEntry): CollectionOffer | null => {
  if (entry.printing === 'any') return null;
  const newReg = Math.max(0, entry.quantityReg - (entry.doneReg ?? 0));
  const newFoil = Math.max(0, entry.quantityFoil - (entry.doneFoil ?? 0));

  if (list.type === 'wishlist' && list.tracking === 'ticks') {
    if (newReg + newFoil <= 0) return null;
    const amount = quantityText(newReg, newFoil);
    return {
      cardId: entry.cardId,
      quantityReg: newReg,
      quantityFoil: newFoil,
      message: `${entry.name} checked as acquired.`,
      button: `Add ${amount} to my collection`,
      done: `Added ${amount} ${entry.name} to your collection.`,
    };
  }

  if (list.type === 'trade') {
    // Never more than is there: the collection cannot go below none.
    const regular = Math.min(newReg, entry.ownedReg ?? 0);
    const foil = Math.min(newFoil, entry.ownedFoil ?? 0);
    if (regular + foil <= 0) return null;
    const amount = quantityText(regular, foil);
    return {
      cardId: entry.cardId,
      quantityReg: -regular,
      quantityFoil: -foil,
      message: `${entry.name} checked as traded.`,
      button: `Take ${amount} out of my collection`,
      done: `Took ${amount} ${entry.name} out of your collection.`,
    };
  }

  return null;
};

// What is sent to the collection, and said, for one card or for several checked off together.
export interface CollectionOfferBatch {
  cards: { cardId: number; quantityReg: number; quantityFoil: number }[];
  message: string;
  button: string;
  done: string;
}

// The offer for cards checked off together from the Select bar. `entries` are the cards as
// they were before the check. Cards with nothing to offer are left out; one card reads as it
// does from its own checkbox.
export const collectionOfferForMany = (list: OfferList, entries: OfferEntry[]): CollectionOfferBatch | null => {
  const offers = entries.map((entry) => collectionOffer(list, entry)).filter((offer): offer is CollectionOffer => offer !== null);
  if (offers.length === 0) return null;
  const cards = offers.map(({ cardId, quantityReg, quantityFoil }) => ({ cardId, quantityReg, quantityFoil }));
  if (entries.length === 1) {
    const [{ message, button, done }] = offers;
    return { cards, message, button, done };
  }

  const copies = cardCount(offers.reduce((sum, offer) => sum + Math.abs(offer.quantityReg) + Math.abs(offer.quantityFoil), 0));
  const trade = list.type === 'trade';
  return {
    cards,
    message: `${cardCount(entries.length)} checked as ${trade ? 'traded' : 'acquired'}.`,
    button: trade ? `Take ${copies} out of my collection` : `Add ${copies} to my collection`,
    done: trade ? `Took ${copies} out of your collection.` : `Added ${copies} to your collection.`,
  };
};
