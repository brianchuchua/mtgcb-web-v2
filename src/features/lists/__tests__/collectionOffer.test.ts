import { collectionOffer, collectionOfferForMany } from '../collectionOffer';

const entry = (over: Record<string, unknown> = {}) => ({
  cardId: 7,
  name: 'Serra Angel',
  printing: 'exact' as const,
  quantityReg: 2,
  quantityFoil: 0,
  doneReg: 0,
  doneFoil: 0,
  ownedReg: 0,
  ownedFoil: 0,
  ...over,
});
const wishlist = { type: 'wishlist' as const, tracking: 'ticks' as const };
const trade = { type: 'trade' as const, tracking: 'ticks' as const };

describe('collectionOffer', () => {
  it('offers to add what a wishlist card was wanted as', () => {
    expect(collectionOffer(wishlist, entry({ quantityFoil: 1 }))).toEqual({
      cardId: 7,
      quantityReg: 2,
      quantityFoil: 1,
      message: 'Serra Angel checked as acquired.',
      button: 'Add 2 + 1 foil to my collection',
      done: 'Added 2 + 1 foil Serra Angel to your collection.',
    });
  });

  it('offers to take out what a trade list card was offered as', () => {
    expect(collectionOffer(trade, entry({ ownedReg: 5 }))).toMatchObject({
      quantityReg: -2,
      quantityFoil: -0,
      message: 'Serra Angel checked as traded.',
      button: 'Take 2 out of my collection',
      done: 'Took 2 Serra Angel out of your collection.',
    });
  });

  it('never takes out more than is in the collection', () => {
    expect(collectionOffer(trade, entry({ quantityFoil: 3, ownedReg: 1, ownedFoil: 2 }))).toMatchObject({
      quantityReg: -1,
      quantityFoil: -2,
      button: 'Take 1 + 2 foil out of my collection',
    });
    expect(collectionOffer(trade, entry())).toBeNull();
    expect(collectionOffer(trade, entry({ ownedReg: undefined, ownedFoil: undefined }))).toBeNull();
  });

  it('offers only the copies the check newly covers', () => {
    // Checked at 2, then raised to 3: one more copy, not three.
    expect(collectionOffer(wishlist, entry({ quantityReg: 3, doneReg: 2 }))).toMatchObject({
      quantityReg: 1,
      quantityFoil: 0,
      button: 'Add 1 to my collection',
    });
    expect(collectionOffer(trade, entry({ quantityReg: 3, doneReg: 2, ownedReg: 5 }))).toMatchObject({
      quantityReg: -1,
      button: 'Take 1 out of my collection',
    });
    expect(collectionOffer(wishlist, entry({ quantityReg: 1, quantityFoil: 2, doneReg: 1, doneFoil: 1 }))).toMatchObject({
      quantityReg: 0,
      quantityFoil: 1,
      button: 'Add 1 foil to my collection',
    });
  });

  it('offers nothing for an any-printing card, a plain list, or a wishlist that reads the collection', () => {
    expect(collectionOffer(wishlist, entry({ printing: 'any' }))).toBeNull();
    expect(collectionOffer(trade, entry({ printing: 'any', ownedReg: 4 }))).toBeNull();
    expect(collectionOffer({ type: 'plain', tracking: 'none' } as never, entry())).toBeNull();
    expect(collectionOffer({ type: 'wishlist', tracking: 'collection' }, entry())).toBeNull();
  });
});

describe('collectionOfferForMany', () => {
  it('reads as the one card does when only one was checked', () => {
    expect(collectionOfferForMany(wishlist, [entry()])).toEqual({
      cards: [{ cardId: 7, quantityReg: 2, quantityFoil: 0 }],
      message: 'Serra Angel checked as acquired.',
      button: 'Add 2 to my collection',
      done: 'Added 2 Serra Angel to your collection.',
    });
  });

  it('adds the copies of several cards up, and leaves out the ones with nothing to offer', () => {
    const offer = collectionOfferForMany(wishlist, [
      entry({ cardId: 1 }),
      entry({ cardId: 2, quantityReg: 1, quantityFoil: 1 }),
      entry({ cardId: 3, printing: 'any' }),
    ]);
    expect(offer).toEqual({
      cards: [
        { cardId: 1, quantityReg: 2, quantityFoil: 0 },
        { cardId: 2, quantityReg: 1, quantityFoil: 1 },
      ],
      message: '3 cards checked as acquired.',
      button: 'Add 4 cards to my collection',
      done: 'Added 4 cards to your collection.',
    });
  });

  it('takes several traded cards out, never more than are owned', () => {
    const offer = collectionOfferForMany(trade, [
      entry({ cardId: 1, ownedReg: 5 }),
      entry({ cardId: 2, quantityReg: 3, ownedReg: 1 }),
      entry({ cardId: 3 }),
    ]);
    expect(offer).toMatchObject({
      cards: [
        { cardId: 1, quantityReg: -2 },
        { cardId: 2, quantityReg: -1 },
      ],
      message: '3 cards checked as traded.',
      button: 'Take 3 cards out of my collection',
      done: 'Took 3 cards out of your collection.',
    });
  });

  it('is null when no card has anything to offer', () => {
    expect(collectionOfferForMany(trade, [entry(), entry({ cardId: 8 })])).toBeNull();
    expect(collectionOfferForMany(wishlist, [])).toBeNull();
  });
});
