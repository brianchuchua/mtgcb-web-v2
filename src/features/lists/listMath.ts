import type { ListEntry, ListSettings, ListWithSummary } from '@/api/lists/types';

type Quantities = Pick<ListEntry, 'quantityReg' | 'quantityFoil' | 'haveReg' | 'haveFoil'>;
type Marks = Pick<ListEntry, 'boughtReg' | 'boughtFoil'>;

export const totalQuantity = (entry: Pick<ListEntry, 'quantityReg' | 'quantityFoil'>): number =>
  entry.quantityReg + entry.quantityFoil;

export const haveQuantity = (entry: Pick<ListEntry, 'haveReg' | 'haveFoil'>): number => entry.haveReg + entry.haveFoil;

export const remainingReg = (entry: Quantities): number => Math.max(0, entry.quantityReg - entry.haveReg);
export const remainingFoil = (entry: Quantities): number => Math.max(0, entry.quantityFoil - entry.haveFoil);
export const remainingQuantity = (entry: Quantities): number => remainingReg(entry) + remainingFoil(entry);

// A mark only counts against copies that are still wanted.
export const boughtReg = (entry: Quantities & Marks): number => Math.min(entry.boughtReg ?? 0, remainingReg(entry));
export const boughtFoil = (entry: Quantities & Marks): number => Math.min(entry.boughtFoil ?? 0, remainingFoil(entry));
export const boughtQuantity = (entry: Quantities & Marks): number => boughtReg(entry) + boughtFoil(entry);

// How many of the marks on a card this browser made. Never more than are marked.
export const myBought = (
  entry: Pick<ListEntry, 'boughtReg' | 'boughtFoil' | 'myBoughtReg' | 'myBoughtFoil'>,
): { regular: number; foil: number } => ({
  regular: Math.max(0, Math.min(entry.myBoughtReg ?? 0, entry.boughtReg ?? 0)),
  foil: Math.max(0, Math.min(entry.myBoughtFoil ?? 0, entry.boughtFoil ?? 0)),
});

export const isTracked = (list: Pick<ListSettings, 'tracking'>): boolean => list.tracking !== 'off';

// A list that counts what the owner holds: one set to read the collection, and any trade list.
export const showsOwned = (list: Pick<ListSettings, 'type' | 'tracking'>): boolean =>
  list.tracking === 'collection' || list.type === 'trade';

// A card's panel has the collection's own boxes on every list, a plain list included
// (Brian, 2026-12-20: clear enough, and useful). It used to read the count only on a plain
// list. Kept as a function so the panel and the dialog ask the same question.
export const panelEditsOwned = (_list: Pick<ListSettings, 'type'>): boolean => true;

export const isEntryDone = (list: Pick<ListSettings, 'tracking'>, entry: Quantities): boolean =>
  isTracked(list) && remainingQuantity(entry) === 0;

// On a trade list: how many more copies are offered than the owner still holds.
export const shortBy = (entry: Quantities & Pick<ListEntry, 'ownedReg' | 'ownedFoil'>): number =>
  Math.max(0, remainingReg(entry) - (entry.ownedReg ?? 0)) + Math.max(0, remainingFoil(entry) - (entry.ownedFoil ?? 0));

// What the owner holds of the finishes they are short of, for the trade list's warning: "0",
// "0 regular", "1 foil", "0 regular and 1 foil". Null when nothing is short. The finishes are
// checked apart, so the total owned is the wrong thing to say: offering 1 + 1 foil while owning
// 2 foil used to read "You only own 2 now", which is how many were offered.
export const shortOwnedText = (entry: Quantities & Pick<ListEntry, 'ownedReg' | 'ownedFoil'>): string | null => {
  const ownedReg = entry.ownedReg ?? 0;
  const ownedFoil = entry.ownedFoil ?? 0;
  const shortReg = remainingReg(entry) > ownedReg;
  const shortFoil = remainingFoil(entry) > ownedFoil;
  if (!shortReg && !shortFoil) return null;
  // A bare number means regular copies, as everywhere on a list, unless foil comes into it.
  const foilInvolved = entry.quantityFoil > 0 || ownedFoil > 0;
  const parts = [
    ...(shortReg ? [foilInvolved ? `${ownedReg} regular` : `${ownedReg}`] : []),
    ...(shortFoil ? [`${ownedFoil} foil`] : []),
  ];
  return parts.join(' and ');
};

// On a wishlist checked off by hand: the owner holds every copy the card asks for, in each
// finish, so the row may suggest checking it off. Fewer than that and it says nothing (Brian,
// 2026-12-20: owning 2 of the 4 wanted is not a reason to check the card off).
export const ownsAllWanted = (entry: Quantities & Pick<ListEntry, 'ownedReg' | 'ownedFoil'>): boolean =>
  entry.quantityReg + entry.quantityFoil > 0 &&
  (entry.ownedReg ?? 0) >= entry.quantityReg &&
  (entry.ownedFoil ?? 0) >= entry.quantityFoil;

export const entryValue = (entry: Pick<ListEntry, 'priceReg' | 'priceFoil'>, regular: number, foil: number): number =>
  regular * (entry.priceReg ?? 0) + foil * (entry.priceFoil ?? 0);

// What the copies marked as bought are worth, so a visitor's total drops with the count.
export const boughtValue = (
  entries: (Quantities & Marks & Pick<ListEntry, 'priceReg' | 'priceFoil'>)[],
): number =>
  Math.round(entries.reduce((sum, entry) => sum + entryValue(entry, boughtReg(entry), boughtFoil(entry)), 0) * 100) /
  100;

export interface BuyTotals {
  totalQuantity: number;
  alreadyQuantity: number;
  toBuyQuantity: number;
  toBuyValue: number;
  exactQuantity: number;
  anyQuantity: number;
}

export interface BuyLine {
  entry: ListEntry;
  regular: number;
  foil: number;
}

// What the Buy button sends. A plain list buys everything on it, whatever has been ticked.
// Otherwise copies already had are left out, and so are copies someone has marked as bought
// when those marks are visible.
export const buyLines = (list: Pick<ListSettings, 'type' | 'tracking'>, entries: ListEntry[]): BuyLine[] =>
  entries
    .map((entry) => {
      if (list.type === 'plain') {
        return { entry, regular: entry.quantityReg, foil: entry.quantityFoil };
      }
      return {
        entry,
        regular: remainingReg(entry) - boughtReg(entry),
        foil: remainingFoil(entry) - boughtFoil(entry),
      };
    })
    .filter((line) => line.regular + line.foil > 0);

export const buyTotals = (list: Pick<ListSettings, 'type' | 'tracking'>, entries: ListEntry[]): BuyTotals => {
  const lines = buyLines(list, entries);
  const total = entries.reduce((sum, entry) => sum + totalQuantity(entry), 0);
  const toBuy = lines.reduce((sum, line) => sum + line.regular + line.foil, 0);
  const quantityWhere = (printing: ListEntry['printing']) =>
    lines.filter((line) => line.entry.printing === printing).reduce((sum, line) => sum + line.regular + line.foil, 0);

  return {
    totalQuantity: total,
    alreadyQuantity: total - toBuy,
    toBuyQuantity: toBuy,
    toBuyValue: lines.reduce((sum, line) => sum + entryValue(line.entry, line.regular, line.foil), 0),
    exactQuantity: quantityWhere('exact'),
    anyQuantity: quantityWhere('any'),
  };
};

export type BuyFinish = 'regular' | 'foil';

// TCGplayer takes at most this many lines in one mass entry.
export const TCGPLAYER_MASS_ENTRY_CHUNK = 500;

export interface BuyGroup {
  finish: BuyFinish;
  lines: BuyLine[];
  cardCount: number;
  quantity: number;
  // Which part this is when a finish needs more than one mass entry, and out of how many.
  part: number;
  parts: number;
}

const finishQuantity = (line: BuyLine, finish: BuyFinish): number => (finish === 'foil' ? line.foil : line.regular);

// TCGplayer's mass entry cannot say which finish is wanted: that is chosen afterwards, under
// "Item Options". So regular and foil copies are sent as separate mass entries, the same way the
// goal buy button does it (TCGPlayerSplitByFinishDialog), each cut into parts of 500 lines.
export const buyGroups = (lines: BuyLine[], chunkSize: number = TCGPLAYER_MASS_ENTRY_CHUNK): BuyGroup[] =>
  (['regular', 'foil'] as BuyFinish[]).flatMap((finish) => {
    const finishLines = lines.filter((line) => finishQuantity(line, finish) > 0);
    const parts = Math.ceil(finishLines.length / chunkSize);
    return Array.from({ length: parts }, (_unused, index) => {
      const partLines = finishLines.slice(index * chunkSize, (index + 1) * chunkSize);
      return {
        finish,
        lines: partLines,
        cardCount: partLines.length,
        quantity: partLines.reduce((sum, line) => sum + finishQuantity(line, finish), 0),
        part: index + 1,
        parts,
      };
    });
  });

// TCGplayer's mass entry format: "2 Lightning Bolt [3ED]", joined by "||", for one finish.
//
// An exact printing always carries TCGplayer's own set code. When that is missing it is sent as
// "[Unknown Set Code]" so TCGplayer fails to match and the person notices, instead of quietly
// buying a different printing (same rule as formatMassImportString). An any-printing card is
// sent by name alone, which is how TCGplayer is told that any printing will do.
export const buildTcgplayerImport = (lines: BuyLine[], finish: BuyFinish): string =>
  lines
    .filter((line) => finishQuantity(line, finish) > 0)
    .map((line) => {
      const { entry } = line;
      const quantity = finishQuantity(line, finish);
      if (entry.printing === 'any') {
        return `${quantity} ${entry.pureName || entry.name}`;
      }
      return `${quantity} ${entry.tcgplayerName || entry.name} [${entry.tcgplayerSetCode || 'Unknown Set Code'}]`;
    })
    .join('||');
