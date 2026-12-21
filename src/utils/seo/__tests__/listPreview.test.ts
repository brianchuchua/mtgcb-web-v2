import { isShareToken, listKindLabel, listPreviewStats, listPreviewText, toListPreview } from '../listPreview';

const visitor = (over: Record<string, unknown> = {}, summary: Record<string, unknown> = {}) => ({
  name: 'Old school wants',
  ownerUsername: 'Manath',
  type: 'wishlist',
  isGift: false,
  shareProgress: true,
  summary: {
    entryCount: 3,
    totalQuantity: 4,
    remainingQuantity: 3,
    percentage: 25,
    totalValue: 40,
    remainingValue: 30.5,
    ...summary,
  },
  entries: [
    { cardId: 10, printing: 'exact', cheapestCardId: null },
    { cardId: 20, printing: 'any', cheapestCardId: 25 },
    { cardId: 30, printing: 'any', cheapestCardId: null },
  ],
  ...over,
});

describe('isShareToken', () => {
  it('takes a 64 character hex token and nothing else', () => {
    expect(isShareToken('a'.repeat(64))).toBe(true);
    expect(isShareToken('A'.repeat(64))).toBe(false);
    expect(isShareToken('a'.repeat(63))).toBe(false);
    expect(isShareToken(`${'a'.repeat(63)}/`)).toBe(false);
    expect(isShareToken(null)).toBe(false);
  });
});

describe('toListPreview', () => {
  it('reads what a visitor is sent, and draws an any-printing card as its cheapest printing', () => {
    expect(toListPreview(visitor())).toEqual({
      name: 'Old school wants',
      ownerUsername: 'Manath',
      type: 'wishlist',
      isGift: false,
      entryCount: 3,
      totalQuantity: 4,
      remainingQuantity: 3,
      percentage: 25,
      totalValue: 40,
      remainingValue: 30.5,
      cardIds: [10, 25, 30],
    });
  });

  it('has no prices or progress when the owner does not share them', () => {
    const preview = toListPreview(visitor({ shareProgress: false }, { totalValue: null, remainingValue: null }));
    expect(preview).toMatchObject({ percentage: null, totalValue: null, remainingValue: null });
  });

  it('is null for anything that is not a list', () => {
    expect(toListPreview(null)).toBeNull();
    expect(toListPreview({})).toBeNull();
    expect(toListPreview({ name: '  ', ownerUsername: 'Manath' })).toBeNull();
    expect(toListPreview({ name: 'A list' })).toBeNull();
  });

  it('copes with a list that has no cards', () => {
    expect(toListPreview(visitor({ entries: undefined }, { entryCount: 0, totalQuantity: 0 }))).toMatchObject({ cardIds: [], entryCount: 0 });
  });
});

describe('what the preview says', () => {
  const preview = (over: Record<string, unknown> = {}, summary: Record<string, unknown> = {}) =>
    toListPreview(visitor(over, summary))!;

  it('names the kind, and a gift list before anything else', () => {
    expect(listKindLabel(preview())).toBe('Wishlist');
    expect(listKindLabel(preview({ isGift: true }))).toBe('Gift list');
    expect(listKindLabel(preview({ type: 'trade' }))).toBe('Trade List');
    expect(listKindLabel(preview({ type: 'plain' }))).toBe('List');
    expect(listKindLabel(preview({ type: 'something else' }))).toBe('List');
  });

  it('counts what a wishlist still wants, with its cost and progress', () => {
    expect(listPreviewStats(preview())).toEqual({
      countLabel: 'Still wanted',
      count: '3 cards',
      progress: { label: 'Acquired', value: '25%' },
      value: { label: 'Cost to buy', value: '$30.50' },
    });
  });

  it('says "1 card"', () => {
    expect(listPreviewStats(preview({}, { remainingQuantity: 1 })).count).toBe('1 card');
  });

  it('leaves out progress at nothing, on a gift list, and when it is not shared', () => {
    expect(listPreviewStats(preview({}, { percentage: 0 })).progress).toBeNull();
    expect(listPreviewStats(preview({ isGift: true })).progress).toBeNull();
    expect(listPreviewStats(preview({ shareProgress: false })).progress).toBeNull();
  });

  it('leaves out the value when prices are not shared or come to nothing', () => {
    expect(listPreviewStats(preview({}, { remainingValue: null })).value).toBeNull();
    expect(listPreviewStats(preview({}, { remainingValue: 0 })).value).toBeNull();
  });

  it('counts a trade list and a plain list in their own words', () => {
    expect(listPreviewStats(preview({ type: 'trade' }))).toMatchObject({
      countLabel: 'Up for trade',
      count: '3 cards',
      progress: null,
      value: { label: 'Trade value', value: '$30.50' },
    });
    expect(listPreviewStats(preview({ type: 'plain' }))).toMatchObject({
      countLabel: 'On this list',
      count: '4 cards',
      progress: null,
      value: { label: 'List value', value: '$40.00' },
    });
  });

  it('writes the title and description', () => {
    expect(listPreviewText(preview())).toEqual({
      title: "Old school wants - Manath's Wishlist",
      description: "Manath's wishlist on MTG Collection Builder. 3 cards still wanted.",
    });
    expect(listPreviewText(preview({ isGift: true })).description).toBe(
      "Manath's gift list on MTG Collection Builder. 3 cards still wanted.",
    );
    expect(listPreviewText(preview({ type: 'plain' })).description).toBe("Manath's list on MTG Collection Builder. 4 cards.");
    expect(listPreviewText(preview({ type: 'trade' })).description).toBe(
      "Manath's trade list on MTG Collection Builder. 3 cards up for trade.",
    );
  });
});
