'use client';

import { Check as CheckIcon } from '@mui/icons-material';
import { Box, Button, Checkbox, LinearProgress, Tooltip, Typography } from '@mui/material';
import type { ListDetail, ListEntry } from '@/api/lists/types';
import { haveQuantity, totalQuantity } from '@/features/lists/listMath';
import { LIST_TYPE_INFO } from '@/features/lists/listText';
import { useIsPhone } from '@/features/lists/useIsPhone';

// Drawn by the table's row and by the grid's tile, so the two cannot drift apart.
interface TrackCellProps {
  list: Pick<ListDetail, 'type' | 'tracking'>;
  entry: ListEntry;
  busy: boolean;
  // The box is shown but cannot be changed, as while the owner is selecting rows.
  disabled?: boolean;
  // Called with whether the card is now done. Resolves once it is saved and the list read again.
  onTick?: (entry: ListEntry, done: boolean) => Promise<boolean>;
}

// The owner's tracking control for one card. A list that reads the collection only shows where
// it stands. A list checked off by hand gets one checkbox: a card is done or it is not, however
// many copies and whichever finishes it is on the list as. There used to be a box or a count
// for each finish, and Brian found the split confusing (2026-12-12).
export const TrackCell = ({ list, entry, busy, disabled = false, onTick }: TrackCellProps) => {
  const total = totalQuantity(entry);
  const have = haveQuantity(entry);
  const phone = useIsPhone();

  if (list.tracking === 'collection') {
    const done = have >= total;
    return (
      <Box sx={{ minWidth: 104, maxWidth: { xs: 220, sm: 'none' } }} data-testid="list-entry-have">
        <Typography variant="body2" fontWeight={500} color={done ? 'success.main' : 'text.primary'}>
          {have} of {total}
        </Typography>
        <LinearProgress
          variant="determinate"
          value={total === 0 ? 0 : (have / total) * 100}
          color={done ? 'success' : 'primary'}
          sx={{ height: 6, borderRadius: 3, mt: 0.5 }}
        />
      </Box>
    );
  }

  // The box follows the server: it changes when the save comes back, not on the click.
  const done = total > 0 && have >= total;
  // A phone's stacked row has the grid tile's status button: a full-size target that says what
  // a tap does. The checkbox stays on wider screens, where the column heading names it.
  if (phone) {
    return (
      <StatusButton
        type={list.type}
        name={entry.name}
        done={done}
        disabled={busy || disabled}
        onClick={() => void onTick?.(entry, !done)}
        testId="list-entry-tick-status"
      />
    );
  }
  return (
    <Checkbox
      checked={done}
      disabled={busy || disabled}
      onChange={() => void onTick?.(entry, !done)}
      inputProps={
        {
          'aria-label': `${LIST_TYPE_INFO[list.type].tick}: ${entry.name}`,
          'data-testid': 'list-entry-tick',
        } as React.InputHTMLAttributes<HTMLInputElement>
      }
      sx={{ p: 0.5 }}
    />
  );
};

interface StatusButtonProps {
  type: ListDetail['type'];
  name: string;
  done: boolean;
  disabled: boolean;
  onClick: () => void;
  testId: string;
}

// "Mark as acquired", then a green "Acquired". A status, not a form control: drawn on a grid
// tile and on a phone's stacked row. Like the checkbox it follows the server.
export const StatusButton = ({ type, name, done, disabled, onClick, testId }: StatusButtonProps) => {
  const word = LIST_TYPE_INFO[type].tick;
  const label = done ? word : `Mark as ${word.toLowerCase()}`;
  // A finished card's button undoes it, which "Acquired" alone does not say (Brian, 2026-12-20).
  // No title while the button is off: a tooltip cannot open on a disabled button.
  const hint = done && !disabled ? `Click to set back to ${LIST_TYPE_INFO[type].left}` : '';
  return (
    <Tooltip title={hint} arrow describeChild slotProps={{ tooltip: { 'data-testid': `${testId}-hint` } as object }}>
      <Button
        size="small"
        variant={done ? 'contained' : 'outlined'}
        color={done ? 'success' : 'primary'}
        startIcon={done ? <CheckIcon /> : undefined}
        disabled={disabled}
        aria-pressed={done}
        aria-label={`${label}: ${name}`}
        onClick={(event) => {
          event.stopPropagation();
          onClick();
        }}
        sx={{ textTransform: 'none', py: 0.25, lineHeight: 1.5 }}
        data-testid={testId}
      >
        {label}
      </Button>
    </Tooltip>
  );
};
