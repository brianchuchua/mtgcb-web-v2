'use client';

import CloseIcon from '@mui/icons-material/Close';
import ListIcon from '@mui/icons-material/FormatListBulleted';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TableCell,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import React, { useState } from 'react';
import { useRemoveCardFromListMutation } from '@/api/lists/listsApi';
import type { CardListMembership } from '@/api/lists/types';
import { listPillsFor } from '@/features/lists/addToList';
import { AddCardToListDialog, AddToListCard } from '@/features/lists/components/AddCardToListDialog';
import { useListsDisplay } from '@/features/lists/useListsDisplay';

const addChipSx = {
  cursor: 'pointer',
  color: 'text.secondary',
  borderColor: 'divider',
  '&:hover': { backgroundColor: 'action.hover', borderColor: 'text.secondary' },
};

// The list pills for one card and the "Add to..." chip. Renders as loose chips so it can share a
// wrapping row with the location pills.
//
// A pill only ever names a list the card is on, the way a location pill does, and opens the
// dialog on that list. There is no chip that offers a list the card is not on. "Add to..." asks
// Location or List when the card can go in a location, and otherwise goes straight to List.
export const CardListsControl = ({
  card,
  lists,
  showPills,
  showAdd = true,
  addLabel,
  hasOtherPills = false,
  onAddLocation,
  locationDisabled,
}: CardListsControlProps) => {
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  // null is closed. A list id opens the dialog on that list, 0 on none in particular.
  const [dialogListId, setDialogListId] = useState<number | null>(null);
  const [hasOpened, setHasOpened] = useState(false);
  // The list whose X was clicked. Kept while the dialog closes so its words do not empty.
  const [removing, setRemoving] = useState<CardListMembership | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeCardFromList, { isLoading: isRemoving }] = useRemoveCardFromListMutation();
  const { enqueueSnackbar } = useSnackbar();
  const { named, moreCount } = listPillsFor(showPills ? lists : []);
  const hasPills = hasOtherPills || named.length > 0;

  const openDialog = (listId = 0) => {
    setHasOpened(true);
    setDialogListId(listId);
  };

  const openFromPill = (listId: number) => (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    openDialog(listId);
  };

  const handleAdd = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    if (onAddLocation) {
      setMenuAnchorEl(event.currentTarget);
    } else {
      openDialog();
    }
  };

  const closeMenu = () => setMenuAnchorEl(null);

  const askRemove = (list: CardListMembership) => (event: React.SyntheticEvent) => {
    event.stopPropagation();
    setRemoving(list);
    setRemoveOpen(true);
  };

  const confirmRemove = async () => {
    if (!removing) return;
    try {
      await removeCardFromList({ listId: removing.listId, cardId: card.id }).unwrap();
      enqueueSnackbar(`Removed ${card.name} from ${removing.listName}`, { variant: 'success' });
      setRemoveOpen(false);
    } catch (caught) {
      const message = (caught as { data?: { error?: { message?: string } } })?.data?.error?.message;
      enqueueSnackbar(message || 'Could not remove the card.', { variant: 'error' });
    }
  };

  return (
    <>
      {named.map((list) => (
        <Chip
          key={list.listId}
          size="small"
          icon={<ListIcon sx={{ fontSize: '14px !important' }} />}
          onClick={openFromPill(list.listId)}
          // The same X a location pill has. It asks first.
          onDelete={askRemove(list)}
          deleteIcon={
            <IconButton
              size="small"
              aria-label={`Remove from ${list.listName}`}
              sx={{ padding: 0, ml: 0.5 }}
              data-testid="list-pill-remove"
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          }
          data-testid="list-pill"
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
              <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {list.listName}
              </Box>
              <span style={{ opacity: 0.7, fontSize: '0.875em' }}>
                {list.quantityReg > 0 && `${list.quantityReg}R`}
                {list.quantityReg > 0 && list.quantityFoil > 0 && '/'}
                {list.quantityFoil > 0 && `${list.quantityFoil}F`}
              </span>
            </Box>
          }
          sx={{
            cursor: 'pointer',
            maxWidth: '100%',
            '& .MuiChip-deleteIcon': { color: 'text.secondary', '&:hover': { color: 'error.main' } },
          }}
        />
      ))}
      {moreCount > 0 && (
        <Chip
          size="small"
          label={`+${moreCount} more`}
          onClick={openFromPill(0)}
          data-testid="list-pill-more"
          sx={{ cursor: 'pointer' }}
        />
      )}
      {showAdd && (
        <Chip
          label={hasPills ? '+' : addLabel}
          aria-label={addLabel}
          size="small"
          variant="outlined"
          onClick={handleAdd}
          data-testid="add-to-chip"
          sx={addChipSx}
        />
      )}
      {onAddLocation && (
        <Menu
          anchorEl={menuAnchorEl}
          open={Boolean(menuAnchorEl)}
          onClose={closeMenu}
          onClick={(event) => event.stopPropagation()}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          transformOrigin={{ vertical: 'top', horizontal: 'center' }}
          data-testid="add-to-menu"
        >
          <MenuItem
            disabled={locationDisabled}
            onClick={() => {
              closeMenu();
              onAddLocation();
            }}
            data-testid="add-to-location"
          >
            <ListItemIcon>
              <LocationOnIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary="Location"
              secondary={locationDisabled ? 'None of this card in your collection' : undefined}
            />
          </MenuItem>
          <MenuItem
            onClick={() => {
              closeMenu();
              openDialog();
            }}
            data-testid="add-to-list"
          >
            <ListItemIcon>
              <ListIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="List" />
          </MenuItem>
        </Menu>
      )}
      <Dialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        onClick={(event) => event.stopPropagation()}
        maxWidth="xs"
        fullWidth
        PaperProps={{ elevation: 0 }}
        data-testid="list-pill-remove-dialog"
      >
        <DialogTitle>
          Remove {card.name} from {removing?.listName}?
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" component="div">
            It comes off this list, along with any note. Your collection is not changed.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={isRemoving}
            onClick={confirmRemove}
            data-testid="list-pill-remove-confirm"
          >
            Remove
          </Button>
        </DialogActions>
      </Dialog>
      {hasOpened && (
        <AddCardToListDialog
          open={dialogListId !== null}
          onClose={() => setDialogListId(null)}
          card={card}
          lists={lists}
          initialListId={dialogListId || null}
        />
      )}
    </>
  );
};

interface CardListsControlProps {
  card: AddToListCard;
  lists: CardListMembership[] | undefined;
  showPills: boolean;
  // False hides the "Add to..." chip and leaves the pills (the tile's gear setting).
  showAdd?: boolean;
  addLabel: string;
  // True when the row already shows pills of another kind, so the chip shrinks to "+".
  hasOtherPills?: boolean;
  onAddLocation?: () => void;
  locationDisabled?: boolean;
}

// The Lists column of the card table. Only rendered for a logged-in user with the column on.
export const CardListsTableCell = ({ card, lists }: CardListsTableCellProps) => {
  const { isLoggedIn } = useListsDisplay();
  return (
    <TableCell sx={{ maxWidth: '300px', verticalAlign: 'middle' }} data-testid="card-lists-cell">
      {isLoggedIn && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, justifyContent: 'center' }}>
          <CardListsControl card={card} lists={lists} showPills addLabel="Add to list" />
        </Box>
      )}
    </TableCell>
  );
};

interface CardListsTableCellProps {
  card: AddToListCard;
  lists: CardListMembership[] | undefined;
}
