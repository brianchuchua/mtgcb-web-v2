import type { NamedListCard } from '@/api/lists/types';
import { LIST_MASS_CARD_IDS_MAX, LIST_QUANTITY_MAX } from '@/utils/validationLimits';

// Mirrors the limits on POST /lists/:id/cards/by-name in mtgcb-api-v3.
export const PASTE_NAME_MAX_LENGTH = 200;
export const PASTE_SET_CODE_MAX_LENGTH = 10;
export const PASTE_COLLECTOR_NUMBER_MAX_LENGTH = 20;
export const PASTE_MAX_CARDS = LIST_MASS_CARD_IDS_MAX;
// Room for 500 long lines.
export const PASTE_TEXT_MAX_LENGTH = 60000;

export interface ParsedPaste {
  cards: NamedListCard[];
  // Lines that are not a card, as they were written.
  unread: string[];
}

const SECTION_HEADING = /^(deck|decklist|main|mainboard|main deck|sideboard|side|commander|companion|maybeboard)$/i;
const FOIL_MARKER = /\s*(?:\*f\*|\*e\*|\(foil\)|\[foil\]|\(etched\)|\[etched\])\s*/gi;
const SET_AND_NUMBER = /\s*[([]([a-z0-9]{2,10})[)\]](?:\s+#?([a-z0-9★\-]{1,20}))?\s*$/i;
const QUANTITY = /^(\d+)\s*x?\s+(.+)$/i;

// Reads a pasted list, one card per line:
//   Lightning Bolt
//   4 Lightning Bolt        4x Lightning Bolt
//   1 Lightning Bolt (3ED) 162     a set code means that exact printing
//   1 Lightning Bolt *F*           foil
// Blank lines, comments and headings such as "Sideboard" are skipped.
export const parsePastedList = (text: string): ParsedPaste => {
  const cards: NamedListCard[] = [];
  const unread: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, ' ').trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;

    let rest = line.replace(/^sb:\s*/i, '');
    if (SECTION_HEADING.test(rest.replace(/:$/, ''))) continue;

    let quantity = 1;
    const counted = QUANTITY.exec(rest);
    if (counted) {
      quantity = Number(counted[1]);
      rest = counted[2];
    }

    const foil = FOIL_MARKER.test(rest);
    FOIL_MARKER.lastIndex = 0;
    rest = rest.replace(FOIL_MARKER, ' ').trim();

    let setCode: string | undefined;
    let collectorNumber: string | undefined;
    const printed = SET_AND_NUMBER.exec(rest);
    if (printed) {
      setCode = printed[1].toUpperCase();
      collectorNumber = printed[2];
      rest = rest.slice(0, printed.index).trim();
    }

    const name = rest.trim();
    if (!name || name.length > PASTE_NAME_MAX_LENGTH || !Number.isFinite(quantity) || quantity < 1) {
      unread.push(line);
      continue;
    }

    cards.push({
      name,
      quantity: Math.min(LIST_QUANTITY_MAX, quantity),
      ...(foil && { foil: true }),
      ...(setCode && { setCode }),
      ...(setCode && collectorNumber && { collectorNumber }),
    });
  }

  return { cards, unread };
};
