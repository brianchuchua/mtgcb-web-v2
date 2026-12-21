'use client';

import { ButtonBase, Typography } from '@mui/material';
import Link from 'next/link';
import type { ListEntry } from '@/api/lists/types';
import { showsOwned } from '@/features/lists/listMath';
import { quantityText } from '@/features/lists/listText';

export const OWNED_HEADER = 'In my collection';

export { showsOwned };

interface OwnedControlProps {
  entry: ListEntry;
  cardUrl: string;
  // Under the card's name on a phone, where the column is not drawn, it carries its own label.
  labelled?: boolean;
  onEdit: (entry: ListEntry, anchor: HTMLElement) => void;
  testId: string;
}

// How many of a card the owner holds, as "2 + 1 foil". An exact printing opens the card's one
// panel, the same one the list's own number opens, which has the collection's boxes in its
// second half. It carries no pencil: a row has one, on the list's number. An any-printing card is every printing added together, so there is no one
// number to change: it links to the card instead.
export const OwnedControl = ({ entry, cardUrl, labelled = false, onEdit, testId }: OwnedControlProps) => {
  const text = quantityText(entry.ownedReg ?? 0, entry.ownedFoil ?? 0);
  const shown = labelled ? `${OWNED_HEADER}: ${text}` : text;
  const variant = labelled ? 'caption' : 'body2';

  if (entry.printing === 'any') {
    return (
      <Typography
        variant={variant}
        component={Link}
        href={cardUrl}
        title="Every printing you own. Go to the card page to update quantities."
        sx={{ color: 'text.secondary', textDecoration: 'underline', display: labelled ? 'block' : 'inline' }}
        data-testid={testId}
        data-any-printing="true"
      >
        {shown}
      </Typography>
    );
  }

  return (
    <ButtonBase
      onClick={(event) => onEdit(entry, event.currentTarget)}
      aria-label={`${OWNED_HEADER}: ${text}. Change for ${entry.name}`}
      sx={{
        gap: 0.5,
        px: labelled ? 0 : 1,
        py: 0.25,
        borderRadius: 1,
        display: labelled ? 'flex' : 'inline-flex',
        justifyContent: labelled ? 'flex-start' : 'center',
        '&:hover': { backgroundColor: 'action.hover' },
      }}
      data-testid={testId}
    >
      <Typography variant={variant} color={labelled ? 'text.secondary' : 'text.primary'}>
        {shown}
      </Typography>
    </ButtonBase>
  );
};

export interface OwnedEdit {
  cardId: number;
  top: number;
  left: number;
}

// Where the boxes open. A place on the screen, not the button itself: owning enough finishes a
// card, and its row then moves to the other table while the boxes are still open.
export const ownedEditAt = (entry: ListEntry, anchor: HTMLElement): OwnedEdit => {
  const box = anchor.getBoundingClientRect();
  return { cardId: entry.cardId, top: box.bottom + 4, left: box.left + box.width / 2 };
};
