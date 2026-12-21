import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField } from '@mui/material';
import { useSnackbar } from 'notistack';
import React, { FormEvent, useState } from 'react';
import { useCreateLocationMutation } from '@/api/locations/locationsApi';
import { LocationHierarchy } from '@/api/locations/types';

const NAME_MAX = 255;
const NO_PARENT = '';

// A location made without leaving what the owner was doing, as "New list" is for lists.
// The Locations page has the full form, with a description.
export const NewLocationDialog = ({ open, locations, onClose, onCreated }: NewLocationDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [createLocation, { isLoading }] = useCreateLocationMutation();
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<number | ''>(NO_PARENT);

  const close = () => {
    setName('');
    setParentId(NO_PARENT);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const trimmed = name.trim();
    if (!trimmed || isLoading) return;
    try {
      const result = await createLocation({ name: trimmed, parentId: parentId || undefined }).unwrap();
      const created = result?.data;
      enqueueSnackbar(`Created ${trimmed}`, { variant: 'success' });
      setName('');
      setParentId(NO_PARENT);
      if (created?.id) onCreated(created.id);
      else onClose();
    } catch (error: any) {
      enqueueSnackbar(error?.data?.error?.message || 'Could not create the location.', { variant: 'error' });
    }
  };

  return (
    <Dialog open={open} onClose={close} maxWidth="xs" fullWidth PaperProps={{ elevation: 0 }}>
      <form onSubmit={submit} noValidate data-testid="new-location-form">
        <DialogTitle>New Location</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              autoFocus
              fullWidth
              label="Location name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., Blue Binder, Trade Box"
              slotProps={{ htmlInput: { maxLength: NAME_MAX, 'data-testid': 'new-location-name' } }}
            />
            {locations.length > 0 && (
              <FormControl fullWidth>
                <InputLabel id="new-location-parent-label">Inside (optional)</InputLabel>
                <Select
                  labelId="new-location-parent-label"
                  label="Inside (optional)"
                  value={parentId}
                  onChange={(event) => setParentId(event.target.value as number | '')}
                  data-testid="new-location-parent"
                >
                  <MenuItem value={NO_PARENT}>
                    <em>None</em>
                  </MenuItem>
                  {parentOptions(locations)}
                </Select>
              </FormControl>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!name.trim() || isLoading} data-testid="new-location-submit">
            Create
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

interface NewLocationDialogProps {
  open: boolean;
  locations: LocationHierarchy[];
  onClose: () => void;
  onCreated: (locationId: number) => void;
}

const parentOptions = (locations: LocationHierarchy[], depth = 0): React.ReactNode[] =>
  locations.flatMap((location) => [
    <MenuItem key={location.id} value={location.id}>
      {'\u00A0\u00A0'.repeat(depth * 2)}
      {depth > 0 ? '└ ' : ''}
      {location.name}
    </MenuItem>,
    ...parentOptions(location.children ?? [], depth + 1),
  ]);
