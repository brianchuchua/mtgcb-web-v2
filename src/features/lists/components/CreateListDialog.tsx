'use client';

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import React, { useEffect, useState } from 'react';
import { useCreateListMutation } from '@/api/lists/listsApi';
import type { List, ListTracking, ListType } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { readLastListKind, rememberLastListKind } from '@/features/lists/lastList';
import { NO_AUTOFILL } from '@/features/lists/noAutofill';
import { LIST_NAME_MAX_LENGTH, LIST_NOTE_MAX_LENGTH } from '@/utils/validationLimits';
import { ListKindCards } from '@/features/lists/components/ListKindCards';
import { TrackingCards } from '@/features/lists/components/TrackingCards';
import { defaultTrackingFor, trackingFor } from '@/features/lists/listText';

interface CreateListDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (list: List) => void;
}

export const DEFAULT_LIST_KIND: ListType = 'plain';

// Starts on the kind made last time, or a plain list, so a name and Enter is enough. A wishlist
// also shows how it will keep track, with the usual answer chosen, so nobody has to open List
// settings after creating one to find out (Brian, 2026-12-18).
export const CreateListDialog = ({ open, onClose, onCreated }: CreateListDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [createList, { isLoading }] = useCreateListMutation();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [type, setType] = useState<ListType>(DEFAULT_LIST_KIND);
  const [tracking, setTracking] = useState<ListTracking>(defaultTrackingFor('wishlist'));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setNote('');
      setType(readLastListKind() ?? DEFAULT_LIST_KIND);
      setTracking(defaultTrackingFor('wishlist'));
      setError(null);
    }
  }, [open]);

  const canCreate = name.trim().length > 0 && !isLoading;

  const handleCreate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    // Opened from inside another form or a popover, it must not submit that one too.
    event?.stopPropagation();
    if (!canCreate) return;
    setError(null);
    try {
      const result = await createList({
        name: name.trim(),
        type,
        tracking: trackingFor(type, tracking),
        note: note.trim() || null,
      }).unwrap();
      if (result.success && result.data) {
        enqueueSnackbar(`Created ${result.data.name}`, { variant: 'success' });
        rememberLastListKind(type);
        onCreated?.(result.data);
        onClose();
        return;
      }
      setError(result.error?.message ?? 'Could not create the list.');
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not create the list.'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ elevation: 1 }}
      data-testid="create-list-dialog"
    >
      <Box component="form" onSubmit={handleCreate} noValidate>
        <DialogTitle>Create List</DialogTitle>
        <DialogContent>
          {error && (
            <Notice kind="error" sx={{ mb: 2 }} data-testid="create-list-error">
              {error}
            </Notice>
          )}
          <TextField
            label="List name"
            fullWidth
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            sx={{ mt: 1, mb: 2.5 }}
            slotProps={{
              htmlInput: {
                maxLength: LIST_NAME_MAX_LENGTH,
                'data-testid': 'create-list-name',
                name: 'list-title',
                ...NO_AUTOFILL,
              },
            }}
          />

          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            What type of list is it?
          </Typography>
          <ListKindCards value={type} onChange={setType} testIdPrefix="create-list-type" />
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 2.5 }}>
            You can change this later.
          </Typography>

          {type === 'wishlist' && (
            <Box sx={{ mb: 2.5 }} data-testid="create-list-tracking">
              <TrackingCards type={type} value={tracking} onChange={setTracking} testIdPrefix="create-list-tracking" />
            </Box>
          )}

          <TextField
            label="Note (optional)"
            fullWidth
            multiline
            minRows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            slotProps={{
              htmlInput: {
                maxLength: LIST_NOTE_MAX_LENGTH,
                'data-testid': 'create-list-note',
                name: 'list-note',
                ...NO_AUTOFILL,
              },
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!canCreate} data-testid="create-list-submit">
            Create List
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
