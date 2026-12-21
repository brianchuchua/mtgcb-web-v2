'use client';

import AddIcon from '@mui/icons-material/Add';
import ListIcon from '@mui/icons-material/FormatListBulleted';
import RemoveIcon from '@mui/icons-material/Remove';
import {
  Box,
  Button,
  Collapse,
  FormControl,
  IconButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import { useSnackbar } from 'notistack';
import React, { useEffect, useState } from 'react';
import { useGetListsQuery, useMassAddCardsToListMutation } from '@/api/lists/listsApi';
import type { MassAddListCardsResult } from '@/api/lists/types';
import { TOOLBAR_BUTTON_HEIGHT, TOOLBAR_ICON_BUTTON_WIDTH } from '@/components/pagination/toolbarButtonSize';
import {
  buildMassAddRequests,
  canSubmitMassAdd,
  cardIdsOnPage,
  massAddDescription,
  massAddResultMessage,
  mergeMassAddResults,
} from '@/features/lists/addToList';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { CreateListDialog } from '@/features/lists/components/CreateListDialog';
import { preselectedListId, rememberLastList, useLastList } from '@/features/lists/lastList';
import { LIST_QUANTITY_MAX, LIST_QUANTITY_MIN, clampListQuantity } from '@/utils/validationLimits';

// Adds every card on the page to one list. Made the same way as MassUpdateLocationPanel.
export const MassAddToListPanel = ({ isOpen, cardIds, onClose, spaceAbove = false }: MassAddToListPanelProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [listId, setListId] = useState<number | null>(null);
  const [quantityReg, setQuantityReg] = useState(1);
  const [quantityFoil, setQuantityFoil] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [hasPreselected, setHasPreselected] = useState(false);

  const { data: listsResponse, isLoading: isLoadingLists } = useGetListsQuery(undefined, { skip: !isOpen });
  const [massAddCardsToList] = useMassAddCardsToListMutation();
  const lists = listsResponse?.data ?? [];
  const list = lists.find((option) => option.id === listId) ?? null;
  const pageCardIds = cardIdsOnPage(cardIds.map((id) => ({ id })));
  const cardCount = pageCardIds.length;

  useEffect(() => {
    if (!isOpen) {
      setListId(null);
      setQuantityReg(1);
      setQuantityFoil(0);
      setHasPreselected(false);
    }
  }, [isOpen]);

  // Opens on the list last used, or on the only list there is. Once per opening, so picking
  // another list afterwards is not undone.
  const lastList = useLastList();
  const lastListId = lastList?.id ?? null;
  const loadedLists = listsResponse?.data;
  useEffect(() => {
    if (!isOpen || hasPreselected || !loadedLists) return;
    setHasPreselected(true);
    const preselected = preselectedListId(loadedLists, lastListId === null ? null : { userId: 0, id: lastListId, name: '' });
    if (preselected !== null) setListId((current) => current ?? preselected);
  }, [isOpen, hasPreselected, loadedLists, lastListId]);

  const handleSubmit = async () => {
    if (!list || !canSubmitMassAdd(list.id, quantityReg, quantityFoil)) return;
    const requests = buildMassAddRequests(pageCardIds, quantityReg, quantityFoil);
    if (requests.length === 0) {
      enqueueSnackbar('No cards on this page to add', { variant: 'error' });
      return;
    }

    setIsSaving(true);
    const results: MassAddListCardsResult[] = [];
    try {
      for (const body of requests) {
        const response = await massAddCardsToList({ listId: list.id, body }).unwrap();
        if (response.data) results.push(response.data);
      }
      const { message, variant } = massAddResultMessage(mergeMassAddResults(results), list.name);
      enqueueSnackbar(message, variant === 'warning' ? { variant, autoHideDuration: 8000 } : { variant });
      rememberLastList(list);
      onClose();
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, 'Could not add the cards to the list'), { variant: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Collapse in={isOpen}>
      <StyledPaper elevation={0} data-testid="mass-add-list-panel" sx={spaceAbove ? { mt: 2 } : undefined}>
        <Typography variant="subtitle1" fontWeight="500" sx={{ textAlign: 'center', mb: 0.5 }}>
          Add {cardCount} Card{cardCount !== 1 ? 's' : ''} on this Page to a List
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', display: 'block', mb: 1.5 }}>
          Adds every card on this page of results.
        </Typography>

        <Stack spacing={1}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mb: 0.5 }}>
              Select List
            </Typography>
            <FormControl size="small" sx={{ minWidth: 250, maxWidth: '100%' }}>
              <Select
                value={listId ?? ''}
                onChange={(event) => setListId(event.target.value === '' ? null : Number(event.target.value))}
                displayEmpty
                disabled={isSaving || isLoadingLists}
                data-testid="mass-add-list-select"
                MenuProps={{ slotProps: { paper: { sx: { maxHeight: 320 } } } }}
                sx={{
                  height: '36px',
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: (theme) => theme.palette.divider,
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: (theme) => theme.palette.divider,
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: (theme) => theme.palette.primary.main,
                    borderWidth: 1,
                  },
                }}
              >
                <MenuItem value="" disabled>
                  <em>Select a list</em>
                </MenuItem>
                {lists.map((option) => (
                  <MenuItem key={option.id} value={option.id} data-testid={`mass-add-list-option-${option.id}`}>
                    {option.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setIsCreateOpen(true)}
              disabled={isSaving}
              data-testid="mass-add-list-new"
              sx={{ mt: 0.5 }}
            >
              New List
            </Button>
          </Box>

          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mb: 1 }}>
              Quantity to add of each card
            </Typography>
            <Stack direction="row" spacing={1} justifyContent="center">
              <QuantityBox
                label="Regular"
                value={quantityReg}
                onChange={setQuantityReg}
                disabled={isSaving}
                testId="mass-add-list-quantity-regular"
              />
              <QuantityBox
                label="Foil"
                value={quantityFoil}
                onChange={setQuantityFoil}
                disabled={isSaving}
                testId="mass-add-list-quantity-foil"
              />
            </Stack>
          </Box>

          <Box sx={{ mt: 2, p: 1.5, borderRadius: 1, textAlign: 'center' }}>
            <Typography
              variant="body2"
              color="textSecondary"
              fontWeight="medium"
              style={{ fontStyle: 'italic' }}
              data-testid="mass-add-list-description"
            >
              {massAddDescription(cardCount, list?.name ?? null, quantityReg, quantityFoil)}
            </Typography>
          </Box>

          {/* Always there, so Apply does not move when a list is picked. */}
          <Box
            sx={{
              mt: 1,
              p: 1,
              borderRadius: 1,
              border: (theme) => `1px solid ${theme.palette.info.main}`,
              backgroundColor: (theme) => theme.palette.info.light + '10',
            }}
          >
            <Typography variant="caption" color="info.main" sx={{ display: 'block', textAlign: 'center' }}>
              Cards already on the list get the quantity added to what they have.
            </Typography>
          </Box>

          <Stack direction="row" spacing={1} justifyContent="center">
            <Button variant="outlined" size="small" onClick={onClose} disabled={isSaving} data-testid="mass-add-list-cancel">
              Cancel
            </Button>
            <Button
              variant="contained"
              color="primary"
              size="small"
              onClick={handleSubmit}
              disabled={!canSubmitMassAdd(list?.id ?? null, quantityReg, quantityFoil) || isSaving || cardCount === 0}
              data-testid="mass-add-list-apply"
            >
              Apply
            </Button>
          </Stack>
        </Stack>
      </StyledPaper>
      <CreateListDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(created) => setListId(created.id)}
      />
    </Collapse>
  );
};

interface MassAddToListPanelProps {
  isOpen: boolean;
  cardIds: number[];
  onClose: () => void;
  spaceAbove?: boolean;
}

export const MASS_ADD_LABEL = 'Add all to a list';

// The entry of a More actions menu that opens the panel.
export const MassAddToListMenuItem = ({ onClick }: { onClick: () => void }) => (
  <MenuItem onClick={onClick} data-testid="more-actions-lists">
    <ListItemIcon>
      <ListIcon fontSize="small" />
    </ListItemIcon>
    <ListItemText>{MASS_ADD_LABEL}</ListItemText>
  </MenuItem>
);

// Browse pages have no More actions menu of their own, so the panel gets its own toolbar button.
// Narrow screens show the icon alone, like the view buttons beside it.
export const AddAllToListButton = ({ onClick }: { onClick: () => void }) => {
  const isSmallScreen = useMediaQuery('(max-width:1199px)');
  return (
    <Tooltip title={isSmallScreen ? MASS_ADD_LABEL : ''}>
      <Button
        size="small"
        variant="outlined"
        onClick={onClick}
        aria-label={MASS_ADD_LABEL}
        startIcon={isSmallScreen ? undefined : <ListIcon />}
        data-testid="browse-add-all-to-list"
        sx={{
          height: TOOLBAR_BUTTON_HEIGHT,
          minWidth: isSmallScreen ? TOOLBAR_ICON_BUTTON_WIDTH : undefined,
          px: isSmallScreen ? 1 : undefined,
          whiteSpace: 'nowrap',
        }}
      >
        {isSmallScreen ? <ListIcon /> : 'Add all to list'}
      </Button>
    </Tooltip>
  );
};

interface QuantityBoxProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
  testId: string;
}

const QuantityBox = ({ label, value, onChange, disabled, testId }: QuantityBoxProps) => (
  <Box>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mb: 0.5 }}>
      {label}
    </Typography>
    <QuantityContainer>
      <QuantityLeftButton
        size="small"
        aria-label={`One fewer ${label.toLowerCase()}`}
        onMouseDown={(event) => {
          event.preventDefault();
          event.currentTarget.blur();
          onChange(clampListQuantity(value - 1));
        }}
        disabled={disabled || value <= LIST_QUANTITY_MIN}
        tabIndex={-1}
        disableFocusRipple
      >
        <RemoveIcon />
      </QuantityLeftButton>
      <QuantityInput
        type="number"
        value={value}
        onChange={(event) => onChange(clampListQuantity(parseInt(event.target.value, 10) || 0))}
        slotProps={{
          htmlInput: {
            min: LIST_QUANTITY_MIN,
            max: LIST_QUANTITY_MAX,
            'aria-label': `${label} quantity`,
            'data-testid': testId,
          },
        }}
        size="small"
        disabled={disabled}
      />
      <QuantityRightButton
        size="small"
        aria-label={`One more ${label.toLowerCase()}`}
        onMouseDown={(event) => {
          event.preventDefault();
          event.currentTarget.blur();
          onChange(clampListQuantity(value + 1));
        }}
        disabled={disabled || value >= LIST_QUANTITY_MAX}
        tabIndex={-1}
        disableFocusRipple
      >
        <AddIcon />
      </QuantityRightButton>
    </QuantityContainer>
  </Box>
);

const StyledPaper = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(1),
  margin: '0 auto',
  marginTop: theme.spacing(0),
  marginBottom: theme.spacing(0),
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${theme.palette.divider}`,
  maxWidth: 500,
  [theme.breakpoints.down('sm')]: {
    marginTop: theme.spacing(1),
  },
}));

const QuantityContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  '&:focus-within': {
    '& button': {
      borderColor: theme.palette.primary.main,
    },
  },
}));

const QuantityInput = styled(TextField)(({ theme }) => ({
  '& .MuiOutlinedInput-input': {
    padding: '6px 12px',
    textAlign: 'center',
    fontSize: '0.875rem',
    height: '24px',
    boxSizing: 'border-box',
  },
  '& .MuiOutlinedInput-root': {
    height: '36px',
    borderRadius: 0,
    '& fieldset': {
      borderLeft: 'none',
      borderRight: 'none',
      borderColor: theme.palette.divider,
      transition: 'border-color 0.2s',
    },
    '&:hover fieldset': {
      borderColor: theme.palette.divider,
    },
    '&.Mui-focused fieldset': {
      borderColor: theme.palette.primary.main,
      borderWidth: 1,
    },
  },
  '& input[type="number"]::-webkit-inner-spin-button, & input[type="number"]::-webkit-outer-spin-button': {
    WebkitAppearance: 'none',
    margin: 0,
  },
  '& input[type="number"]': {
    MozAppearance: 'textfield',
  },
  width: '80px',
}));

const QuantityButton = styled(IconButton)(({ theme }) => ({
  padding: '6px',
  height: '36px',
  width: '36px',
  borderRadius: 0,
  border: `1px solid ${theme.palette.divider}`,
  transition: 'all 0.2s',
  backgroundColor: theme.palette.background.paper,
  '&:hover': {
    backgroundColor: theme.palette.action.hover,
    borderColor: theme.palette.divider,
  },
  '&.Mui-disabled': {
    borderColor: theme.palette.divider,
  },
  '& .MuiSvgIcon-root': {
    fontSize: '1rem',
  },
}));

const QuantityLeftButton = styled(QuantityButton)(({ theme }) => ({
  borderTopLeftRadius: theme.shape.borderRadius,
  borderBottomLeftRadius: theme.shape.borderRadius,
  borderRight: 'none',
}));

const QuantityRightButton = styled(QuantityButton)(({ theme }) => ({
  borderTopRightRadius: theme.shape.borderRadius,
  borderBottomRightRadius: theme.shape.borderRadius,
  borderLeft: 'none',
}));
