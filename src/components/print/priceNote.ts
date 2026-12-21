// A price on paper that is not the price type chosen has an asterisk, and the sheet's small
// print says why. On screen the same price has an info button (2026-12-20).
export const PRINT_STAR = '*';

export const printStarNote = (priceTypeLabel: string): string =>
  `${PRINT_STAR} No ${priceTypeLabel.toLowerCase()} price. Another price type is shown.`;

// The small print under a priced sheet: the asterisk's sentence when a price has one, then the
// disclaimer.
export const printPriceFootnote = (disclaimer: string, priceTypeLabel: string | null | undefined, starred: boolean): string =>
  starred && priceTypeLabel ? `${printStarNote(priceTypeLabel)} ${disclaimer}` : disclaimer;
