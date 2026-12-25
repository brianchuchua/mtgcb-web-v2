import type { ListCardPrinting } from '@/api/lists/types';
import { MoneyFormatter, formatMoney } from '@/utils/money';

type Named = Pick<ListCardPrinting, 'setName' | 'collectorNumber'>;

// "Mystery Booster 2 #153". Two printings in one set differ only by their number.
export const printingName = (printing: Named | null | undefined): string => {
  if (!printing) return '';
  const set = printing.setName ?? 'Unknown set';
  return printing.collectorNumber ? `${set} #${printing.collectorNumber}` : set;
};

// The printing "Any printing" is priced and pictured as: the lowest regular price, and the
// lowest card id between equals, which is the API's rule (any_cheapest in the list query).
// Gold-bordered and oversized printings are passed over while a playable printing has a price
// (any_priced there), so a wishlist is not priced at a World Championship deck's copy.
export const cheapestPrinting = <T extends Pick<ListCardPrinting, 'cardId' | 'priceReg' | 'playable'>>(
  printings: T[],
): T | null => {
  const everyPriced = printings.filter((printing) => printing.priceReg !== null);
  const playable = everyPriced.filter((printing) => printing.playable !== false);
  const priced = playable.length > 0 ? playable : everyPriced;
  if (priced.length === 0) return null;
  return priced.reduce((best, printing) =>
    (printing.priceReg as number) < (best.priceReg as number) ||
    (printing.priceReg === best.priceReg && printing.cardId < best.cardId)
      ? printing
      : best,
  );
};

// A printing's price in the dropdown. One that only comes in foil says so.
export const printingPrice = (
  printing: Pick<ListCardPrinting, 'priceReg' | 'priceFoil'>,
  format: MoneyFormatter = formatMoney,
): string | null => {
  if (printing.priceReg !== null) return format(printing.priceReg);
  return printing.priceFoil !== null ? `${format(printing.priceFoil)} foil` : null;
};
