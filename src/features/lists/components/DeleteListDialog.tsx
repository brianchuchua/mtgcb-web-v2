'use client';

import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import { useState } from 'react';
import { useDeleteListMutation } from '@/api/lists/listsApi';
import type { List } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { forgetLastList } from '@/features/lists/lastList';

interface DeleteListDialogProps {
  list: Pick<List, 'id' | 'name'> | null;
  onClose: () => void;
}

// Deleting a list from the lists page. List settings asks the same question in the same words.
export const DeleteListDialog = ({ list, onClose }: DeleteListDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [deleteList, { isLoading }] = useDeleteListMutation();
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setError(null);
    onClose();
  };

  const handleDelete = async () => {
    if (!list) return;
    setError(null);
    try {
      await deleteList(list.id).unwrap();
      forgetLastList(list.id);
      enqueueSnackbar(`Deleted ${list.name}`, { variant: 'success' });
      close();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not delete the list.'));
    }
  };

  return (
    <Dialog open={Boolean(list)} onClose={isLoading ? undefined : close} maxWidth="xs" fullWidth data-testid="delete-list-dialog">
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>Delete {list?.name}?</DialogTitle>
      <DialogContent>
        <Typography variant="body2" component="div">
          Delete this list and every card on it? This cannot be undone. Your collection is not changed.
        </Typography>
        {error && (
          <Notice kind="error" sx={{ mt: 2 }}>
            {error}
          </Notice>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={isLoading}>
          Cancel
        </Button>
        <Button color="error" variant="contained" onClick={handleDelete} disabled={isLoading} data-testid="delete-list-confirm">
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
};
