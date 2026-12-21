'use client';

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import type { InputHTMLAttributes } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useDeleteListMutation, useUpdateListMutation } from '@/api/lists/listsApi';
import type { List, ListPrinting, ListTracking, ListType } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { ListKindCards } from '@/features/lists/components/ListKindCards';
import { trackingFor } from '@/features/lists/listText';
import { TrackingCards } from '@/features/lists/components/TrackingCards';
import { forgetLastList, renameLastList } from '@/features/lists/lastList';
import { LIST_NAME_MAX_LENGTH, LIST_NOTE_MAX_LENGTH } from '@/utils/validationLimits';
import { NO_AUTOFILL } from '@/features/lists/noAutofill';

interface ListSettingsDialogProps {
  open: boolean;
  onClose: () => void;
  list: List;
  onDeleted?: () => void;
}

export const ListSettingsDialog = ({ open, onClose, list, onDeleted }: ListSettingsDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [updateList, { isLoading: isSaving }] = useUpdateListMutation();
  const [deleteList, { isLoading: isDeleting }] = useDeleteListMutation();
  const [name, setName] = useState(list.name);
  const [note, setNote] = useState(list.note ?? '');
  const [type, setType] = useState<ListType>(list.type);
  const [tracking, setTracking] = useState<ListTracking>(list.tracking);
  const [printingDefault, setPrintingDefault] = useState<ListPrinting>(list.printingDefault);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The question is under everything else in the dialog. On a phone it opened below the
  // fold and "Delete List" looked like it did nothing (Brian, 2026-12-20).
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmingDelete) confirmRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [confirmingDelete]);

  useEffect(() => {
    if (!open) return;
    setName(list.name);
    setNote(list.note ?? '');
    setType(list.type);
    setTracking(list.tracking);
    setPrintingDefault(list.printingDefault);
    setConfirmingDelete(false);
    setError(null);
  }, [open, list]);

  const changeType = (next: ListType) => {
    setType(next);
    // The kind decides how the list keeps track. A wishlist keeps a checked-off answer.
    setTracking(trackingFor(next, tracking));
  };

  const losesGift = list.isGift && type !== 'wishlist';

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Give the list a name.');
      return;
    }
    setError(null);
    try {
      await updateList({
        listId: list.id,
        body: { name: name.trim(), note: note.trim() || null, type, tracking, printingDefault },
      }).unwrap();
      renameLastList(list.id, name.trim());
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not save the list.'));
    }
  };

  const handleDelete = async () => {
    setError(null);
    try {
      await deleteList(list.id).unwrap();
      forgetLastList(list.id);
      enqueueSnackbar(`Deleted ${list.name}`, { variant: 'success' });
      onClose();
      onDeleted?.();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not delete the list.'));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ elevation: 1 }} data-testid="list-settings-dialog">
      <DialogTitle>List Settings</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }} data-testid="list-settings-error">
            {error}
          </Notice>
        )}
        <TextField
          label="List name"
          fullWidth
          value={name}
          onChange={(event) => setName(event.target.value)}
          sx={{ mt: 1, mb: 2 }}
          slotProps={{ htmlInput: { maxLength: LIST_NAME_MAX_LENGTH, 'data-testid': 'list-settings-name', name: 'list-title', ...NO_AUTOFILL } }}
        />
        <TextField
          label="Note"
          fullWidth
          multiline
          minRows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          sx={{ mb: 2 }}
          slotProps={{ htmlInput: { maxLength: LIST_NOTE_MAX_LENGTH, 'data-testid': 'list-settings-note', name: 'list-note', ...NO_AUTOFILL } }}
        />

        <Typography variant="subtitle2" color="text.secondary">
          List Type
        </Typography>
        {/* The same cards, with the same descriptions, as the Create List dialog. */}
        <Box sx={{ mt: 1, mb: 2 }}>
          <ListKindCards value={type} onChange={changeType} testIdPrefix="list-settings-type" />
        </Box>
        {losesGift && (
          <Notice kind="warning" sx={{ mb: 2 }}>
            Only a wishlist can be a gift list. Saving turns the gift list off. What people marked as bought is kept.
          </Notice>
        )}

        <TrackingCards type={type} value={tracking} onChange={setTracking} testIdPrefix="list-settings-tracking" />

        <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 2 }}>
          When I add a card, it means
        </Typography>
        <RadioGroup
          row
          value={printingDefault}
          onChange={(event) => setPrintingDefault(event.target.value as ListPrinting)}
        >
          <FormControlLabel
            value="exact"
            control={<Radio size="small" inputProps={{ 'data-testid': 'list-settings-printing-exact' } as InputHTMLAttributes<HTMLInputElement>} />}
            label="That exact printing"
          />
          <FormControlLabel
            value="any"
            control={<Radio size="small" inputProps={{ 'data-testid': 'list-settings-printing-any' } as InputHTMLAttributes<HTMLInputElement>} />}
            label="Any printing of the card"
          />
        </RadioGroup>
        <Typography variant="caption" color="text.secondary">
          You can change this for each card.
        </Typography>

        {confirmingDelete && (
          <Box ref={confirmRef} sx={{ mt: 2 }}>
          <Notice
            kind="error"
            action={
              <Button color="inherit" size="small" disabled={isDeleting} onClick={handleDelete} data-testid="list-delete-confirm">
                Delete
              </Button>
            }
          >
            Delete this list and every card on it? This cannot be undone. Your collection is not changed.
          </Notice>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button
          color="error"
          onClick={() => setConfirmingDelete(true)}
          disabled={confirmingDelete}
          sx={{ mr: 'auto' }}
          data-testid="list-delete-button"
        >
          Delete List
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={isSaving} onClick={handleSave} data-testid="list-settings-save">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};
