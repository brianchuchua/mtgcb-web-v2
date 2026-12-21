'use client';

import AddIcon from '@mui/icons-material/Add';
import {
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  InputLabel,
  ListItemIcon,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import React, { useEffect, useMemo, useState } from 'react';
import { useGetCardsQuery } from '@/api/browse/browseApi';
import { useGetListsQuery, useSetCardOnListMutation } from '@/api/lists/listsApi';
import type { CardListMembership } from '@/api/lists/types';
import { DualQuantitySelector } from '@/components/shared/QuantitySelector';
import { Notice, noticeActionSx } from '@/components/ui/Notice';
import { quickAddQuantities } from '@/features/lists/addToList';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { CreateListDialog } from '@/features/lists/components/CreateListDialog';
import { ON_LIST_HEADER, PanelHalf } from '@/features/lists/components/OnListControl';
import {
  preselectedListId,
  reconcileLastList,
  rememberLastList,
  useCurrentUserId,
  useLastList,
} from '@/features/lists/lastList';
import { LIST_TYPE_INFO, quantityText } from '@/features/lists/listText';
import { LIST_QUANTITY_MAX } from '@/utils/validationLimits';

const NEW_LIST = 'new';

export interface AddToListCard {
  id: number;
  name: string;
  setName?: string;
  collectorNumber?: string;
  canBeFoil?: boolean;
  canBeNonFoil?: boolean;
}

interface AddCardToListDialogProps {
  open: boolean;
  onClose: () => void;
  card: AddToListCard;
  // The card's lists from card search. Undefined when the search did not ask for them.
  lists: CardListMembership[] | undefined;
  // Set when a list pill opened the dialog: it starts on that list.
  initialListId?: number | null;
}

// Puts a card on one list, or changes how many are on it. Shaped like the Add Card to Location
// dialog on purpose: one place to pick, the same quantity boxes, Cancel and Add. Choosing a list
// the card is already on turns it into an update, and 0 of both takes the card off.
export const AddCardToListDialog = ({ open, onClose, card, lists, initialListId = null }: AddCardToListDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [setCardOnList, { isLoading: isSaving }] = useSetCardOnListMutation();
  const { data: listsResponse, isLoading: isLoadingLists } = useGetListsQuery(undefined, { skip: !open });
  // In the order the API returns them.
  const allLists = useMemo(() => listsResponse?.data ?? [], [listsResponse?.data]);
  const userId = useCurrentUserId();
  const lastList = useLastList();

  // The lists are fresh here, so this is where a renamed or deleted "last list" gets caught.
  useEffect(() => {
    if (listsResponse?.data) reconcileLastList(userId, listsResponse.data);
  }, [listsResponse?.data, userId]);

  // Card search only carries the card's lists when the Lists display setting is on. With it off
  // the dialog asks for this one card itself.
  const { data: cardResponse, isLoading: isLoadingCard } = useGetCardsQuery(
    { id: String(card.id), limit: 1, offset: 0, select: ['id'], includeLists: true },
    { skip: !open || lists !== undefined },
  );
  const membership: CardListMembership[] | undefined = lists ?? cardResponse?.data?.cards?.[0]?.lists;

  const [selectedListId, setSelectedListId] = useState<number | ''>('');
  const [quantityReg, setQuantityReg] = useState(0);
  const [quantityFoil, setQuantityFoil] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [hasChosen, setHasChosen] = useState(false);
  // "Enable Foil Quantity?" and its non-foil twin, as in the location dialog and the collection
  // boxes: our data on finishes is sometimes wrong, so the owner can switch a box on.
  const [enabledNonFoil, setEnabledNonFoil] = useState(false);
  const [enabledFoil, setEnabledFoil] = useState(false);

  const isLoading = isLoadingLists || (lists === undefined && isLoadingCard) || membership === undefined;
  const existing = membership?.find((entry) => entry.listId === selectedListId);
  const isUpdating = Boolean(existing);

  // Each opening starts again: on the list whose pill was clicked, else the list used last.
  useEffect(() => {
    if (!open) {
      setHasChosen(false);
      setSelectedListId('');
      setEnabledNonFoil(false);
      setEnabledFoil(false);
      return;
    }
    if (hasChosen || isLoading) return;
    // From "Add to..." it starts on the list used last, unless the card is already on that one:
    // the dialog was opened to add, not to change.
    const usual = preselectedListId(allLists, lastList);
    const usualIsNew = usual !== null && !membership?.some((entry) => entry.listId === usual);
    const wanted = initialListId ?? (usualIsNew ? usual : null);
    setSelectedListId(wanted !== null && allLists.some((list) => list.id === wanted) ? wanted : '');
    setHasChosen(true);
  }, [open, hasChosen, isLoading, initialListId, allLists, lastList, membership]);

  // The boxes follow the list that is selected: what is on it, or one copy to add.
  const existingReg = existing?.quantityReg;
  const existingFoil = existing?.quantityFoil;
  const { canBeFoil, canBeNonFoil } = card;
  useEffect(() => {
    if (existingReg !== undefined && existingFoil !== undefined) {
      setQuantityReg(existingReg);
      setQuantityFoil(existingFoil);
    } else {
      const starting = quickAddQuantities({ canBeFoil, canBeNonFoil });
      setQuantityReg(starting.quantityReg);
      setQuantityFoil(starting.quantityFoil);
    }
  }, [selectedListId, existingReg, existingFoil, canBeFoil, canBeNonFoil]);

  const selectedList = allLists.find((list) => list.id === selectedListId);
  // The lists the card is on, apart from the one the boxes are for.
  const otherLists = (membership ?? []).filter((entry) => entry.listId !== selectedList?.id);
  const isRemoving = isUpdating && quantityReg + quantityFoil === 0;
  const unchanged = isUpdating && quantityReg === existingReg && quantityFoil === existingFoil;
  // A box is also on when the list already holds that finish, so it is not shown as a mistake.
  const overrideNonFoil = enabledNonFoil || (existingReg ?? 0) > 0;
  const overrideFoil = enabledFoil || (existingFoil ?? 0) > 0;
  // A finish our data says the card does not come in is only new to the list once: after that
  // the list holds it and it goes up and down like any other.
  const raisesOddReg = card.canBeNonFoil === false && quantityReg > 0 && (existingReg ?? 0) === 0;
  const raisesOddFoil = card.canBeFoil === false && quantityFoil > 0 && (existingFoil ?? 0) === 0;
  const addsMissingFinish = (raisesOddReg && !enabledNonFoil) || (raisesOddFoil && !enabledFoil);
  const allowAnyFinish = (raisesOddReg && enabledNonFoil) || (raisesOddFoil && enabledFoil);
  const canSave =
    Boolean(selectedList) &&
    !isSaving &&
    !unchanged &&
    !addsMissingFinish &&
    (isUpdating || quantityReg + quantityFoil > 0);

  const handleSave = async () => {
    if (!selectedList || !canSave) return;
    try {
      await setCardOnList({
        listId: selectedList.id,
        cardId: card.id,
        body: { quantityReg, quantityFoil, ...(allowAnyFinish ? { allowAnyFinish: true } : {}) },
      }).unwrap();
      if (isRemoving) {
        enqueueSnackbar(`Removed ${card.name} from ${selectedList.name}`, { variant: 'success' });
      } else {
        enqueueSnackbar(
          isUpdating ? `Updated ${card.name} on ${selectedList.name}` : `Added ${card.name} to ${selectedList.name}`,
          { variant: 'success' },
        );
        rememberLastList(selectedList);
      }
      onClose();
    } catch (caught) {
      enqueueSnackbar(apiErrorMessage(caught, 'Could not update the list'), { variant: 'error' });
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
        PaperProps={{ elevation: 0 }}
        // A click inside must not reach the card tile underneath and open the card.
        onClick={(event) => event.stopPropagation()}
        data-testid="add-to-list-dialog"
      >
        <DialogTitle>{isUpdating ? 'Change Quantity on List' : 'Add Card to List'}</DialogTitle>
        <DialogContent>
          {isLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Stack spacing={2}>
              {allLists.length === 0 ? (
                <Notice
                  kind="note"
                  data-testid="add-to-list-empty"
                  action={
                    <Button
                      size="small"
                      color="primary"
                      sx={noticeActionSx}
                      onClick={() => setIsCreateOpen(true)}
                      data-testid="add-to-list-create"
                    >
                      Create list
                    </Button>
                  }
                >
                  You have no lists yet.
                </Notice>
              ) : (
                <>
                  <Box>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {!isUpdating && 'Add '}
                      <Typography component="span" variant="body2" sx={{ fontWeight: 500, color: 'text.secondary' }}>
                        {card.name}
                        {card.setName && ` (${card.setName})`}
                      </Typography>{' '}
                      {isUpdating ? 'is on:' : 'to:'}
                    </Typography>

                    <FormControl fullWidth sx={{ mt: 1 }}>
                      <InputLabel id="add-to-list-select-label">Select List</InputLabel>
                      <Select
                        labelId="add-to-list-select-label"
                        label="Select List"
                        // A list made a moment ago is selected before it is in the options.
                        value={selectedList ? selectedListId : ''}
                        onChange={(event) => {
                          if (event.target.value === NEW_LIST) {
                            setIsCreateOpen(true);
                            return;
                          }
                          setSelectedListId(event.target.value as number);
                        }}
                        data-testid="add-to-list-select"
                        MenuProps={{ PaperProps: { sx: { maxHeight: 360 } } }}
                      >
                        {allLists.map((list) => (
                          <MenuItem
                            key={list.id}
                            value={list.id}
                            data-testid={`add-to-list-option-${list.id}`}
                            data-list-name={list.name}
                          >
                            {list.name}
                            {list.type !== 'plain' && (
                              <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                                ({LIST_TYPE_INFO[list.type].label})
                              </Typography>
                            )}
                          </MenuItem>
                        ))}
                        <Divider />
                        <MenuItem value={NEW_LIST} data-testid="add-to-list-new">
                          <ListItemIcon sx={{ minWidth: 32 }}>
                            <AddIcon fontSize="small" />
                          </ListItemIcon>
                          New List
                        </MenuItem>
                      </Select>
                    </FormControl>
                  </Box>

                  {/* Edged as on a list page, so the boxes are not taken for the collection's. A card
                      being added is not on the list yet, so its boxes say what they will do. */}
                  <PanelHalf
                    title={isUpdating ? ON_LIST_HEADER : 'How many to add'}
                    note={
                      isUpdating && selectedList && selectedList.type !== 'plain'
                        ? LIST_TYPE_INFO[selectedList.type].quantity
                        : undefined
                    }
                    colour="primary.main"
                    testId="add-to-list-quantities"
                  >
                    <DualQuantitySelector
                      regularValue={quantityReg}
                      foilValue={quantityFoil}
                      onRegularChange={setQuantityReg}
                      onFoilChange={setQuantityFoil}
                      canBeNonFoil={card.canBeNonFoil !== false}
                      canBeFoil={card.canBeFoil !== false}
                      maxRegular={LIST_QUANTITY_MAX}
                      maxFoil={LIST_QUANTITY_MAX}
                      size="medium"
                      orientation="horizontal"
                      overrideNonFoil={overrideNonFoil}
                      overrideFoil={overrideFoil}
                      onOverrideNonFoil={() => setEnabledNonFoil(true)}
                      onOverrideFoil={() => setEnabledFoil(true)}
                    />
                    {isRemoving && (
                      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                        With none of either, the card comes off the list.
                      </Typography>
                    )}
                  </PanelHalf>

                  {otherLists.length > 0 && (
                    <Box>
                      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
                        {selectedList ? 'Also on' : 'Already on'}
                      </Typography>
                      <Box
                        sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}
                        data-testid="add-to-list-membership"
                      >
                        {otherLists.map((entry, index) => (
                          // A click moves the boxes to that list.
                          <ButtonBase
                            key={entry.listId}
                            onClick={() => setSelectedListId(entry.listId)}
                            sx={{
                              display: 'flex',
                              width: '100%',
                              justifyContent: 'space-between',
                              gap: 2,
                              px: 1.5,
                              py: 0.75,
                              textAlign: 'left',
                              borderTop: index === 0 ? 0 : 1,
                              borderColor: 'divider',
                              '&:hover': { bgcolor: 'action.hover' },
                            }}
                            data-testid="add-to-list-other"
                            data-list-id={entry.listId}
                          >
                            <Typography variant="body2" component="span" sx={{ overflowWrap: 'anywhere' }}>
                              {entry.listName}
                            </Typography>
                            <Typography
                              variant="body2"
                              component="span"
                              color="text.secondary"
                              sx={{ whiteSpace: 'nowrap' }}
                            >
                              {quantityText(entry.quantityReg, entry.quantityFoil)}
                            </Typography>
                          </ButtonBase>
                        ))}
                      </Box>
                    </Box>
                  )}
                </>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            color={isRemoving ? 'error' : 'primary'}
            disabled={!canSave}
            data-testid="add-to-list-save"
          >
            {isRemoving ? 'Remove' : isUpdating ? 'Save' : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>
      {/* A list made from here is made for this card, so it comes back selected. */}
      <CreateListDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(created) => setSelectedListId(created.id)}
      />
    </>
  );
};
