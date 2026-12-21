'use client';

import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditIcon from '@mui/icons-material/Edit';
import { Box, ButtonBase, CircularProgress, Popover, Typography } from '@mui/material';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { ListEntry } from '@/api/lists/types';
import { DualQuantitySelector } from '@/components/shared/QuantitySelector';
import { EditableCardQuantity } from '@/components/cards/EditableCardQuantity';
import { useIsPhone } from '@/features/lists/useIsPhone';
import { OWNED_HEADER, type OwnedEdit } from '@/features/lists/components/OwnedControl';
import { quantityText } from '@/features/lists/listText';
import { useSteppedValue } from '@/features/lists/useSteppedValue';
import { LIST_QUANTITY_MAX } from '@/utils/validationLimits';

export type Finish = 'regular' | 'foil';

export const ON_LIST_HEADER = 'On this list';

interface OnListControlProps {
  entry: ListEntry;
  // The column's heading for this kind of list: "On list", "Want" or "Offering".
  heading: string;
  onEdit: (entry: ListEntry, anchor: HTMLElement) => void;
}

// How many of a card are on the list, as "2", "2 foil" or "1 + 1 foil", so the finish is never
// hidden. A click opens Regular and Foil boxes, the way "In my collection" does. The row used to
// carry a minus and a plus that only ever added more of the finish already there, which left no
// way to see that a bare "2" meant two regular copies, or to ask for a foil.
export const OnListControl = ({ entry, heading, onEdit }: OnListControlProps) => {
  const text = quantityText(entry.quantityReg, entry.quantityFoil);
  const both = entry.quantityReg > 0 && entry.quantityFoil > 0;
  const phone = useIsPhone();
  return (
    <ButtonBase
      onClick={(event) => onEdit(entry, event.currentTarget)}
      aria-label={`${heading}: ${text}. Change for ${entry.name}`}
      sx={{
        gap: 0.5,
        px: { xs: 0, sm: 1 },
        py: 0.25,
        // A phone's stacked row has no column heading and room for a full-size target.
        minHeight: { xs: 44, sm: 0 },
        borderRadius: 1,
        '&:hover': { backgroundColor: 'action.hover' },
        '&:hover .on-list-edit, &:focus-visible .on-list-edit': { color: 'primary.main' },
      }}
      data-testid="list-entry-quantity"
    >
      <Typography
        variant="body1"
        fontWeight={500}
        component="span"
        sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontSize: { xs: '0.875rem', sm: '1rem' } }}
      >
        {/* On a phone the row is stacked and has no heading, so the amount says what it is. */}
        {phone ? `${heading} ${text}` : text}
      </Typography>
      <EditIcon className="on-list-edit" sx={{ fontSize: 16, color: 'text.secondary' }} />
    </ButtonBase>
  );
};

interface OnListPopoverProps {
  edit: OwnedEdit | null;
  entries: ListEntry[];
  // Left out on a plain list, where it would only repeat the title.
  heading?: string;
  // The list counts what the owner holds, so the panel has a second half for the collection.
  showOwned?: boolean;
  cardUrl?: (entry: ListEntry) => string;
  // Resolves once the change is saved and the list has been read again, with whether it worked.
  onQuantity: (entry: ListEntry, finish: Finish, quantity: number, allowAnyFinish?: boolean) => Promise<boolean>;
  // None of either finish left: asks before the card comes off the list.
  onRemove: (entry: ListEntry) => void;
  onClose: () => void;
}

// A card's one panel on a list page. The list's number and the collection's number are two
// different things that take the same boxes, so they are never opened apart: both halves are
// drawn together, each under its own name and colour, and neither can be taken for the other.
// A list that does not count the collection has the first half only.
export const OnListPopover = ({
  edit,
  entries,
  heading,
  showOwned = false,
  cardUrl,
  onQuantity,
  onRemove,
  onClose,
}: OnListPopoverProps) => {
  const entry = edit ? entries.find((candidate) => candidate.cardId === edit.cardId) : undefined;
  return (
    <Popover
      open={Boolean(edit && entry)}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={edit ? { top: edit.top, left: edit.left } : undefined}
      transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      // No lighter overlay on the panel, or the boxes' buttons look darker than on a card tile.
      slotProps={{
        paper: {
          'data-testid': 'list-quantity-popover',
          sx: { backgroundImage: 'none', border: 1, borderColor: 'divider' },
        } as object,
      }}
    >
      {entry && (
        <Box sx={{ p: 2, pt: 1.5, minWidth: 260 }}>
          {/* Wide enough on a phone that the boxes' labels are not cut short. */}
          <Typography variant="subtitle2" component="div">
            {entry.name}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1.5 }}>
            {entry.printing === 'any' ? 'Any printing' : entry.setName}
          </Typography>
          <CardPanelHalves
            entry={entry}
            heading={heading}
            showOwned={showOwned}
            cardUrl={cardUrl}
            onQuantity={onQuantity}
            onRemove={(removed) => {
              onClose();
              onRemove(removed);
            }}
          />
        </Box>
      )}
    </Popover>
  );
};

// The collection's boxes are sized for a card tile: narrower, closer together and centred. In the
// panel they sit under the list's boxes, so they take the same width, gap and left edge, and
// stack on a phone as the list's do. The two halves differ in name and colour only.
const PANEL_IDS = {
  half: 'list-quantity-half',
  boxes: 'list-quantity-boxes',
  ownedLine: 'list-owned-line',
  owned: 'list-owned-popover',
};

interface CardPanelHalvesProps {
  entry: ListEntry;
  heading?: string;
  showOwned?: boolean;
  cardUrl?: (entry: ListEntry) => string;
  onQuantity: OnListPopoverProps['onQuantity'];
  onRemove: (entry: ListEntry) => void;
  ids?: typeof PANEL_IDS;
}

// The two halves themselves, drawn by the card's panel and by "Quantity and printing" (option B
// of the dialog deck, 2026-12-18), so both change the same things the same way: every box saves
// as it is changed.
export const CardPanelHalves = ({
  entry,
  heading,
  showOwned = false,
  cardUrl,
  onQuantity,
  onRemove,
  ids = PANEL_IDS,
}: CardPanelHalvesProps) => (
  <>
    <PanelHalf title={ON_LIST_HEADER} note={heading} colour="primary.main" testId={ids.half}>
      <OnListBoxes
        key={entry.cardId}
        entry={entry}
        onQuantity={onQuantity}
        onRemove={onRemove}
        testId={ids.boxes}
      />
    </PanelHalf>
    {!showOwned && (
      // A list that does not count the collection still says what is owned, to read only.
      // With one number on screen the list's boxes were taken for the collection's.
      <PanelHalf title={OWNED_HEADER} colour="success.main" testId={ids.ownedLine} sx={{ mt: 2 }} tight>
        <Typography variant="body2" component="div">
          {quantityText(entry.ownedReg ?? 0, entry.ownedFoil ?? 0)}
          {entry.printing === 'any' && ' across every printing'}
          {cardUrl && (
            <>
              {' · '}
              <Link href={cardUrl(entry)} style={{ color: 'inherit' }}>
                Go to card page
              </Link>
            </>
          )}
        </Typography>
      </PanelHalf>
    )}
    {showOwned && (
      <PanelHalf title={OWNED_HEADER} colour="success.main" testId={ids.owned} sx={{ mt: 2 }}>
        {entry.printing === 'any' ? (
          // Every printing added together: there is no one number to change.
          <Typography variant="body2" component="div" data-testid="list-owned-any">
            {quantityText(entry.ownedReg ?? 0, entry.ownedFoil ?? 0)} across every printing.{' '}
            {cardUrl && (
              <Link href={cardUrl(entry)} style={{ color: 'inherit' }}>
                Go to card page
              </Link>
            )}
          </Typography>
        ) : (
          <Box sx={SAME_SIZE_AS_LIST_BOXES} data-testid="list-owned-boxes">
            <EditableCardQuantity
              cardId={entry.cardId}
              cardName={entry.name}
              quantityReg={entry.ownedReg ?? 0}
              quantityFoil={entry.ownedFoil ?? 0}
              canBeFoil={entry.canBeFoil}
              canBeNonFoil={entry.canBeNonFoil}
            />
          </Box>
        )}
      </PanelHalf>
    )}
  </>
);

const SAME_SIZE_AS_LIST_BOXES = {
  '& > .MuiBox-root': {
    mt: 0,
    gap: 2,
    justifyContent: 'flex-start',
    flexDirection: { xs: 'column', sm: 'row' },
    alignItems: { xs: 'stretch', sm: 'flex-start' },
  },
  '& > .MuiBox-root > .MuiBox-root': { width: { xs: '100%', sm: 160 } },
  '& .MuiTextField-root': { flex: 1, minWidth: 0 },
  // The collection's input is a fixed 50px, which left the number left of centre in a wider box.
  // Named this closely so it wins over the input's own width.
  '& .MuiTextField-root .MuiOutlinedInput-root .MuiOutlinedInput-input': { width: 'auto', flex: 1, minWidth: 0 },
} as const;

interface PanelHalfProps {
  title: string;
  note?: string;
  colour: string;
  testId: string;
  sx?: object;
  // Text under the title, not boxes: less room between them.
  tight?: boolean;
  children: React.ReactNode;
}

export const PanelHalf = ({ title, note, colour, testId, sx, tight, children }: PanelHalfProps) => (
  <Box sx={{ borderLeft: 3, borderColor: colour, pl: 1.5, ...sx }} data-testid={testId}>
    <Typography variant="caption" fontWeight={600} component="div" sx={{ color: colour, mb: tight ? 0.25 : 1.5 }}>
      {title}
      {note && (
        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
          {' '}
          · {note}
        </Box>
      )}
    </Typography>
    {children}
  </Box>
);

type OnListBoxesProps = Pick<OnListPopoverProps, 'onQuantity' | 'onRemove'> & { entry: ListEntry; testId?: string };

// The same two boxes as the Add Card to List dialog, saved as the row's minus and plus were: each
// change shows at once and the last value is saved after a short pause (useSteppedValue), so the
// buttons are never switched off while a save is on its way and fast clicks all count.
//
// Taking the last copy off does not save a zero. It asks the same "Remove?" question as the row
// menu, and only once the changes before it are saved, so a save still on its way can never put
// the card back after it was removed. A fast run of clicks down to nothing shows 1 and then asks
// by itself when those saves are done (Brian, 2026-12-20: it used to stop at 1 and wait for
// another click). Each box has a spinner while it saves and a check once saved, as the
// collection's boxes have.
const OnListBoxes = ({ entry, onQuantity, onRemove, testId = 'list-quantity-boxes' }: OnListBoxesProps) => {
  const [overrideFoil, setOverrideFoil] = useState(false);
  const [overrideNonFoil, setOverrideNonFoil] = useState(false);
  const [refused, setRefused] = useState(0);
  const [removeAsked, setRemoveAsked] = useState(false);
  // The two finishes save one after the other, never together. The API reads a card and writes
  // both numbers back, so two saves at once would each undo the other's finish.
  const saves = useRef<Promise<boolean>>(Promise.resolve(true));
  const inTurn = (save: () => Promise<boolean>) => {
    const next = saves.current.then(save, save);
    saves.current = next.catch(() => false);
    return next;
  };
  const regular = useSteppedValue(entry.quantityReg, (next) =>
    inTurn(() => onQuantity(entry, 'regular', next, overrideNonFoil || undefined)),
  );
  const foil = useSteppedValue(entry.quantityFoil, (next) =>
    inTurn(() => onQuantity(entry, 'foil', next, overrideFoil || undefined)),
  );

  const change = (finish: Finish, next: number) => {
    const other = finish === 'regular' ? foil.value : regular.value;
    if (next + other <= 0) {
      if (!regular.isPending && !foil.isPending) onRemove(entry);
      else setRemoveAsked(true);
      // The box has already counted itself down to 0. Drawing it again puts it back on 1.
      setRefused((count) => count + 1);
      return;
    }
    setRemoveAsked(false);
    (finish === 'regular' ? regular : foil).set(next);
  };

  // The last copy was taken off while earlier changes were still being saved. Ask once they are
  // and the list has been read again with one copy on it. If a save failed the card is back to
  // more than one copy and nothing is asked; the next click forgets the request.
  const settled = !regular.isPending && !foil.isPending;
  const lastCopy = regular.value + foil.value <= 1;
  useEffect(() => {
    if (!removeAsked || !settled || !lastCopy) return;
    setRemoveAsked(false);
    onRemove(entry);
    // `entry` and `onRemove` are new objects on every re-read, so they are not what this waits on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [removeAsked, settled, lastCopy]);

  const status = (stepped: { isPending: boolean; saved: boolean }, finish: Finish) =>
    stepped.isPending ? (
      <CircularProgress size={12} thickness={5} sx={{ color: 'primary.main' }} data-testid={`list-quantity-saving-${finish}`} />
    ) : stepped.saved ? (
      <CheckCircleIcon sx={{ fontSize: '0.875rem', color: 'inherit' }} data-testid={`list-quantity-saved-${finish}`} />
    ) : undefined;

  return (
    <Box data-testid={testId}>
      <DualQuantitySelector
        key={refused}
        regularValue={regular.value}
        foilValue={foil.value}
        onRegularChange={(next) => change('regular', next)}
        onFoilChange={(next) => change('foil', next)}
        // A finish already on the list stays usable: the API lets it go up without being asked again.
        canBeNonFoil={entry.canBeNonFoil || entry.quantityReg > 0}
        canBeFoil={entry.canBeFoil || entry.quantityFoil > 0}
        maxRegular={LIST_QUANTITY_MAX}
        maxFoil={LIST_QUANTITY_MAX}
        size="small"
        labelAdornments={{ regular: status(regular, 'regular'), foil: status(foil, 'foil') }}
        overrideNonFoil={overrideNonFoil}
        overrideFoil={overrideFoil}
        onOverrideNonFoil={() => setOverrideNonFoil(true)}
        onOverrideFoil={() => setOverrideFoil(true)}
      />
    </Box>
  );
};
