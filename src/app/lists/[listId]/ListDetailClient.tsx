'use client';

import {
  Add as AddIcon,
  Checklist as ChecklistIcon,
  Close as CloseIcon,
  InfoOutlined as InfoOutlinedIcon,
  ContentPaste as ContentPasteIcon,
  GridView as GridViewIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Share as ShareIcon,
  ShoppingCart as ShoppingCartIcon,
  TableRows as TableRowsIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  CircularProgress,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Popover,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type SnackbarKey, useSnackbar } from 'notistack';
import { useRef, useState } from 'react';
import {
  useGetListQuery,
  useMoveCardOnListMutation,
  useCheckCardsOnListMutation,
  useSetCardOnListMutation,
} from '@/api/lists/listsApi';
import type {
  ListDetail,
  ListEntry,
  ListPriceType,
  ListSortBy,
  ListSortDirection,
  SetListCardRequest,
} from '@/api/lists/types';
import CardSettingsPanel from '@/components/cards/CardSettingsPanel';
import { CollectionProgressBar } from '@/components/collections/CollectionProgressBar';
import { Notice, noticeActionSx } from '@/components/ui/Notice';
import Breadcrumbs from '@/components/ui/breadcrumbs';
import { ListSortChoice, useListSort, useListViewMode, usePriceType } from '@/contexts/DisplaySettingsContext';
import { apiErrorMessage, apiErrorStatus } from '@/features/lists/apiErrorMessage';
import { AddCardBox } from '@/features/lists/components/AddCardBox';
import { BulkAction, BulkCopyDialog, BulkRemoveDialog } from '@/features/lists/components/BulkEntryDialogs';
import { BuyListDialog } from '@/features/lists/components/BuyListDialog';
import {
  ClearBoughtDialog,
  CopyEntryDialog,
  EntryAction,
  EntryNoteDialog,
  EntryQuantityDialog,
  EntryRowMenu,
  RemoveEntryDialog,
} from '@/features/lists/components/EntryDialogs';
import { EntryGrid } from '@/features/lists/components/EntryGrid';
import { EntryTable, Finish } from '@/features/lists/components/EntryTable';
import { ListSettingsDialog } from '@/features/lists/components/ListSettingsDialog';
import { ListTags } from '@/features/lists/components/ListTags';
import { OnListPopover } from '@/features/lists/components/OnListControl';
import { OwnedEdit, ownedEditAt } from '@/features/lists/components/OwnedControl';
import { PasteListDialog } from '@/features/lists/components/PasteListDialog';
import { PriorityMenu } from '@/features/lists/components/PriorityTag';
import { COMPACT_BUTTON, PrintListButton } from '@/features/lists/components/PrintListButton';
import { ShareListDialog, listShareUrl } from '@/features/lists/components/ShareListDialog';
import { entryCardUrl } from '@/features/lists/entryTile';
import { collectionOfferForMany } from '@/features/lists/collectionOffer';
import { buyTotals, isEntryDone, isTracked, panelEditsOwned } from '@/features/lists/listMath';
import { useUpdateCollectionMutation } from '@/api/collections/collectionsApi';
import { MoveWhere, applyOrder, moveInGroup, planMove, sameOrder } from '@/features/lists/listOrder';
import { LIST_TYPE_INFO, cardCount, priceTypeText } from '@/features/lists/listText';
import { useMoney } from '@/hooks/useMoney';
import { useListCardSettingGroups } from '@/features/lists/useListCardSettingGroups';
import { useIsPhone } from '@/features/lists/useIsPhone';
import { ListSortControls } from '@/features/lists/components/ListSortControls';
import { parseSort, sortParams } from '@/features/lists/sortFields';
import { type ListTab, ListTabs, shownTab } from '@/features/lists/components/ListTabs';
import { useAuth } from '@/hooks/useAuth';
import { LIST_CARDS_MAX, LIST_MASS_CARD_IDS_MAX, SEARCH_TEXT_MAX_LENGTH } from '@/utils/validationLimits';

type DialogName = 'share' | 'buy' | 'settings' | 'paste';

// The API sorts the list. The page only says which order it wants.
const SORT_FIELD_ORDER = ['name', 'collector', 'rarity', 'priority', 'manual', 'price', 'added'] as const;

// A box to find a card on the list shows once the list is long enough to need one.
const FIND_FROM = 9;

// /lists/:id is the owner's page and nobody else's: a list is shown to other people only by
// its share link (/lists/shared/<token>). Public lists were removed on 2026-12-17.
export function ListDetailClient() {
  const params = useParams<{ listId: string }>();
  const listId = /^\d{1,10}$/.test(params?.listId ?? '') ? Number(params?.listId) : 0;
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [displayPriceType] = usePriceType();
  const priceType = displayPriceType.toLowerCase() as ListPriceType;
  const [revealBought, setRevealBought] = useState(false);
  const [sort] = useListSort();
  const { sortBy, sortDirection } = sortParams(sort);

  const own = useGetListQuery(
    { listId, priceType, revealBought, sortBy, sortDirection },
    { skip: !listId || isAuthLoading || !isAuthenticated },
  );
  const notMine = !isAuthLoading && (!isAuthenticated || apiErrorStatus(own.error) === 404);

  if (!listId) {
    return <ListNotFound />;
  }
  if (isAuthLoading || own.isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }
  if (own.data?.data && !notMine) {
    return (
      <OwnerListView
        list={own.data.data}
        revealBought={revealBought}
        onRevealBought={setRevealBought}
        onReload={own.refetch}
      />
    );
  }
  if (own.error && !notMine) {
    return (
      <Notice kind="error" data-testid="list-error">
        Could not load this list. Try again later.
      </Notice>
    );
  }
  return <ListNotFound />;
}

const ListNotFound = () => (
  <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="list-not-found">
    <Typography variant="h6" color="text.secondary" gutterBottom>
      List not found
    </Typography>
    <Typography variant="body2" color="text.secondary">
      It may have been deleted or it is private.
    </Typography>
  </Paper>
);

interface OwnerListViewProps {
  list: ListDetail;
  revealBought: boolean;
  onRevealBought: (reveal: boolean) => void;
  onReload: () => Promise<unknown>;
}

const OwnerListView = ({ list, revealBought, onRevealBought, onReload }: OwnerListViewProps) => {
  const router = useRouter();
  const money = useMoney();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const [setCardOnList] = useSetCardOnListMutation();
  const [updateCollection] = useUpdateCollectionMutation();
  const [checkCardsOnList] = useCheckCardsOnListMutation();
  const [checkingSelected, setCheckingSelected] = useState(false);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [view, setView] = useListViewMode();
  const [priceType] = usePriceType();
  const settingGroups = useListCardSettingGroups(view);
  const [menu, setMenu] = useState<{ entry: ListEntry; anchor: HTMLElement } | null>(null);
  const [action, setAction] = useState<{ type: EntryAction; entry: ListEntry } | null>(null);
  const [busyCardId, setBusyCardId] = useState<number | null>(null);
  const [quantityEdit, setQuantityEdit] = useState<OwnedEdit | null>(null);
  const [sort, setSort] = useListSort();
  const [find, setFind] = useState('');
  const [addInfoAnchor, setAddInfoAnchor] = useState<HTMLElement | null>(null);
  const [pickedTab, setPickedTab] = useState<ListTab>('open');
  // A phone's page top is short so the cards start near the top of the screen (2026-12-18):
  // the ways to add are behind one button, open by itself only while the list is empty.
  const phone = useIsPhone();
  const [addOpen, setAddOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [bulk, setBulk] = useState<BulkAction | null>(null);
  const [moveCardOnList] = useMoveCardOnListMutation();
  const [priorityMenu, setPriorityMenu] = useState<{ entry: ListEntry; anchor: HTMLElement } | null>(null);
  // "My order" as it stands on screen while moves are still being saved. Null once the API's
  // own order has come back.
  const [pendingOrder, setPendingOrder] = useState<number[] | null>(null);
  const moveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const movesWaiting = useRef(0);

  const info = LIST_TYPE_INFO[list.type];
  const { summary } = list;
  const manual = sort === 'manual';
  const entries = manual ? applyOrder(list.entries, pendingOrder) : list.entries;
  const ticks = list.tracking === 'ticks';
  const tickWord = LIST_TYPE_INFO[list.type].tick;
  const tracked = isTracked(list);
  const canBuy = list.type !== 'trade';
  const buy = buyTotals(list, entries);
  // Finding a card only hides rows. The order stays the one the API gave.
  const typed = find.trim().toLowerCase();
  const shown =
    typed && entries.length >= FIND_FROM
      ? entries.filter((entry) => entry.name.toLowerCase().includes(typed))
      : entries;
  const open = shown.filter((entry) => !isEntryDone(list, entry));
  const done = shown.filter((entry) => isEntryDone(list, entry));
  // What is left and what is finished are two tabs, in the table and the grid, on every list
  // that keeps track. No tabs until a card is finished.
  const tabs = tracked && done.length > 0;
  const tab = tabs ? shownTab(pickedTab, open.length, done.length) : 'open';
  const tabEntries = !tabs ? shown : tab === 'done' ? done : open;

  // Only cards still on the list count, so a card removed in another tab drops out.
  const selectedIds = entries.filter((entry) => selected.has(entry.cardId)).map((entry) => entry.cardId);
  const selectable = selecting && view === 'table';
  const tooManySelected = selectedIds.length > LIST_MASS_CARD_IDS_MAX;

  const handleSelect = (cardIds: number[], isSelected: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      cardIds.forEach((cardId) => (isSelected ? next.add(cardId) : next.delete(cardId)));
      return next;
    });

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const selection = selectable ? { selectedIds: selected, onSelect: handleSelect } : {};

  // Resolves once the change is saved AND the list has been read again. The steppers show their
  // own number until then (useSteppedValue), and a tick box stays off until then, so nothing on
  // the row is ever worked out from a number that is about to change.
  const saveEntry = async (entry: ListEntry, body: SetListCardRequest): Promise<boolean> => {
    setBusyCardId(entry.cardId);
    try {
      await setCardOnList({ listId: list.id, cardId: entry.cardId, body }).unwrap();
      await onReload();
      return true;
    } catch (caught) {
      enqueueSnackbar(apiErrorMessage(caught, 'Could not save that.'), { variant: 'error' });
      return false;
    } finally {
      setBusyCardId((current) => (current === entry.cardId ? null : current));
    }
  };

  // The cards a card is shown among: its half of a ticked list in the table, else all on screen.
  const groupOf = (cardId: number): ListEntry[] => {
    if (view !== 'table' || !ticks) return shown;
    return open.some((entry) => entry.cardId === cardId) ? open : done;
  };

  // Shows the new order at once and saves the move behind it, one move after another. Each move
  // is "put this card before that one", so a second drag made before the first has saved still
  // lands where it was dropped.
  const handleReorder = (cardId: number, groupOrder: number[]) => {
    const current = entries.map((entry) => entry.cardId);
    const plan = planMove(current, groupOrder, cardId);
    if (!plan || sameOrder(current, plan.order)) return;
    const { beforeCardId } = plan;
    setPendingOrder(plan.order);
    movesWaiting.current += 1;
    moveQueue.current = moveQueue.current.then(async () => {
      try {
        await moveCardOnList({ listId: list.id, cardId, beforeCardId }).unwrap();
        await onReload();
      } catch (caught) {
        enqueueSnackbar(apiErrorMessage(caught, 'Could not move that card.'), { variant: 'error' });
        await Promise.resolve(onReload()).catch(() => undefined);
      } finally {
        movesWaiting.current -= 1;
        if (movesWaiting.current === 0) setPendingOrder(null);
      }
    });
  };

  const handleMenuMove = (entry: ListEntry, where: MoveWhere) => {
    const next = moveInGroup(
      groupOf(entry.cardId).map((item) => item.cardId),
      entry.cardId,
      where,
    );
    if (next) handleReorder(entry.cardId, next);
  };

  const MOVES: Partial<Record<EntryAction, MoveWhere>> = {
    moveTop: 'top',
    moveUp: 'up',
    moveDown: 'down',
    moveBottom: 'bottom',
  };

  const handleRowAction = (type: EntryAction, entry: ListEntry) => {
    const where = MOVES[type];
    if (where) {
      handleMenuMove(entry, where);
    } else if (type === 'priority') {
      if (menu) setPriorityMenu({ entry, anchor: menu.anchor });
    } else {
      setAction({ type, entry });
    }
  };

  // Which ways the card whose menu is open can still go. Only in "My order".
  const menuGroup = menu && manual ? groupOf(menu.entry.cardId) : null;
  const menuIndex = menuGroup ? menuGroup.findIndex((entry) => entry.cardId === menu?.entry.cardId) : -1;
  const menuMove = menuGroup && menuIndex !== -1 ? { up: menuIndex > 0, down: menuIndex < menuGroup.length - 1 } : null;

  const reorder = manual && !selectable ? { onReorder: handleReorder } : {};
  const openPriority = (entry: ListEntry, anchor: HTMLElement) => setPriorityMenu({ entry, anchor });

  // A card is done or it is not: checking it off marks every copy, both finishes, in one save.
  const handleTick = async (entry: ListEntry, done: boolean) => {
    const saved = await saveEntry(entry, { doneReg: done ? entry.quantityReg : 0, doneFoil: done ? entry.quantityFoil : 0 });
    if (saved && done) offerCollectionChange([entry]);
    return saved;
  };

  // Checking a card off says something happened to a real card, so the collection can follow:
  // a wishlist card was acquired, a trade list card left. Only an offer; nothing changes unasked.
  const offerCollectionChange = (checked: ListEntry[]) => {
    const offer = collectionOfferForMany(list, checked);
    if (!offer) return;
    enqueueSnackbar(offer.message, {
      variant: 'info',
      autoHideDuration: 10000,
      // A toast's own action replaces the site's X, so the X is drawn here too.
      action: (key: SnackbarKey) => (
        <>
        <Button
          color="inherit"
          size="small"
          data-testid="list-collection-offer"
          onClick={async () => {
            closeSnackbar(key);
            try {
              await updateCollection({
                mode: 'increment',
                cards: offer.cards,
              }).unwrap();
              await onReload();
              enqueueSnackbar(offer.done, { variant: 'success' });
            } catch (caught) {
              enqueueSnackbar(apiErrorMessage(caught, 'Could not change your collection.'), { variant: 'error' });
            }
          }}
        >
          {offer.button}
        </Button>
          <IconButton
            size="small"
            aria-label="Dismiss"
            onClick={() => closeSnackbar(key)}
            sx={{ color: 'white' }}
            data-testid="list-collection-offer-dismiss"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </>
      ),
    });
  };

  // `allowAnyFinish` only after the owner has said yes to "Enable Foil Quantity?" in the boxes.
  const handleQuantity = (entry: ListEntry, finish: Finish, next: number, allowAnyFinish?: boolean) =>
    saveEntry(entry, {
      ...(finish === 'regular' ? { quantityReg: next } : { quantityFoil: next }),
      ...(allowAnyFinish ? { allowAnyFinish: true } : {}),
    });

  // The Select bar checks the chosen cards off together, or unchecks them. Cards already as
  // asked are left alone, and the collection is offered the ones newly checked.
  const handleCheckSelected = async (done: boolean) => {
    const before = entries.filter((entry) => selected.has(entry.cardId));
    setCheckingSelected(true);
    try {
      const result = await checkCardsOnList({ listId: list.id, cardIds: selectedIds, done }).unwrap();
      await onReload();
      const changed = result.data?.changed ?? 0;
      const word = tickWord.toLowerCase();
      enqueueSnackbar(
        changed === 0
          ? `Those cards were already ${done ? '' : 'not '}${word}.`
          : `${cardCount(changed)} marked as ${done ? '' : 'not '}${word}.`,
        { variant: changed === 0 ? 'info' : 'success' },
      );
      setSelected(new Set());
      if (done) offerCollectionChange(before.filter((entry) => !isEntryDone(list, entry)));
    } catch (caught) {
      enqueueSnackbar(apiErrorMessage(caught, 'Could not save that.'), { variant: 'error' });
    } finally {
      setCheckingSelected(false);
    }
  };

  // The minus on a card's last copy asks the same question as "Remove from list".
  const handleRemoveAsk = (entry: ListEntry) => setAction({ type: 'remove', entry });

  const addShown = !phone || addOpen || list.entries.length === 0;
  const entryFor = (type: EntryAction) => (action && action.type === type ? action.entry : null);
  const closeAction = () => setAction(null);

  return (
    <Box data-testid="owner-list">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Lists', href: '/lists' }, { label: list.name }]} />

      <Box display="flex" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" gap={2} mb={2}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography
              variant="h4"
              component="h1"
              color="primary"
              sx={{ overflowWrap: 'anywhere', fontSize: { xs: '1.5rem', sm: '2.125rem' } }}
              data-testid="list-name"
            >
              {list.name}
            </Typography>
            <ListTags list={list} />
          </Stack>
          {list.note && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.5, overflowWrap: 'anywhere' }}
              data-testid="list-note"
            >
              {list.note}
            </Typography>
          )}
        </Box>
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          // A phone fits all four on one line.
          sx={{ '& .MuiButton-root': { px: { xs: 1.25, sm: 2 }, whiteSpace: 'nowrap' } }}
        >
          <Button
            variant={canBuy ? 'outlined' : 'contained'}
            startIcon={<ShareIcon />}
            onClick={() => setDialog('share')}
            data-testid="list-share-button"
          >
            Share
          </Button>
          {canBuy && (
            <Button
              variant="contained"
              startIcon={<ShoppingCartIcon />}
              disabled={buy.toBuyQuantity === 0}
              onClick={() => setDialog('buy')}
              data-testid="list-buy-button"
            >
              {`Buy All ${buy.toBuyQuantity}`}
            </Button>
          )}
          <PrintListButton
            list={list}
            entries={entries}
            compact={phone}
            shareUrl={typeof window === 'undefined' ? null : listShareUrl(list, window.location.origin)}
          />
          <Button
            variant="outlined"
            startIcon={phone ? undefined : <SettingsIcon />}
            onClick={() => setDialog('settings')}
            aria-label="Settings"
            sx={phone ? COMPACT_BUTTON : undefined}
            data-testid="list-settings-button"
          >
            {phone ? <SettingsIcon fontSize="small" /> : 'Settings'}
          </Button>
        </Stack>
      </Box>

      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }} data-testid="list-summary">
        {/* A phone has the numbers side by side: one over the other took a third of the screen. */}
        <Stack
          direction={{ xs: 'row', md: 'row' }}
          flexWrap={{ xs: 'wrap', md: 'nowrap' }}
          useFlexGap
          spacing={{ xs: 2, sm: 3 }}
          alignItems="center"
          justifyContent={{ xs: 'space-between', sm: 'flex-start' }}
        >
          {list.tracking === 'collection' ? (
            <>
              <Box sx={{ flex: { xs: '1 1 100%', md: 1 }, minWidth: 240 }}>
                <Box display="flex" justifyContent="space-between">
                  <Typography variant="caption" color="text.secondary">
                    In your collection
                  </Typography>
                  <Typography variant="caption" fontWeight="medium">
                    {summary.haveQuantity} / {cardCount(summary.totalQuantity)}
                  </Typography>
                </Box>
                <CollectionProgressBar percentage={summary.percentage} height={20} showLabel labelFormat="long" />
              </Box>
              <Stat
                label={`${summary.remainingQuantity} ${info.left}`}
                value={money(summary.remainingValue ?? 0)}
                color="warning.main"
                priceType={priceType}
              />
            </>
          ) : list.type === 'wishlist' ? (
            <>
              <Stat label="Still wanted" value={cardCount(summary.remainingQuantity)} testId="list-stat-remaining" />
              <Stat label="Cost to buy" value={money(summary.remainingValue ?? 0)} color="warning.main" priceType={priceType} />
              {tracked && (
                <Stat
                  label="Acquired so far"
                  value={cardCount(summary.haveQuantity)}
                  color="success.main"
                  testId="list-stat-have"
                />
              )}
            </>
          ) : list.type === 'trade' ? (
            <>
              <Stat label="Up for trade" value={cardCount(summary.remainingQuantity)} testId="list-stat-remaining" />
              <Stat label="Trade value" value={money(summary.remainingValue ?? 0)} color="success.main" priceType={priceType} />
              {tracked && (
                <Stat label="Traded so far" value={cardCount(summary.haveQuantity)} testId="list-stat-have" />
              )}
            </>
          ) : (
            <>
              <Stat label="Cards" value={`${summary.totalQuantity}`} testId="list-stat-remaining" />
              <Stat label="List value" value={money(summary.totalValue ?? 0)} priceType={priceType} />
              {tracked && (
                <Stat
                  label="Done"
                  value={`${summary.haveQuantity} of ${summary.totalQuantity}`}
                  color="success.main"
                  testId="list-stat-have"
                />
              )}
            </>
          )}
        </Stack>
      </Paper>

      {list.isGift && (
        <Notice
          kind={list.boughtRevealed && (list.summary.boughtQuantity ?? 0) > 0 ? 'warning' : 'info'}
          sx={{ mb: 2 }}
          data-testid="list-gift-notice"
          action={
            list.giftSurprise ? (
              <Button
                color="inherit"
                size="small"
                sx={noticeActionSx}
                onClick={() => onRevealBought(!revealBought)}
                data-testid="list-gift-reveal"
              >
                {list.boughtRevealed ? 'Hide again' : 'Show me anyway'}
              </Button>
            ) : undefined
          }
        >
          {giftNoticeText(list)}
        </Notice>
      )}

      {/* One heading over the three ways to put cards on this list, so they read as one group. */}
      {phone && !addShown && (
        <Button
          fullWidth
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() => setAddOpen(true)}
          sx={{ mb: 2 }}
          data-testid="list-add-toggle"
        >
          Add cards
        </Button>
      )}
      <Box sx={{ display: addShown ? 'block' : 'none' }} data-testid="list-add-section">
      <Box display="flex" alignItems="center" gap={0.75} mb={1}>
      <Typography variant="subtitle2" component="h2" color="text.secondary" data-testid="list-add-heading">
        Add cards
        {/* Said only when the limit is close, so a short list is not told about it. */}
        {list.entries.length >= LIST_CARDS_MAX * 0.9 && list.entries.length < LIST_CARDS_MAX && (
          <Box component="span" sx={{ fontWeight: 400 }} data-testid="list-size-near">
            {' '}
            · {list.entries.length} of {LIST_CARDS_MAX}
          </Box>
        )}
      </Typography>
        {/* There was a "Find in My Collection" button here. It left the list with nothing on the
            collection page to say why (Brian, 2026-12-18), so this says the same in words. */}
        <IconButton
          size="small"
          aria-label="Other ways to add cards"
          onClick={(event) => setAddInfoAnchor(event.currentTarget)}
          sx={{ padding: 0, color: 'action.disabled', '&:hover': { backgroundColor: 'transparent', color: 'primary.main' } }}
          data-testid="list-add-info"
        >
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
      </Box>
      {list.entries.length >= LIST_CARDS_MAX && (
        <Notice kind="note" sx={{ mb: 1.5 }} data-testid="list-size-full">
          This list is full. A list holds up to {LIST_CARDS_MAX} cards.
        </Notice>
      )}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        useFlexGap
        alignItems={{ sm: 'center' }}
        sx={{ mb: 2, flexWrap: { sm: 'wrap' } }}
        data-testid="list-add-row"
      >
        <AddCardBox list={list} />
        <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' }, px: 0.5 }}>
          or
        </Typography>
        <Button
          variant="outlined"
          startIcon={<ContentPasteIcon />}
          onClick={() => setDialog('paste')}
          data-testid="list-paste-button"
        >
          Paste a List
        </Button>
      </Stack>
      </Box>

      <Box display="flex" justifyContent="flex-end" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
        {entries.length >= FIND_FROM && (
          <TextField
            size="small"
            placeholder="Find on this list"
            value={find}
            onChange={(event) => setFind(event.target.value)}
            sx={{ mr: 'auto', width: { xs: '100%', sm: 240 } }}
            slotProps={{
              htmlInput: {
                maxLength: SEARCH_TEXT_MAX_LENGTH,
                'aria-label': 'Find on this list',
                'data-testid': 'list-find',
              },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
        )}
        {entries.length > 1 && (
          <ListSortControls value={sort} onChange={setSort} fields={SORT_FIELD_ORDER} />
        )}
        {view === 'table' && entries.length > 0 && (
          <Button
            size="small"
            variant={selecting ? 'contained' : 'outlined'}
            startIcon={<ChecklistIcon />}
            onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            data-testid="list-select-toggle"
          >
            {selecting ? 'Done' : 'Select'}
          </Button>
        )}
        <Box data-testid="list-display-settings">
          <CardSettingsPanel
            settingGroups={settingGroups}
            panelId={view === 'grid' ? 'listCardGallerySettings' : 'listCardTableSettings'}
          />
        </Box>
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_event, next) => next && setView(next)}>
          <ToggleButton value="table" aria-label="Table view" data-testid="list-view-table">
            <TableRowsIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="grid" aria-label="Grid view" data-testid="list-view-grid">
            <GridViewIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {selectable && (
        <Paper
          sx={{
            p: 1,
            pl: 2,
            mb: 1,
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            position: 'sticky',
            top: 8,
            zIndex: 2,
          }}
          data-testid="list-select-bar"
        >
          <Typography variant="body2" sx={{ mr: 'auto' }} data-testid="list-select-count">
            {tooManySelected
              ? `${selectedIds.length} selected. Choose up to ${LIST_MASS_CARD_IDS_MAX} at a time.`
              : `${selectedIds.length} selected`}
          </Typography>
          {ticks && (
            <>
              <Button
                size="small"
                disabled={selectedIds.length === 0 || tooManySelected || checkingSelected}
                onClick={() => void handleCheckSelected(true)}
                data-testid="list-select-check"
              >
                Mark as {tickWord}
              </Button>
              <Button
                size="small"
                disabled={selectedIds.length === 0 || tooManySelected || checkingSelected}
                onClick={() => void handleCheckSelected(false)}
                data-testid="list-select-uncheck"
              >
                Mark as Not {tickWord}
              </Button>
            </>
          )}
          <Button
            size="small"
            disabled={selectedIds.length === 0 || tooManySelected}
            onClick={() => setBulk('copy')}
            data-testid="list-select-copy"
          >
            Copy to List
          </Button>
          <Button
            size="small"
            disabled={selectedIds.length === 0 || tooManySelected}
            onClick={() => setBulk('move')}
            data-testid="list-select-move"
          >
            Move to List
          </Button>
          <Button
            size="small"
            color="error"
            disabled={selectedIds.length === 0 || tooManySelected}
            onClick={() => setBulk('remove')}
            data-testid="list-select-remove"
          >
            Remove
          </Button>
        </Paper>
      )}

      {tabs && (
        <ListTabs
          value={tab}
          onChange={(next) => {
            // A selection belongs to the cards on screen.
            setSelected(new Set());
            setPickedTab(next);
          }}
          openLabel={list.type === 'trade' ? 'Up for trade' : 'Still wanted'}
          openCount={open.length}
          doneLabel={info.tick}
          doneCount={done.length}
        />
      )}
      {entries.length === 0 ? (
        // The same panel as Goals and Locations with nothing in them. No button: the three ways
        // to add are in the row above (Brian, 2026-12-18).
        <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="list-empty">
          <Typography variant="h6" color="text.secondary" gutterBottom>
            No cards on this list yet
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Add cards with the search box above or by pasting a list.
          </Typography>
        </Paper>
      ) : shown.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="list-find-empty">
          <Typography variant="h6" color="text.secondary" gutterBottom sx={{ overflowWrap: 'anywhere' }}>
            No cards on this list match “{find.trim()}”
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            Check the spelling, or clear the box to see the whole list.
          </Typography>
          <Button variant="outlined" onClick={() => setFind('')} data-testid="list-find-clear">
            Clear
          </Button>
        </Paper>
      ) : view === 'grid' ? (
        <EntryGrid
          list={list}
          entries={tabEntries}
          priceType={priceType}
          onRowMenu={(entry, anchor) => setMenu({ entry, anchor })}
          onEditQuantity={(entry, anchor) => setQuantityEdit(ownedEditAt(entry, anchor))}
          showBoughtToOwner={list.boughtRevealed}
          onTick={ticks ? handleTick : undefined}
          busyCardId={busyCardId}
        />
      ) : (
        <EntryTable
          list={list}
          entries={tabEntries}
          onTick={ticks ? handleTick : undefined}
          onEditQuantity={(entry, anchor) => setQuantityEdit(ownedEditAt(entry, anchor))}
          onRowMenu={(entry, anchor) => setMenu({ entry, anchor })}
          onEditCollection={(entry, anchor) => setQuantityEdit(ownedEditAt(entry, anchor))}
          showBoughtToOwner={list.boughtRevealed && tab === 'open'}
          onClearBought={
            list.boughtRevealed && tab === 'open' ? (entry) => setAction({ type: 'clearBought', entry }) : undefined
          }
          busyCardId={busyCardId}
          {...selection}
          {...reorder}
          onPriority={openPriority}
          showAdded={parseSort(sort).field === 'added'}
          testId={tabs && tab === 'done' ? 'list-entry-table-done' : 'list-entry-table'}
        />
      )}

      <Popover
        open={Boolean(addInfoAnchor)}
        anchorEl={addInfoAnchor}
        onClose={() => setAddInfoAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, maxWidth: 300 }} data-testid="list-add-info-text">
          <Typography variant="body2" component="div">
            You can also add cards while browsing the site. Use "Add to..." under any card.
          </Typography>
        </Box>
      </Popover>

      <OnListPopover
        edit={quantityEdit}
        entries={list.entries}
        heading={list.type === 'plain' ? undefined : info.quantity}
        showOwned={panelEditsOwned(list)}
        cardUrl={(entry) => entryCardUrl(list, entry)}
        onQuantity={handleQuantity}
        onRemove={handleRemoveAsk}
        onClose={() => setQuantityEdit(null)}
      />

      <EntryRowMenu
        anchorEl={menu?.anchor ?? null}
        entry={menu?.entry ?? null}
        onClose={() => setMenu(null)}
        onAction={handleRowAction}
        canClearBought={list.boughtRevealed}
        move={menuMove}
      />
      <PriorityMenu
        anchorEl={priorityMenu?.anchor ?? null}
        current={priorityMenu?.entry.priority}
        onClose={() => setPriorityMenu(null)}
        onPick={(priority) => priorityMenu && saveEntry(priorityMenu.entry, { priority })}
      />
      <EntryNoteDialog listId={list.id} entry={entryFor('note')} onClose={closeAction} />
      <EntryQuantityDialog
        listId={list.id}
        entry={entryFor('quantity')}
        entries={list.entries}
        priceType={priceType.toLowerCase() as ListPriceType}
        heading={list.type === 'plain' ? undefined : info.quantity}
        showOwned={panelEditsOwned(list)}
        cardUrl={(entry) => entryCardUrl(list, entry)}
        onQuantity={handleQuantity}
        onRemove={handleRemoveAsk}
        onClose={closeAction}
      />
      <CopyEntryDialog listId={list.id} entry={entryFor('copy')} onClose={closeAction} />
      <CopyEntryDialog listId={list.id} entry={entryFor('moveList')} onClose={closeAction} move />
      <RemoveEntryDialog listId={list.id} entry={entryFor('remove')} onClose={closeAction} />
      <ClearBoughtDialog listId={list.id} entry={entryFor('clearBought')} onClose={closeAction} />
      <ShareListDialog open={dialog === 'share'} onClose={() => setDialog(null)} list={list} />
      <BuyListDialog open={dialog === 'buy'} onClose={() => setDialog(null)} list={list} />
      <PasteListDialog
        open={dialog === 'paste'}
        onClose={() => setDialog(null)}
        list={list}
        priceType={priceType.toLowerCase() as ListPriceType}
      />
      {/* Drawn only while open, so a closing dialog never shows the emptied selection. */}
      {(bulk === 'copy' || bulk === 'move') && (
        <BulkCopyDialog
          listId={list.id}
          cardIds={selectedIds}
          open
          move={bulk === 'move'}
          onClose={() => setBulk(null)}
          onDone={stopSelecting}
        />
      )}
      {bulk === 'remove' && (
        <BulkRemoveDialog
          listId={list.id}
          cardIds={selectedIds}
          open
          onClose={() => setBulk(null)}
          onDone={stopSelecting}
        />
      )}
      <ListSettingsDialog
        open={dialog === 'settings'}
        onClose={() => setDialog(null)}
        list={list}
        onDeleted={() => router.push('/lists')}
      />
    </Box>
  );
};

const giftNoticeText = (list: ListDetail): string => {
  const bought = list.summary.boughtQuantity ?? 0;
  if (list.boughtRevealed && bought === 0) return 'No cards have been marked as bought yet.';
  if (list.boughtRevealed) {
    return `${cardCount(bought)} ${bought === 1 ? 'has' : 'have'} been marked as bought.`;
  }
  return 'People you share this with can mark cards as bought. What they bought is hidden from you by default.';
};

interface StatProps {
  label: string;
  value: string;
  color?: string;
  testId?: string;
  priceType?: string;
}

// A money figure names its price ("Cost to buy · Market price"), so the page says which of
// TCGplayer's prices it is showing.
const Stat = ({ label, value, color, testId, priceType }: StatProps) => (
  <Box>
    <Typography variant="caption" color="text.secondary" component="div">
      {label}
      {priceType && <span data-testid="list-price-type"> · {priceTypeText(priceType)}</span>}
    </Typography>
    <Typography
      variant="h6"
      color={color ?? 'text.primary'}
      sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, lineHeight: { xs: 1.3, sm: 1.6 } }}
      data-testid={testId}
    >
      {value}
    </Typography>
  </Box>
);
