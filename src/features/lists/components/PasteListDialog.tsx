'use client';

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import { useEffect, useMemo, useState } from 'react';
import { useAddCardsToListByNameMutation } from '@/api/lists/listsApi';
import type { List, ListPriceType, NamedListCardChoice } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { PasteChoices, type PastePick } from '@/features/lists/components/PasteChoices';
import { cardCount } from '@/features/lists/listText';
import { pickedCard, startingPick } from '@/features/lists/pasteChoices';
import { PASTE_MAX_CARDS, PASTE_TEXT_MAX_LENGTH, parsePastedList } from '@/features/lists/pasteList';

interface PasteListDialogProps {
  open: boolean;
  onClose: () => void;
  list: Pick<List, 'id' | 'name'>;
  priceType?: ListPriceType;
}

interface Leftover {
  added: number;
  lines: string[];
}

// Adds a pasted list of card names. What could not be added is left in the box to fix.
export const PasteListDialog = ({ open, onClose, list, priceType }: PasteListDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [addCardsByName, { isLoading }] = useAddCardsToListByNameMutation();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [leftover, setLeftover] = useState<Leftover | null>(null);
  // Lines whose set code did not settle on a printing, and what was picked for each.
  const [choices, setChoices] = useState<NamedListCardChoice[]>([]);
  const [picks, setPicks] = useState<PastePick[]>([]);

  useEffect(() => {
    if (open) {
      setText('');
      setError(null);
      setLeftover(null);
      setChoices([]);
      setPicks([]);
    }
  }, [open]);

  const parsed = useMemo(() => parsePastedList(text), [text]);
  const tooMany = parsed.cards.length > PASTE_MAX_CARDS;
  const picked = choices.map((choice, index) => pickedCard(choice, picks[index] ?? null));
  const pickedCount = picked.filter(Boolean).length;
  const toAdd = parsed.cards.length + pickedCount;
  const canAdd = toAdd > 0 && !tooMany && toAdd <= PASTE_MAX_CARDS && !isLoading;

  const handleAdd = async () => {
    if (!canAdd) return;
    setError(null);
    try {
      const cards = [...parsed.cards, ...picked.filter((card) => card !== null)];
      const result = await addCardsByName({ listId: list.id, cards }).unwrap();
      const changed = (leftover?.added ?? 0) + (result.data?.added ?? 0) + (result.data?.updated ?? 0);
      const lines = [...(result.data?.notFound ?? []), ...parsed.unread];
      // The lines still to pick for: the ones left alone, and any this add sent back.
      const leftAlone = choices.filter((_choice, index) => !picked[index]);
      const sentBack = result.data?.choices ?? [];
      const stillToPick = [...leftAlone, ...sentBack];
      if (lines.length === 0 && stillToPick.length === 0) {
        enqueueSnackbar(`Added ${cardCount(changed)} to ${list.name}`, { variant: 'success' });
        onClose();
        return;
      }
      setLeftover({ added: changed, lines });
      setText(lines.join('\n'));
      setChoices(stillToPick);
      setPicks([...leftAlone.map(() => null), ...sentBack.map(startingPick)]);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not add those cards.'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ elevation: 1 }}
      data-testid="paste-list-dialog"
    >
      <DialogTitle>Paste a List</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }} data-testid="paste-list-error">
            {error}
          </Notice>
        )}
        {leftover && (
          <Notice kind="warning" sx={{ mb: 2 }} data-testid="paste-list-leftover">
            Added {cardCount(leftover.added)}.
            {leftover.lines.length > 0 &&
              ` ${leftover.lines.length === 1 ? 'This line was' : 'These lines were'} not found. Check the spelling and try again.`}
            {leftover.lines.length === 0 && choices.length > 0 && ' Some lines need a printing selected.'}
          </Notice>
        )}
        {choices.length > 0 && (
          <PasteChoices
            listId={list.id}
            choices={choices}
            picks={picks}
            onPick={(index, pick) =>
              setPicks((current) => choices.map((_choice, at) => (at === index ? pick : (current[at] ?? null))))
            }
            priceType={priceType}
          />
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          One card per line, such as{' '}
          <Box component="span" sx={{ fontFamily: 'monospace' }}>
            4 Lightning Bolt
          </Box>
          . A name by itself is added as any printing. Add a set code and optionally a collector number for a specific
          printing:{' '}
          <Box component="span" sx={{ fontFamily: 'monospace' }}>
            1 Lightning Bolt (3ED) 162
          </Box>
          . End a line with *F* for foil.
        </Typography>
        <TextField
          label="Cards"
          multiline
          minRows={8}
          maxRows={16}
          fullWidth
          autoFocus
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          slotProps={{
            htmlInput: { maxLength: PASTE_TEXT_MAX_LENGTH, 'data-testid': 'paste-list-text', spellCheck: false },
          }}
        />
        <Typography
          variant="caption"
          color={tooMany ? 'error' : 'text.secondary'}
          component="div"
          sx={{ mt: 1 }}
          data-testid="paste-list-count"
        >
          {tooMany
            ? `${parsed.cards.length} lines. Paste up to ${PASTE_MAX_CARDS} at a time.`
            : `${toAdd} ${toAdd === 1 ? 'line' : 'lines'} to add`}
          {!tooMany && parsed.unread.length > 0 && !leftover && `, ${parsed.unread.length} not readable`}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{leftover ? 'Done' : 'Cancel'}</Button>
        <Button variant="contained" disabled={!canAdd} onClick={handleAdd} data-testid="paste-list-submit">
          Add Cards
        </Button>
      </DialogActions>
    </Dialog>
  );
};
