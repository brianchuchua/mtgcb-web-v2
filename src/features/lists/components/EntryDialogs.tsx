'use client';

import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  ListItemText,
  Menu,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { useEffect, useMemo, useState } from 'react';
import {
  useCopyCardToListMutation,
  useCopyCardsToListMutation,
  useGetListsQuery,
  useClearCardBoughtMutation,
  useRemoveCardFromListMutation,
  useChangeListCardPrintingMutation,
  useGetListCardPrintingsQuery,
  useSetCardOnListMutation,
} from '@/api/lists/listsApi';
import type { ListCardPrinting, ListEntry, ListPriceType } from '@/api/lists/types';
import { cheapestPrinting, printingName, printingPrice } from '@/features/lists/printings';
import { useMoney } from '@/hooks/useMoney';
import { getCardImageUrl } from '@/utils/cards/getCardImageUrl';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { LIST_ENTRY_NOTE_MAX_LENGTH } from '@/utils/validationLimits';
import { NO_AUTOFILL } from '@/features/lists/noAutofill';
import { CardPanelHalves, type Finish } from '@/features/lists/components/OnListControl';
import { entryName, finishText } from '@/features/lists/listText';

export type EntryAction =
  | 'note'
  | 'quantity'
  | 'priority'
  | 'copy'
  | 'moveList'
  | 'remove'
  | 'clearBought'
  | 'moveTop'
  | 'moveUp'
  | 'moveDown'
  | 'moveBottom';

interface EntryRowMenuProps {
  anchorEl: HTMLElement | null;
  entry: ListEntry | null;
  onClose: () => void;
  onAction: (action: EntryAction, entry: ListEntry) => void;
  // A gift list whose owner can see what was marked as bought. They can clear a mark for
  // someone who made it by mistake and cannot undo it themselves.
  canClearBought?: boolean;
  // Set while the list is in "My order": which ways this card can still go among the cards
  // shown with it. Left out in every other sort, where moving a card would show nothing.
  move?: { up: boolean; down: boolean } | null;
}

// What the owner can do to one card on a list.
export const EntryRowMenu = ({ anchorEl, entry, onClose, onAction, canClearBought = false, move = null }: EntryRowMenuProps) => {
  const pick = (action: EntryAction) => () => {
    if (entry) onAction(action, entry);
    onClose();
  };

  return (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl && entry)}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      data-testid="list-entry-row-menu"
    >
      <MenuItem onClick={pick('note')} data-testid="entry-menu-note">
        <ListItemText>{entry?.note ? 'Edit note' : 'Add a note'}</ListItemText>
      </MenuItem>
      <MenuItem onClick={pick('quantity')} data-testid="entry-menu-quantity">
        <ListItemText>Quantity and printing</ListItemText>
      </MenuItem>
      <MenuItem onClick={pick('priority')} data-testid="entry-menu-priority">
        <ListItemText>Priority</ListItemText>
      </MenuItem>
      <MenuItem onClick={pick('copy')} data-testid="entry-menu-copy">
        <ListItemText>Copy to another list</ListItemText>
      </MenuItem>
      <MenuItem onClick={pick('moveList')} data-testid="entry-menu-move-list">
        <ListItemText>Move to another list</ListItemText>
      </MenuItem>
      {move && <Divider />}
      {move && (
        <MenuItem onClick={pick('moveTop')} disabled={!move.up} data-testid="entry-menu-move-top">
          <ListItemText>Move to top</ListItemText>
        </MenuItem>
      )}
      {move && (
        <MenuItem onClick={pick('moveUp')} disabled={!move.up} data-testid="entry-menu-move-up">
          <ListItemText>Move up</ListItemText>
        </MenuItem>
      )}
      {move && (
        <MenuItem onClick={pick('moveDown')} disabled={!move.down} data-testid="entry-menu-move-down">
          <ListItemText>Move down</ListItemText>
        </MenuItem>
      )}
      {move && (
        <MenuItem onClick={pick('moveBottom')} disabled={!move.down} data-testid="entry-menu-move-bottom">
          <ListItemText>Move to bottom</ListItemText>
        </MenuItem>
      )}
      {canClearBought && (entry?.boughtReg ?? 0) + (entry?.boughtFoil ?? 0) > 0 && (
        <MenuItem onClick={pick('clearBought')} data-testid="entry-menu-clear-bought">
          <ListItemText>Unmark as bought</ListItemText>
        </MenuItem>
      )}
      <Divider />
      <MenuItem onClick={pick('remove')} sx={{ color: 'error.main' }} data-testid="entry-menu-remove">
        <ListItemText>Remove from list</ListItemText>
      </MenuItem>
    </Menu>
  );
};

interface EntryDialogProps {
  listId: number;
  entry: ListEntry | null;
  onClose: () => void;
}

export const EntryNoteDialog = ({ listId, entry, onClose }: EntryDialogProps) => {
  const [setCardOnList, { isLoading }] = useSetCardOnListMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote(entry?.note ?? '');
    setError(null);
  }, [entry]);

  const handleSave = async () => {
    if (!entry) return;
    try {
      await setCardOnList({ listId, cardId: entry.cardId, body: { note: note.trim() || null } }).unwrap();
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not save the note.'));
    }
  };

  return (
    <Dialog open={Boolean(entry)} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 1 }} data-testid="entry-note-dialog">
      <DialogTitle>Note for {entry?.name}</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        <TextField
          label="Note"
          fullWidth
          multiline
          minRows={3}
          autoFocus
          value={note}
          onChange={(event) => setNote(event.target.value)}
          sx={{ mt: 1 }}
          helperText="Anyone you share the list with can read this."
          slotProps={{ htmlInput: { maxLength: LIST_ENTRY_NOTE_MAX_LENGTH, 'data-testid': 'entry-note-input', name: 'card-note', ...NO_AUTOFILL } }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={isLoading} onClick={handleSave} data-testid="entry-note-save">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// "Any printing", or one printing of the card picked from all of them. There used to be two
// radio buttons, and "This exact printing" meant whichever printing the card was first added as,
// which the page shows nowhere once an any-printing card is drawn as its cheapest printing.
const ANY = 'any';
// The dialog's halves keep the test ids they had before they were the panel's.
const DIALOG_IDS = {
  half: 'entry-quantity-half',
  boxes: 'entry-quantity-boxes',
  ownedLine: 'entry-quantity-owned',
  owned: 'entry-quantity-owned',
};
// How many printings the dropdown draws at once.
const PRINTINGS_SHOWN = 100;

interface PrintingOption {
  value: string;
  label: string;
  printing: ListCardPrinting | null;
}

interface EntryQuantityDialogProps extends EntryDialogProps {
  // The list as it is now. The dialog stays open across saves, so it reads the card from here.
  entries: ListEntry[];
  priceType?: ListPriceType;
  // The kind's word for the amount ("Want", "Offering"). Left out on a plain list.
  heading?: string;
  // The list counts what the owner holds, so the collection's half has its boxes.
  showOwned?: boolean;
  cardUrl?: (entry: ListEntry) => string;
  onQuantity: (entry: ListEntry, finish: Finish, quantity: number, allowAnyFinish?: boolean) => Promise<boolean>;
  onRemove: (entry: ListEntry) => void;
}

// The card's panel (OnListPopover) with a printing dropdown under it (option B of the dialog
// deck, 2026-12-18). The two halves are the panel's own, so every box saves as it is changed and
// there is no Save or Cancel: the one button is Done. Only the printing asks first, because
// changing it can join this card to another entry on the list.
export const EntryQuantityDialog = ({
  listId,
  entry: opened,
  entries,
  priceType,
  heading,
  showOwned,
  cardUrl,
  onQuantity,
  onRemove,
  onClose,
}: EntryQuantityDialogProps) => {
  const money = useMoney();
  const [setCardOnList, { isLoading: isSetting }] = useSetCardOnListMutation();
  const [changePrinting, { isLoading: isChanging }] = useChangeListCardPrintingMutation();
  // A card pinned to another printing is on the list under that printing's id from then on.
  const [cardId, setCardId] = useState<number | null>(null);
  const [kept, setKept] = useState<ListEntry | null>(null);
  // 'any', or the card id of one printing.
  const [choice, setChoice] = useState<string>(ANY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCardId(opened?.cardId ?? null);
    setKept(opened ?? null);
    setChoice(!opened || opened.printing === 'any' ? ANY : String(opened.cardId));
    setError(null);
    // Only when another card is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened?.cardId]);

  const live = entries.find((candidate) => candidate.cardId === (cardId ?? opened?.cardId));
  useEffect(() => {
    if (live) setKept(live);
  }, [live]);
  // Between a printing change and the list being read again the card is under neither id, so
  // the last one read is drawn.
  const entry = opened ? (live ?? kept ?? opened) : null;
  const { data: printingsData } = useGetListCardPrintingsQuery(
    { listId, cardId: entry?.cardId ?? 0, priceType },
    { skip: !entry },
  );

  // Until the printings arrive, the card's own printing is the one that can be shown.
  const printings: ListCardPrinting[] =
    printingsData?.data ??
    (entry
      ? [
          {
            cardId: entry.cardId,
            setName: entry.setName,
            setCode: entry.setCode,
            collectorNumber: entry.collectorNumber,
            canBeFoil: entry.canBeFoil,
            canBeNonFoil: entry.canBeNonFoil,
            priceReg: null,
            priceFoil: null,
            onList: false,
          },
        ]
      : []);
  const cheapest = cheapestPrinting(printings);
  const options: PrintingOption[] = [
    { value: ANY, label: 'Any printing', printing: null },
    ...printings.map((printing) => ({ value: String(printing.cardId), label: printingName(printing), printing })),
  ];
  const chosen = choice === ANY ? null : printings.find((printing) => String(printing.cardId) === choice);
  const pictured = chosen ?? cheapest ?? printings[0];
  // Kept the same object until the choice changes. The box puts its text back to the chosen
  // printing whenever this changes, which would wipe what is being typed when the printings
  // arrive or the list is read again.
  const selectedLabel = choice === ANY ? 'Any printing' : printingName(chosen);
  const selected = useMemo<PrintingOption>(
    () => ({ value: choice, label: selectedLabel, printing: null }),
    [choice, selectedLabel],
  );
  const current = !entry || entry.printing === 'any' ? ANY : String(entry.cardId);
  const isLoading = isSetting || isChanging;
  // The change is saved and the list has not been read again yet.
  const settling = Boolean(entry && cardId !== null && entry.cardId !== cardId);
  const asksPrinting = choice !== current && !settling;
  const joins = Boolean(chosen?.onList && chosen.cardId !== entry?.cardId);

  const applyPrinting = async () => {
    if (!entry) return;
    try {
      if (chosen && chosen.cardId !== entry.cardId) {
        await changePrinting({ listId, cardId: entry.cardId, printingCardId: chosen.cardId }).unwrap();
        setCardId(chosen.cardId);
      } else {
        await setCardOnList({
          listId,
          cardId: entry.cardId,
          body: { printing: choice === ANY ? 'any' : 'exact' },
        }).unwrap();
      }
      setError(null);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not change the printing.'));
    }
  };

  return (
    <Dialog open={Boolean(entry)} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 0 }} data-testid="entry-quantity-dialog">
      <DialogTitle sx={{ pb: 0.5 }}>
        {entry ? entryName(entry) : ''}
        <Typography variant="caption" color="text.secondary" component="div" data-testid="entry-quantity-printing">
          {entry?.printing === 'any' ? 'Any printing' : entry?.setName}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        {entry && (
          <Box sx={{ mt: 1 }}>
            <CardPanelHalves
              key={entry.cardId}
              entry={entry}
              heading={heading}
              showOwned={showOwned}
              cardUrl={cardUrl}
              onQuantity={onQuantity}
              onRemove={onRemove}
              ids={DIALOG_IDS}
            />
          </Box>
        )}

        <Typography variant="caption" fontWeight={600} color="text.secondary" component="div" sx={{ mt: 2.5, mb: 1.5 }}>
          Printing
        </Typography>
        <Stack direction="row" spacing={1.5} alignItems="center">
          {pictured && (
            <Box
              component="img"
              src={getCardImageUrl(String(pictured.cardId))}
              alt=""
              sx={{ width: 46, height: 64, borderRadius: '3px', flexShrink: 0 }}
              data-testid="entry-printing-image"
            />
          )}
<Autocomplete
            size="small"
            fullWidth
            disableClearable
            openOnFocus
            selectOnFocus
            options={options}
            value={selected}
            disabled={isLoading || settling}
            onChange={(_event, option) => setChoice(option.value)}
            isOptionEqualToValue={(option, value) => option.value === value.value}
            getOptionLabel={(option) => option.label}
            // Two printings can share a set name and number, so the label is not a key.
            getOptionKey={(option) => String(option.value)}
            // "Any printing" is always offered. A basic land has hundreds of printings, so only the
            // first of them are drawn and typing a set name finds the rest.
            filterOptions={(all, state) => {
              const typed = state.inputValue.trim().toLowerCase();
              const matches = all.filter((option) => option.printing && option.label.toLowerCase().includes(typed));
              return [all[0], ...matches.slice(0, PRINTINGS_SHOWN)];
            }}
            renderOption={(props, option) => {
              const { key, ...rest } = props as React.HTMLAttributes<HTMLLIElement> & { key: string };
              const price = option.printing ? printingPrice(option.printing, money) : cheapest ? printingPrice(cheapest, money) : null;
              return (
                <li key={key} {...rest} data-testid={`entry-printing-option-${option.value}`}>
                  <ListItemText
                    primary={option.label}
                    secondary={
                      option.printing
                        ? option.printing.onList
                          ? 'Already on this list'
                          : undefined
                        : cheapest
                          ? `Cheapest: ${printingName(cheapest)}`
                          : undefined
                    }
                  />
                  {price && <PrintingPrice>{price}</PrintingPrice>}
                </li>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                slotProps={{ htmlInput: { ...params.inputProps, 'aria-label': 'Printing', ...NO_AUTOFILL } }}
              />
            )}
            data-testid="entry-printing-select"
          />
        </Stack>
        {printings.length > PRINTINGS_SHOWN && (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }} data-testid="entry-printing-many">
            {printings.length} printings. Type a set name to find one.
          </Typography>
        )}
        {asksPrinting && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }} data-testid="entry-printing-confirm">
            <Typography variant="caption" color="text.secondary" component="div" sx={{ flex: 1 }} data-testid="entry-printing-ask">
              {joins
                ? 'That printing is already on this list. Changing adds these copies to it.'
                : `Change to ${selectedLabel}?`}
            </Typography>
            <Button size="small" disabled={isLoading} onClick={() => setChoice(current)} data-testid="entry-printing-cancel">
              Cancel
            </Button>
            <Button size="small" variant="contained" disabled={isLoading} onClick={applyPrinting} data-testid="entry-printing-apply">
              Change printing
            </Button>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose} data-testid="entry-quantity-done">
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const PrintingPrice = ({ children }: { children: React.ReactNode }) => (
  <Typography variant="body2" color="text.secondary" sx={{ pl: 2, whiteSpace: 'nowrap' }}>
    {children}
  </Typography>
);

// Copies one card to another list, or with `move` takes it there and off this one. Moving goes
// through the same endpoint the Select bar's "Move to List" uses, with this one card.
export const CopyEntryDialog = ({ listId, entry, onClose, move = false }: EntryDialogProps & { move?: boolean }) => {
  const { enqueueSnackbar } = useSnackbar();
  const { data } = useGetListsQuery(undefined, { skip: !entry });
  const [copyCardToList, { isLoading: isCopying }] = useCopyCardToListMutation();
  const [moveCardsToList, { isLoading: isMoving }] = useCopyCardsToListMutation();
  const isLoading = isCopying || isMoving;
  const [targetListId, setTargetListId] = useState<number | ''>('');
  const [error, setError] = useState<string | null>(null);

  const otherLists = (data?.data ?? []).filter((list) => list.id !== listId);

  useEffect(() => {
    setTargetListId('');
    setError(null);
  }, [entry]);

  const handleCopy = async () => {
    if (!entry || targetListId === '') return;
    try {
      if (move) await moveCardsToList({ listId, cardIds: [entry.cardId], targetListId, move: true }).unwrap();
      else await copyCardToList({ listId, cardId: entry.cardId, targetListId }).unwrap();
      const target = otherLists.find((list) => list.id === targetListId);
      enqueueSnackbar(`${move ? 'Moved' : 'Copied'} ${entry.name} to ${target?.name ?? 'the list'}`, {
        variant: 'success',
      });
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, move ? 'Could not move the card.' : 'Could not copy the card.'));
    }
  };

  return (
    <Dialog
      open={Boolean(entry)}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{ elevation: 1 }}
      data-testid={move ? 'entry-move-dialog' : 'entry-copy-dialog'}
    >
      <DialogTitle>
        {move ? 'Move' : 'Copy'} {entry?.name}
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
              <InputLabel id="copy-entry-list-label">List</InputLabel>
              <Select
                labelId="copy-entry-list-label"
                label="List"
                value={targetListId}
                onChange={(event) => setTargetListId(event.target.value as number)}
                data-testid="entry-copy-select"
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
                ? 'Takes the quantity, printing and note to that list and removes the card from this one.'
                : 'Copies the quantity, printing and note.'}{' '}
              If the card is already on that list, the quantity is added.
            </Typography>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={isLoading || targetListId === ''}
          onClick={handleCopy}
          data-testid="entry-copy-save"
        >
          {move ? 'Move' : 'Copy'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export const RemoveEntryDialog = ({ listId, entry, onClose }: EntryDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [removeCardFromList, { isLoading }] = useRemoveCardFromListMutation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [entry]);

  const handleRemove = async () => {
    if (!entry) return;
    try {
      await removeCardFromList({ listId, cardId: entry.cardId }).unwrap();
      // Copying and moving a card say so, and so does removing several at once.
      enqueueSnackbar(`Removed ${entry.name}`, { variant: 'success' });
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not remove the card.'));
    }
  };

  return (
    <Dialog open={Boolean(entry)} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 1 }} data-testid="entry-remove-dialog">
      <DialogTitle>Remove {entry?.name}?</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        <Typography variant="body2">
          It comes off this list{entry?.note ? ', along with its note' : ''}. Your collection is not changed.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="error" disabled={isLoading} onClick={handleRemove} data-testid="entry-remove-confirm">
          Remove
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// The owner clears what visitors marked as bought on one card. A visitor can only undo their own
// mark, from the browser they made it in, so this is the way out when they cannot.
export const ClearBoughtDialog = ({ listId, entry, onClose }: EntryDialogProps) => {
  const [clearCardBought, { isLoading }] = useClearCardBoughtMutation();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [entry]);

  const handleClear = async () => {
    if (!entry) return;
    try {
      await clearCardBought({ listId, cardId: entry.cardId }).unwrap();
      onClose();
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not unmark that.'));
    }
  };

  return (
    <Dialog open={Boolean(entry)} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ elevation: 1 }} data-testid="entry-clear-bought-dialog">
      <DialogTitle>Unmark {entry?.name} as bought?</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        <Typography variant="body2">
          <span data-testid="entry-clear-bought-amount">
            Marked as bought: {finishText(entry?.boughtReg ?? 0, entry?.boughtFoil ?? 0)}.
          </span>{' '}
          Unmarking it
          shows the card as still wanted to everyone with the link, so only do this if it was marked by mistake.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={isLoading} onClick={handleClear} data-testid="entry-clear-bought-confirm">
          Unmark
        </Button>
      </DialogActions>
    </Dialog>
  );
};
