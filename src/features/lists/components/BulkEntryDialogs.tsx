'use client';

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { useEffect, useState } from 'react';
import { useCopyCardsToListMutation, useGetListsQuery, useRemoveCardsFromListMutation } from '@/api/lists/listsApi';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { cardCount } from '@/features/lists/listText';

export type BulkAction = 'copy' | 'move' | 'remove';

interface BulkDialogProps {
  listId: number;
  cardIds: number[];
  open: boolean;
  onClose: () => void;
  // Called once the change is saved, so the page can clear what was selected.
  onDone: () => void;
}

interface BulkCopyDialogProps extends BulkDialogProps {
  move: boolean;
}

export const BulkCopyDialog = ({ listId, cardIds, open, move, onClose, onDone }: BulkCopyDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const { data } = useGetListsQuery(undefined, { skip: !open });
  const [copyCardsToList, { isLoading }] = useCopyCardsToListMutation();
  const [targetListId, setTargetListId] = useState<number | ''>('');
  const [error, setError] = useState<string | null>(null);

  // In the order the API returns them.
  const otherLists = (data?.data ?? []).filter((list) => list.id !== listId);

  useEffect(() => {
    if (open) {
      setTargetListId('');
      setError(null);
    }
  }, [open]);

  const handleSave = async () => {
    if (targetListId === '') return;
    try {
      const result = await copyCardsToList({ listId, cardIds, targetListId, move }).unwrap();
      const target = otherLists.find((list) => list.id === targetListId);
      const count = (result.data?.added ?? 0) + (result.data?.updated ?? 0);
      enqueueSnackbar(`${move ? 'Moved' : 'Copied'} ${cardCount(count)} to ${target?.name ?? 'the list'}`, {
        variant: 'success',
      });
      onDone();
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, move ? 'Could not move the cards.' : 'Could not copy the cards.'));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 1 }} data-testid="bulk-copy-dialog">
      <DialogTitle>
        {move ? 'Move' : 'Copy'} {cardCount(cardIds.length)}
      </DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        {otherLists.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            You have no other lists to {move ? 'move' : 'copy'} to.
          </Typography>
        ) : (
          <>
            <FormControl fullWidth sx={{ mt: 1 }}>
              <InputLabel id="bulk-copy-list-label">List</InputLabel>
              <Select
                labelId="bulk-copy-list-label"
                label="List"
                value={targetListId}
                onChange={(event) => setTargetListId(event.target.value as number)}
                data-testid="bulk-copy-select"
                MenuProps={{ PaperProps: { sx: { maxHeight: 360 } } }}
              >
                {otherLists.map((list) => (
                  <MenuItem key={list.id} value={list.id}>
                    {list.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
              {move
                ? 'Takes the quantity, printing and note to that list and removes the cards from this one.'
                : 'Copies the quantity, printing and note.'}{' '}
              If a card is already on that list, the quantity is added.
            </Typography>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={isLoading || targetListId === ''}
          onClick={handleSave}
          data-testid="bulk-copy-save"
        >
          {move ? 'Move' : 'Copy'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export const BulkRemoveDialog = ({ listId, cardIds, open, onClose, onDone }: BulkDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [removeCardsFromList, { isLoading }] = useRemoveCardsFromListMutation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const handleRemove = async () => {
    try {
      const result = await removeCardsFromList({ listId, cardIds }).unwrap();
      enqueueSnackbar(`Removed ${cardCount(result.data?.removed ?? 0)}`, { variant: 'success' });
      onDone();
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not remove the cards.'));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 1 }} data-testid="bulk-remove-dialog">
      <DialogTitle>Remove {cardCount(cardIds.length)}?</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        <Typography variant="body2">
          They come off this list, along with their notes. Your collection is not changed.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="error" disabled={isLoading} onClick={handleRemove} data-testid="bulk-remove-confirm">
          Remove
        </Button>
      </DialogActions>
    </Dialog>
  );
};
