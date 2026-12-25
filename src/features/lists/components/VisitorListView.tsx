'use client';

import { GridView as GridViewIcon, TableRows as TableRowsIcon } from '@mui/icons-material';
import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Link from 'next/link';
import { useSnackbar } from 'notistack';
import { useState } from 'react';
import { useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import { useDispatch } from 'react-redux';
import { listsApi } from '@/api/lists/listsApi';
import type { ListDetail, ListEntry } from '@/api/lists/types';
import { Notice, noticeActionSx } from '@/components/ui/Notice';
import CardSettingsPanel from '@/components/cards/CardSettingsPanel';
import { useListViewMode, usePriceType } from '@/contexts/DisplaySettingsContext';
import { EntryGrid } from '@/features/lists/components/EntryGrid';
import { EntryTable, VisitorAction } from '@/features/lists/components/EntryTable';
import { visitorTileLabel } from '@/features/lists/entryTile';
import { type ListTab, ListTabs, shownTab } from '@/features/lists/components/ListTabs';
import { useListCardSettingGroups } from '@/features/lists/useListCardSettingGroups';
import { ListTags } from '@/features/lists/components/ListTags';
import { PrintListButton } from '@/features/lists/components/PrintListButton';
import { type MarkBoughtAsk, MarkBoughtDialog } from '@/features/lists/components/MarkBoughtDialog';
import { giftMarkerForMarking } from '@/features/lists/giftMarker';
import {
  boughtFoil,
  boughtQuantity,
  boughtReg,
  boughtValue,
  isEntryDone,
  isTracked,
  myBought,
  remainingFoil,
  remainingQuantity,
  remainingReg,
} from '@/features/lists/listMath';
import { LIST_TYPE_INFO, cardCount, priceTypeText } from '@/features/lists/listText';
import { useMoney } from '@/hooks/useMoney';
import { type VisitorSortChoice, visitorDefaultSort, visitorManualLabel, visitorSortFields } from '@/features/lists/visitorSort';
import { ListSortControls } from '@/features/lists/components/ListSortControls';
import { parseSort } from '@/features/lists/sortFields';

export const GIFT_MARK_RECAPTCHA_ACTION = 'gift_mark';

interface VisitorListViewProps {
  list: ListDetail;
  // Present when the list was opened by its share link. Marking a card as bought needs it.
  shareToken?: string;
  // The owner looking at their own share link: a preview of what people see. Nothing can be
  // marked from it, and on a surprise list the marks stay hidden from them here as well.
  ownerPreview?: boolean;
  // The order the visitor picked, or null while they have picked none. The page that reads the
  // list keeps it and asks the API for it.
  sort?: VisitorSortChoice | null;
  onSortChange?: (sort: VisitorSortChoice) => void;
}

// A list as someone other than its owner sees it. Read-only, except that a gift list shared by
// link lets the visitor mark cards as bought.
export const VisitorListView = ({
  list: sharedList,
  shareToken,
  ownerPreview = false,
  sort = null,
  onSortChange,
}: VisitorListViewProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const money = useMoney();
  const { executeRecaptcha } = useGoogleReCaptcha();
  const dispatch = useDispatch();
  const [busyCardId, setBusyCardId] = useState<number | null>(null);
  // Table or grid, as on the owner's page and kept in the same setting (Brian, 2026-12-18).
  const [view, setView] = useListViewMode();
  const [priceType] = usePriceType();
  const [pickedTab, setPickedTab] = useState<ListTab>('open');
  const settingGroups = useListCardSettingGroups(view);
  // The card "Mark as bought" is asking about. The amounts are read from the list as it is now,
  // not kept from the click, so the dialog never offers a copy that has just been marked.
  const [markAskCardId, setMarkAskCardId] = useState<number | null>(null);

  const hidesMarks = ownerPreview && sharedList.isGift && sharedList.giftSurprise;
  const list = hidesMarks ? withoutMarks(sharedList) : sharedList;
  const info = LIST_TYPE_INFO[list.type];
  const isTrade = list.type === 'trade';
  const isGift = list.isGift;
  const tracked = isTracked(list);
  const canMark = isGift && list.giftMarkingOpen && Boolean(shareToken) && !ownerPreview;
  const { summary } = list;
  const sortFields = visitorSortFields(list);
  // A price order kept from another list is not one this list offers.
  const shownSort = sort && sortFields.includes(parseSort(sort).field) ? sort : visitorDefaultSort(list);
  const showAdded = parseSort(shownSort).field === 'added';
  const boughtTotal = summary.boughtQuantity ?? 0;

  // A card with some copies bought and some still wanted is in both tables, each with its own
  // amount: what is left above, what is bought below (Brian, 2026-12-18). One row used to hold
  // "Mark as bought" and "Undo" side by side.
  const boughtOf = (entry: ListEntry) => (isGift ? Math.min(boughtQuantity(entry), remainingQuantity(entry)) : 0);
  const open = list.entries.filter(
    (entry) => (!tracked || remainingQuantity(entry) > 0) && (boughtOf(entry) === 0 || boughtOf(entry) < remainingQuantity(entry)),
  );
  const bought = list.entries.filter((entry) => remainingQuantity(entry) > 0 && boughtOf(entry) > 0);
  // A gift list's two groups are two tabs, as on the owner's page. No tabs until something is bought.
  const tabs = bought.length > 0;
  const tab = tabs ? shownTab(pickedTab, open.length, bought.length) : 'open';
  const stillWanted = Math.max(0, summary.remainingQuantity - boughtTotal);
  // The table draws "Mark as bought" and "Undo" whenever marking is open, so a view that cannot
  // mark (the owner's preview) is handed the list with marking closed.
  const tableList = canMark ? list : { ...list, giftMarkingOpen: false };
  // The total follows the count: what is already bought is no longer left to buy.
  const stillWantedValue = Math.max(0, (summary.remainingValue ?? 0) - (isGift ? boughtValue(list.entries) : 0));

  const mark = async (entry: ListEntry, deltaReg: number, deltaFoil: number) => {
    if (!shareToken) return;
    if (!executeRecaptcha) {
      enqueueSnackbar('ReCAPTCHA is not ready yet. Try again in a moment.', { variant: 'error' });
      return;
    }
    setBusyCardId(entry.cardId);
    try {
      const recaptchaToken = await executeRecaptcha(GIFT_MARK_RECAPTCHA_ACTION);
      const response = await fetch('/api/lists/gift-mark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shareToken,
          cardId: entry.cardId,
          deltaReg,
          deltaFoil,
          recaptchaToken,
          ...giftMarkerForMarking(),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        enqueueSnackbar(result?.error?.message ?? 'Could not save that. Try again in a moment.', { variant: 'error' });
      }
    } catch {
      enqueueSnackbar('Could not save that. Try again in a moment.', { variant: 'error' });
    } finally {
      // Someone else may have marked cards in the meantime, so always read the list again. The
      // row stays busy until that read is back: a second click on what the row said before the
      // read used to ask about a copy that was already marked.
      dispatch(listsApi.util.invalidateTags([{ type: 'Lists', id: list.id }]));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await Promise.allSettled(dispatch(listsApi.util.getRunningQueriesThunk() as never) as unknown as Promise<unknown>[]);
      setBusyCardId(null);
    }
  };

  const leftToMark = (entry: ListEntry) => ({
    regularLeft: Math.max(0, remainingReg(entry) - boughtReg(entry)),
    foilLeft: Math.max(0, remainingFoil(entry) - boughtFoil(entry)),
  });

  // The last copy is marked by the click. With more than one left, the visitor is asked how
  // many they bought and in which finish.
  const handleBought = (entry: ListEntry) => {
    const { regularLeft, foilLeft } = leftToMark(entry);
    if (regularLeft + foilLeft > 1) {
      setMarkAskCardId(entry.cardId);
      return undefined;
    }
    if (regularLeft > 0) return mark(entry, 1, 0);
    if (foilLeft > 0) return mark(entry, 0, 1);
    return undefined;
  };

  const handleMarkAsked = (regular: number, foil: number) => {
    const entry = list.entries.find((candidate) => candidate.cardId === markAskCardId);
    setMarkAskCardId(null);
    if (entry && regular + foil > 0) void mark(entry, regular, foil);
  };

  const askedEntry = markAskCardId === null ? undefined : list.entries.find((entry) => entry.cardId === markAskCardId);
  const askedLeft = askedEntry ? leftToMark(askedEntry) : null;
  // Nothing left to mark (someone else got there first) closes the question.
  const markAsk: MarkBoughtAsk | null =
    askedEntry && askedLeft && askedLeft.regularLeft + askedLeft.foilLeft > 0
      ? { cardId: askedEntry.cardId, name: askedEntry.name, ...askedLeft }
      : null;

  // Only what this browser marked. Someone else's mark is not this visitor's to take back.
  const handleUnbought = (entry: ListEntry) => {
    const mine = myBought(entry);
    return mine.regular + mine.foil > 0 ? mark(entry, -mine.regular, -mine.foil) : undefined;
  };

  // A tile's buttons are the table row's, one over the other.
  const tileAction = (entry: ListEntry, boughtRow: boolean) => (
    <VisitorAction
      list={tableList}
      entry={entry}
      done={isEntryDone(tableList, entry)}
      allBought={boughtQuantity(entry) > 0 && boughtQuantity(entry) >= remainingQuantity(entry)}
      boughtRow={boughtRow && isGift}
      busy={busyCardId === entry.cardId}
      stacked
      onBought={canMark ? handleBought : undefined}
      onUnbought={canMark ? handleUnbought : undefined}
    />
  );

  return (
    <Box data-testid="visitor-list">
      <MarkBoughtDialog ask={markAsk} onClose={() => setMarkAskCardId(null)} onMark={handleMarkAsked} />
      {ownerPreview ? (
        <Notice
          kind="info"
          sx={{ mb: 2 }}
          data-testid="visitor-list-owner-preview"
          action={
            <Button color="inherit" size="small" sx={noticeActionSx} component={Link} href={`/lists/${list.id}`}>
              Back to your list
            </Button>
          }
        >
          {hidesMarks
            ? 'This is what people see when they open your link. What they have marked as bought is hidden from you here too.'
            : 'This is what people see when they open your link.'}
        </Notice>
      ) : (
        <Notice kind="note" sx={{ mb: 2 }} data-testid="visitor-list-intro">
          {introText(list, canMark)}
        </Notice>
      )}

      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
        <Typography
          variant="h4"
          component="h1"
          color="primary"
          sx={{ overflowWrap: 'anywhere' }}
          data-testid="list-name"
        >
          {list.name}
        </Typography>
        <ListTags list={list} showVisibility={false} />
      </Stack>
      {list.note && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, overflowWrap: 'anywhere' }}>
          {list.note}
        </Typography>
      )}

      <Paper sx={{ p: 2, my: 2 }}>
        <Typography variant="body1" data-testid="visitor-list-summary">
          {isTrade ? (
            <>
              <strong>{cardCount(summary.remainingQuantity)}</strong> {info.left}
            </>
          ) : tracked ? (
            <>
              <strong>{cardCount(stillWanted)}</strong> {list.type === 'wishlist' ? 'still wanted' : info.left}
            </>
          ) : (
            <strong>{cardCount(summary.totalQuantity)}</strong>
          )}
          {list.sharePrices && summary.remainingValue !== null && (
            <Typography component="span" color="text.secondary">
              {' '}
              · {money((tracked ? stillWantedValue : summary.totalValue) ?? 0)}{' '}
              <Typography component="span" variant="caption" color="text.secondary" data-testid="list-price-type">
                ({priceTypeText(priceType)})
              </Typography>
            </Typography>
          )}
          {isGift && boughtTotal > 0 && ` · ${boughtTotal} more already bought.`}
        </Typography>
      </Paper>

      {list.entries.length > 0 && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
          <PrintListButton
            list={list}
            entries={list.entries}
            shareUrl={shareToken && typeof window !== 'undefined' ? `${window.location.origin}/lists/shared/${shareToken}` : null}
          />
          {onSortChange && list.entries.length > 1 && (
            <ListSortControls
              value={shownSort}
              onChange={onSortChange}
              fields={sortFields}
              manualLabel={visitorManualLabel(list)}
            />
          )}
          {/* The table's gear holds only the price type, so it shows there only with prices. */}
          {(view === 'grid' || list.sharePrices) && (
            <Box data-testid="list-display-settings">
              <CardSettingsPanel
                settingGroups={settingGroups}
                panelId={view === 'grid' ? 'listCardGallerySettings' : 'listCardTableSettings'}
              />
            </Box>
          )}
          <ToggleButtonGroup size="small" exclusive value={view} onChange={(_event, next) => next && setView(next)}>
            <ToggleButton value="table" aria-label="Table view" data-testid="list-view-table">
              <TableRowsIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="grid" aria-label="Grid view" data-testid="list-view-grid">
              <GridViewIcon fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      )}

      {tabs && (
        <ListTabs
          value={tab}
          onChange={setPickedTab}
          openLabel="Still wanted"
          openCount={open.length}
          doneLabel="Already bought"
          doneCount={bought.length}
        />
      )}
      {view === 'grid' && list.entries.length > 0 ? (
        <EntryGrid
          list={tableList}
          entries={tab === 'done' ? bought : open}
          priceType={priceType}
          showPrices={list.sharePrices}
          visitorLabel={(entry) => visitorTileLabel(tableList, entry, tab === 'done')}
          renderAction={(entry) => tileAction(entry, tab === 'done')}
          testId={tab === 'done' ? 'list-entry-grid-bought' : 'list-entry-grid'}
        />
      ) : (
        <EntryTable
          list={tableList}
          entries={tab === 'done' ? bought : open}
          busyCardId={busyCardId}
          onBought={canMark && tab === 'open' ? handleBought : undefined}
          onUnbought={canMark ? handleUnbought : undefined}
          boughtSection={tab === 'done'}
          showAdded={showAdded}
          testId={tab === 'done' ? 'list-entry-table-bought' : 'list-entry-table'}
        />
      )}
    </Box>
  );
};

const withoutMarks = (list: ListDetail): ListDetail => ({
  ...list,
  summary: { ...list.summary, boughtQuantity: 0 },
  entries: list.entries.map((entry) => ({ ...entry, boughtReg: 0, boughtFoil: 0, myBoughtReg: 0, myBoughtFoil: 0 })),
});

const introText = (list: ListDetail, canMark: boolean): string => {
  const owner = list.ownerUsername;
  if (list.isGift && canMark) {
    return `${owner} shared this gift list with you. If you buy a card, mark it as bought to avoid duplicates.`;
  }
  if (list.type === 'trade') return `${owner} shared this trade list with you.`;
  if (list.type === 'wishlist') return `${owner} shared this wishlist with you.`;
  return `${owner} shared this list with you.`;
};
