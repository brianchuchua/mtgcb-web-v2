'use client';

import {
  CardGiftcard as GiftIcon,
  Check as CheckIcon,
  DragIndicator as DragIndicatorIcon,
  InfoOutlined as InfoOutlinedIcon,
  MoreVert as MoreVertIcon,
  OpenInNew as OpenInNewIcon,
  Undo as UndoIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Checkbox,
  IconButton,
  Paper,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { DndContext, DragEndEvent, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import Link from 'next/link';
import { TableVirtuoso, type TableComponents } from 'react-virtuoso';
import { createContext, forwardRef, memo, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ListDetail, ListEntry } from '@/api/lists/types';
import { PriorityTag } from '@/features/lists/components/PriorityTag';
import { Tag } from '@/components/ui/Tag';
import {
  boughtFoil,
  boughtQuantity,
  boughtReg,
  haveQuantity,
  isEntryDone,
  isTracked,
  myBought,
  remainingFoil,
  remainingQuantity,
  remainingReg,
  shortBy,
  shortOwnedText,
  ownsAllWanted,
} from '@/features/lists/listMath';
import {
  addedText,
  LIST_TYPE_INFO,
  NOTE_COLOR,
  doneLabel,
  entryName,
  finishText,
  priceText,
  quantityText,
  quantityWord,
  rarityText,
  trackHeader,
} from '@/features/lists/listText';
import { Finish, OnListControl } from '@/features/lists/components/OnListControl';
import { PriceFallbackInfo, fallbackPriceType } from '@/features/lists/components/PriceFallbackInfo';
import { TrackCell } from '@/features/lists/components/TrackCell';
import { OWNED_HEADER, OwnedControl, showsOwned } from '@/features/lists/components/OwnedControl';
import { useMoney } from '@/hooks/useMoney';
import { generateTCGPlayerLink } from '@/utils/affiliateLinkBuilder';
import { entryCardUrl, entryImageId } from '@/features/lists/entryTile';
import { useCardPreviewEffect } from '@/components/cards/CardTableRenderer';
import type { CardItemProps } from '@/components/cards/CardItem';
import { getCardBackImageUrl, getCardImageUrl } from '@/utils/cards/getCardImageUrl';

export type { Finish };

type ListView = Pick<ListDetail, 'type' | 'tracking' | 'isGift' | 'giftMarkingOpen' | 'sharePrices' | 'viewer' | 'userId' | 'priceType'>;

interface EntryTableProps {
  list: ListView;
  entries: ListEntry[];
  // Owner only: called with whether the card is now done. Resolves once the change is saved and
  // the list has been read again, with whether it worked.
  onTick?: (entry: ListEntry, done: boolean) => Promise<boolean>;
  // Owner only: opens the Regular and Foil boxes for how many of a card are on the list.
  onEditQuantity?: (entry: ListEntry, anchor: HTMLElement) => void;
  onRowMenu?: (entry: ListEntry, anchor: HTMLElement) => void;
  // Owner only: opens the collection's own boxes for a card. Set, a list that counts what the
  // owner holds grows an "In my collection" column.
  onEditCollection?: (entry: ListEntry, anchor: HTMLElement) => void;
  // Visitor on a gift list.
  onBought?: (entry: ListEntry) => void;
  onUnbought?: (entry: ListEntry) => void;
  // Visitor on a gift list: this table is the "Already bought" one. A card with some copies
  // bought and some still wanted is in both tables, with each table's own amount (2026-12-18).
  boughtSection?: boolean;
  // The list is sorted by date added, so each row says when its card was added.
  showAdded?: boolean;
  // Owner looking at the gift marks.
  showBoughtToOwner?: boolean;
  // Owner looking at the gift marks: opens the question that takes a card's marks off.
  onClearBought?: (entry: ListEntry) => void;
  busyCardId?: number | null;
  // Owner choosing cards to copy, move or remove together. Set, the table grows a tick column.
  selectedIds?: ReadonlySet<number>;
  onSelect?: (cardIds: number[], selected: boolean) => void;
  // Owner only: opens the menu that changes a card's priority.
  onPriority?: (entry: ListEntry, anchor: HTMLElement) => void;
  // Owner in "My order": called with the moved card and this table's cards in their new order.
  // Set, each row grows a handle to drag it by (mouse, touch or keyboard).
  onReorder?: (cardId: number, tableOrder: number[]) => void;
  testId?: string;
}

const NO_CARDS: CardItemProps[] = [];

type RowProps = React.ComponentProps<typeof TableRow> & { cardId: number };

const PlainRow = ({ cardId: _cardId, ...rest }: RowProps) => <TableRow {...rest} />;

type DragHandleProps = Pick<ReturnType<typeof useSortable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'>;
const RowDragContext = createContext<DragHandleProps | null>(null);

// A row that can be dragged to a new place by its handle. It only moves up and down.
const SortableRow = ({ cardId, sx, children, style, ...rest }: RowProps) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: cardId,
  });
  return (
    <TableRow
      ref={setNodeRef}
      style={{ ...style, transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined, transition }}
      sx={{
        ...sx,
        ...(isDragging && { position: 'relative', zIndex: 1, backgroundColor: 'action.selected', boxShadow: 4 }),
      }}
      data-dragging={isDragging ? 'true' : undefined}
      {...rest}
    >
      <RowDragContext.Provider value={{ attributes, listeners, setActivatorNodeRef }}>{children}</RowDragContext.Provider>
    </TableRow>
  );
};

const DragHandle = ({ name }: { name: string }) => {
  const drag = useContext(RowDragContext);
  if (!drag) return null;
  return (
    <IconButton
      size="small"
      ref={drag.setActivatorNodeRef}
      {...drag.attributes}
      {...drag.listeners}
      aria-label={`Move ${name}`}
      // touch-action off, or a phone scrolls the page instead of dragging the row.
      sx={{ cursor: 'grab', touchAction: 'none', color: 'text.secondary', '&:active': { cursor: 'grabbing' } }}
      data-testid="list-entry-drag"
    >
      <DragIndicatorIcon fontSize="small" />
    </IconButton>
  );
};

export const EntryTable = ({
  list,
  entries,
  onTick,
  onEditQuantity,
  onRowMenu,
  onEditCollection,
  onBought,
  onUnbought,
  boughtSection = false,
  showAdded = false,
  showBoughtToOwner = false,
  onClearBought,
  busyCardId = null,
  selectedIds,
  onSelect,
  onPriority,
  onReorder,
  testId = 'list-entry-table',
}: EntryTableProps) => {
  const info = LIST_TYPE_INFO[list.type];
  // The larger picture that follows the mouse over a card's name or thumbnail, as in the Browse
  // table. Mouse only: a tap would leave it stuck over the page.
  const { showCardPreview, hideCardPreview } = useCardPreviewEffect(NO_CARDS);
  // The rows are remembered, so what they are handed must not change between draws. The newest
  // handlers are kept here and the rows call through to them.
  const latest = useRef({
    onTick,
    onEditQuantity,
    onRowMenu,
    onEditCollection,
    onBought,
    onUnbought,
    onClearBought,
    onSelect,
    onPriority,
    showCardPreview,
    hideCardPreview,
  });
  useLayoutEffect(() => {
    latest.current = {
      onTick,
      onEditQuantity,
      onRowMenu,
      onEditCollection,
      onBought,
      onUnbought,
      onClearBought,
      onSelect,
      onPriority,
      showCardPreview,
      hideCardPreview,
    };
  });
  const has = {
    onTick: Boolean(onTick),
    onEditQuantity: Boolean(onEditQuantity),
    onRowMenu: Boolean(onRowMenu),
    onEditCollection: Boolean(onEditCollection),
    onBought: Boolean(onBought),
    onUnbought: Boolean(onUnbought),
    onClearBought: Boolean(onClearBought),
    onSelect: Boolean(onSelect),
    onPriority: Boolean(onPriority),
  };
  // A handler is passed on only where the table was given one: its absence is how a row knows
  // what it may offer.
  const actions = useMemo<RowActions>(
    () => ({
      onTick: has.onTick ? (entry, done) => latest.current.onTick?.(entry, done) ?? Promise.resolve(false) : undefined,
      onEditQuantity: has.onEditQuantity ? (entry, anchor) => latest.current.onEditQuantity?.(entry, anchor) : undefined,
      onRowMenu: has.onRowMenu ? (entry, anchor) => latest.current.onRowMenu?.(entry, anchor) : undefined,
      onEditCollection: has.onEditCollection ? (entry, anchor) => latest.current.onEditCollection?.(entry, anchor) : undefined,
      onBought: has.onBought ? (entry) => latest.current.onBought?.(entry) : undefined,
      onUnbought: has.onUnbought ? (entry) => latest.current.onUnbought?.(entry) : undefined,
      onClearBought: has.onClearBought ? (entry) => latest.current.onClearBought?.(entry) : undefined,
      onSelect: has.onSelect ? (cardIds, selected) => latest.current.onSelect?.(cardIds, selected) : undefined,
      onPriority: has.onPriority ? (entry, anchor) => latest.current.onPriority?.(entry, anchor) : undefined,
      previewOn: (entry) => ({
        onPointerEnter: (event: React.PointerEvent) => {
          if (event.pointerType !== 'mouse') return;
          latest.current.showCardPreview(
            { id: entryImageId(entry), name: entry.name, setName: entry.setName ?? undefined } as CardItemProps,
            entry.backScryfallId ? { backImageUrl: getCardBackImageUrl(entryImageId(entry)) } : undefined,
          );
        },
        onPointerLeave: () => latest.current.hideCardPreview(),
      }),
    }),
    [
      has.onTick,
      has.onEditQuantity,
      has.onRowMenu,
      has.onEditCollection,
      has.onBought,
      has.onUnbought,
      has.onClearBought,
      has.onSelect,
      has.onPriority,
    ],
  );
  // The list's own fields, not the list: the object changes with every re-read.
  const listView = useMemo<ListView>(
    () => ({
      type: list.type,
      tracking: list.tracking,
      isGift: list.isGift,
      giftMarkingOpen: list.giftMarkingOpen,
      sharePrices: list.sharePrices,
      viewer: list.viewer,
      userId: list.userId,
      priceType: list.priceType,
    }),
    [list.type, list.tracking, list.isGift, list.giftMarkingOpen, list.sharePrices, list.viewer, list.userId, list.priceType],
  );
  const readOnly = list.viewer === 'visitor';
  const isTrade = list.type === 'trade';
  const tracked = isTracked(list);
  const ticks = list.tracking === 'ticks';
  const showPrices = !readOnly || list.sharePrices;
  const giftVisitor = readOnly && list.isGift;
  const ownedColumn = Boolean(onEditCollection) && !readOnly && showsOwned(list);
  const selecting = Boolean(selectedIds && onSelect) && !readOnly;
  const selectedHere = selecting ? entries.filter((entry) => selectedIds?.has(entry.cardId)).length : 0;
  const reorderable = Boolean(onReorder) && !readOnly && !selecting && entries.length > 1;
  const Row = reorderable ? SortableRow : PlainRow;
  // A long list draws only the rows near the screen (2026-12-18). A short one draws them all,
  // so the browser's own find still reaches every card.
  const virtual = entries.length > VIRTUAL_FROM;
  // The card being dragged, kept from the start of the drag: its row may not be drawn at the end.
  const [dragged, setDragged] = useState<ListEntry | null>(null);
  const rowContext = useMemo<RowContext>(
    () => ({ reorderable, selecting, selectedIds, ticks, tracking: list.tracking }),
    [reorderable, selecting, selectedIds, ticks, list.tracking],
  );
  const view = useMemo<RowView>(
    () => ({
      readOnly,
      isTrade,
      tracked,
      ticks,
      showPrices,
      giftVisitor,
      ownedColumn,
      selecting,
      reorderable,
      boughtSection,
      showBoughtToOwner,
      showAdded,
    }),
    [readOnly, isTrade, tracked, ticks, showPrices, giftVisitor, ownedColumn, selecting, reorderable, boughtSection, showBoughtToOwner, showAdded],
  );
  // A small move before a drag starts, so a click on the handle is still a click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const rowIds = entries.map((entry) => entry.cardId);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    if (!over || active.id === over.id) return;
    const from = rowIds.indexOf(Number(active.id));
    const to = rowIds.indexOf(Number(over.id));
    if (from === -1 || to === -1) return;
    onReorder?.(Number(active.id), arrayMove(rowIds, from, to));
  };

  const headerRow = (
    <TableRow>
      {selecting && (
        <TableCell padding="checkbox" className="head-select">
          <Checkbox
            size="small"
            checked={entries.length > 0 && selectedHere === entries.length}
            indeterminate={selectedHere > 0 && selectedHere < entries.length}
            disabled={entries.length === 0}
            onChange={(event) =>
              onSelect?.(
                entries.map((entry) => entry.cardId),
                event.target.checked,
              )
            }
            inputProps={
              { 'aria-label': 'Select all', 'data-testid': 'list-select-all' } as React.InputHTMLAttributes<HTMLInputElement>
            }
          />
          {/* A phone has no column headings, so this one line stays and says what the box does. */}
          <Typography variant="body2" component="span" sx={NARROW_INLINE}>
            Select all
          </Typography>
        </TableCell>
      )}
      {reorderable && <TableCell padding="checkbox" />}
      <TableCell sx={{ width: { xs: 54, sm: 62 } }} />
      <TableCell>Card</TableCell>
      {/* There is a Rarity sort, so the rarity is on screen. Not on a phone: no room. */}
      <TableCell sx={{ width: 116, ...WIDE_ONLY }} data-testid="list-rarity-header">
        Rarity
      </TableCell>
      <TableCell align="center" sx={{ width: { xs: 64, sm: (onEditQuantity && !readOnly) || (readOnly && !isTrade) ? 130 : 110 } }}>
        {boughtSection && giftVisitor ? 'Bought' : quantityWord(list.type, readOnly)}
      </TableCell>
      {showPrices && (
        <TableCell align="right" sx={{ width: 96, ...WIDE_ONLY }}>
          Each
        </TableCell>
      )}
      {readOnly ? (
        <TableCell align="right" sx={{ width: { xs: 118, sm: giftVisitor ? 270 : 130 } }} />
      ) : (
        <>
          {tracked && (
            <TableCell align="center" sx={{ width: { xs: 112, sm: 160 } }}>
              {trackHeader(list)}
            </TableCell>
          )}
          {ownedColumn && (
            <TableCell align="center" sx={{ width: 150, ...WIDE_ONLY }} data-testid="list-owned-header">
              {OWNED_HEADER}
            </TableCell>
          )}
          <TableCell sx={{ width: { xs: 34, sm: 48 } }} />
        </>
      )}
    </TableRow>
  );

  const table = virtual ? (
    <TableContainer component={Paper} data-testid={testId} data-reorderable={reorderable ? 'true' : undefined} data-virtual="true">
      <TableVirtuoso
        useWindowScroll
        data={entries}
        context={rowContext}
        components={VIRTUAL_PARTS}
        computeItemKey={(_index, entry) => entry.cardId}
        // Deep margins, so scrolling shows no blank rows. Deeper in "My order": a row can only
        // be dropped on a row that is drawn.
        increaseViewportBy={reorderable ? DRAG_MARGIN : SCROLL_MARGIN}
        fixedHeaderContent={() => headerRow}
        itemContent={(_index, entry) => (
          <EntryCells
            entry={entry}
            list={listView}
            view={view}
            actions={actions}
            selected={selectedIds?.has(entry.cardId) ?? false}
            busy={busyCardId === entry.cardId}
          />
        )}
      />
    </TableContainer>
  ) : (
    <TableContainer component={Paper} data-testid={testId} data-reorderable={reorderable ? 'true' : undefined}>
      <Table size="small" sx={PHONE_ROWS} className={selecting ? 'is-selecting' : undefined}>
        <TableHead>{headerRow}</TableHead>
        <TableBody>
          {entries.map((entry) => (
            <Row
              key={entry.cardId}
              cardId={entry.cardId}
              sx={{ opacity: ticks && isEntryDone(list, entry) ? 0.6 : 1 }}
              data-testid="list-entry-row"
              data-card-id={entry.cardId}
              selected={selecting && selectedIds?.has(entry.cardId)}
            >
              <EntryCells
                entry={entry}
                list={listView}
                view={view}
                actions={actions}
                selected={selectedIds?.has(entry.cardId) ?? false}
                busy={busyCardId === entry.cardId}
              />
            </Row>
          ))}
          {totalRows(entries) === 0 && (
            <TableRow>
              <TableCell colSpan={10} align="center" sx={{ py: 4 }}>
                <Typography variant="body2" color="text.secondary">
                  No cards on this list yet.
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={({ active }) => setDragged(entries.find((entry) => entry.cardId === Number(active.id)) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={rowIds} strategy={verticalListSortingStrategy} disabled={!reorderable}>
        {table}
      </SortableContext>
      {/* A long list draws only the rows near the screen, so the row being dragged can stop
          being drawn. A copy of it follows the pointer in its place. */}
      {virtual && reorderable && (
        <DragOverlay>
          {dragged && (
            <Paper elevation={8} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, pr: 2 }} data-testid="list-entry-drag-copy">
              <DragIndicatorIcon fontSize="small" sx={{ color: 'text.secondary' }} />
              <Box
                component="img"
                src={getCardImageUrl(entryImageId(dragged))}
                alt=""
                sx={{ width: 46, height: 64, borderRadius: '3px', display: 'block' }}
              />
              <Typography variant="body1" fontWeight={500}>
                {entryName(dragged)}
              </Typography>
            </Paper>
          )}
        </DragOverlay>
      )}
    </DndContext>
  );
};

const totalRows = (entries: ListEntry[]): number => entries.length;

// From this many cards a table draws only the rows near the screen.
export const VIRTUAL_FROM = 100;
// How far past the screen rows are drawn, in pixels, above and below.
const SCROLL_MARGIN = 1500;
const DRAG_MARGIN = 3000;

interface RowContext {
  reorderable: boolean;
  selecting: boolean;
  selectedIds?: ReadonlySet<number>;
  ticks: boolean;
  tracking: ListDetail['tracking'];
}

// The parts of a long list's table. They are the short table's own parts, so the two look and
// test alike: the same rows, the same test ids, the same phone layout.
const VIRTUAL_PARTS: TableComponents<ListEntry, RowContext> = {
  Table: ({ context, style, ...rest }) => (
    // The same table as a short list's, automatic column widths included. Fixed widths were
    // tried: this table has seven sized columns, and with the side menu open they left the
    // card's name about 130px. Every column but the card's has a width that fits what goes in
    // it, so the columns do not move as rows come and go (list-long tests this).
    <Table
      size="small"
      {...rest}
      style={style}
      className={context?.selecting ? 'is-selecting' : undefined}
      sx={PHONE_ROWS}
    />
  ),
  // Not stuck to the top of the screen: the select bar is, and the two would overlap.
  TableHead: forwardRef(function VirtualHead({ context: _context, style, ...rest }, ref) {
    return <TableHead ref={ref} {...rest} style={{ ...style, position: 'static' }} />;
  }),
  TableBody: forwardRef(function VirtualBody({ context: _context, ...rest }, ref) {
    return <TableBody ref={ref} {...rest} />;
  }),
  TableRow: ({ item, context, ...rest }) => {
    const Row = context?.reorderable ? SortableRow : PlainRow;
    return (
      <Row
        {...rest}
        cardId={item.cardId}
        sx={{ opacity: context?.ticks && isEntryDone({ tracking: context.tracking }, item) ? 0.6 : 1 }}
        data-testid="list-entry-row"
        data-card-id={item.cardId}
        selected={Boolean(context?.selecting && context.selectedIds?.has(item.cardId))}
      />
    );
  },
};

// What a row's cells need to know about the table they are in. Kept in one object that only
// changes when the table's shape does, so a row is not drawn again for nothing.
interface RowView {
  readOnly: boolean;
  isTrade: boolean;
  tracked: boolean;
  ticks: boolean;
  showPrices: boolean;
  giftVisitor: boolean;
  ownedColumn: boolean;
  selecting: boolean;
  reorderable: boolean;
  boughtSection: boolean;
  showBoughtToOwner: boolean;
  showAdded: boolean;
}

type RowActions = Pick<
  EntryTableProps,
  'onTick' | 'onEditQuantity' | 'onRowMenu' | 'onEditCollection' | 'onBought' | 'onUnbought' | 'onClearBought' | 'onSelect' | 'onPriority'
> & { previewOn: (entry: ListEntry) => Pick<React.HTMLAttributes<HTMLElement>, 'onPointerEnter' | 'onPointerLeave'> };

interface EntryCellsProps {
  entry: ListEntry;
  list: ListView;
  view: RowView;
  actions: RowActions;
  selected: boolean;
  busy: boolean;
}

// One card's cells. Remembered: with 500 cards on a list, a check, a selection or an open panel
// used to draw every row again (2026-12-18). It is drawn again only when its own card changes,
// or the table's shape does. `list`, `view` and `actions` are the same objects between draws.
const EntryCells = memo(function EntryCells({ entry, list, view, actions, selected, busy }: EntryCellsProps) {
  const money = useMoney();
  const {
    readOnly,
    isTrade,
    tracked,
    ticks,
    showPrices,
    giftVisitor,
    ownedColumn,
    selecting,
    reorderable,
    boughtSection,
    showBoughtToOwner,
  } = view;
  const { onTick, onEditQuantity, onRowMenu, onEditCollection, onBought, onUnbought, onClearBought, onSelect, onPriority, previewOn } =
    actions;
  const info = LIST_TYPE_INFO[list.type];
  const have = haveQuantity(entry);
  const remaining = remainingQuantity(entry);
  const done = isEntryDone(list, entry);
  const struck = done && ticks;
  const short = isTrade && !readOnly ? shortBy(entry) : 0;
  const owned = (entry.ownedReg ?? 0) + (entry.ownedFoil ?? 0);
  const bought = boughtQuantity(entry);
  const allBought = bought > 0 && bought >= remaining;
  const boughtRow = boughtSection && giftVisitor;
  // What a visitor reads first: the copies nobody has yet, not the amount first asked for.
  const leftReg = Math.max(0, remainingReg(entry) - (giftVisitor ? boughtReg(entry) : 0));
  const leftFoil = Math.max(0, remainingFoil(entry) - (giftVisitor ? boughtFoil(entry) : 0));
  const leftToGet = !isTrade && leftReg + leftFoil > 0;
  // A visitor is shown the price of the finishes still left, not of one already had or
  // bought. A row with nothing left keeps the prices of what was asked for.
  const visitorReg = boughtRow ? boughtReg(entry) : isTrade ? entry.quantityReg - entry.haveReg : leftReg;
  const visitorFoil = boughtRow ? boughtFoil(entry) : isTrade ? entry.quantityFoil - entry.haveFoil : leftFoil;
  const pricedLeft = readOnly && visitorReg + visitorFoil > 0;
  const pricedReg = pricedLeft ? visitorReg : entry.quantityReg;
  const pricedFoil = pricedLeft ? visitorFoil : entry.quantityFoil;
  const rarity = rarityText(entry);
  // The regular price is another type's when the card has none of the type chosen.
  const priceFallback = pricedReg > 0 ? fallbackPriceType(entry, list.priceType) : null;
  const priceInfo = priceFallback && list.priceType ? <PriceFallbackInfo asked={list.priceType} shown={priceFallback} /> : null;
  const canTickOff = !readOnly && ticks && list.type !== 'trade' && !done && ownsAllWanted(entry);
  const cardUrl = entryCardUrl(list, entry);

  return (
    <>
      {reorderable && (
        <TableCell padding="checkbox" className="row-lead">
          <DragHandle name={entry.name} />
        </TableCell>
      )}
      {selecting && (
        <TableCell padding="checkbox" className="row-lead">
          <Checkbox
            size="small"
            checked={selected}
            onChange={(event) => onSelect?.([entry.cardId], event.target.checked)}
            inputProps={
              {
                'aria-label': `Select ${entry.name}`,
                'data-testid': 'list-select-row',
              } as React.InputHTMLAttributes<HTMLInputElement>
            }
          />
        </TableCell>
      )}
      <TableCell sx={{ py: 0.75 }} className="row-image">
        <Box
          component="img"
          src={getCardImageUrl(entryImageId(entry))}
          alt={entry.name}
          loading="lazy"
          {...previewOn(entry)}
          sx={{ width: 46, height: 64, borderRadius: '3px', display: 'block' }}
          data-testid="list-entry-image"
        />
      </TableCell>
      <TableCell className="row-card">
        <Typography
          variant="body1"
          fontWeight={500}
          component={Link}
          href={cardUrl}
          {...previewOn(entry)}
          sx={{
            color: 'inherit',
            textDecoration: struck ? 'line-through' : 'none',
            '&:hover': { textDecoration: 'underline' },
          }}
          data-testid="list-entry-name"
        >
          {entryName(entry)}
        </Typography>
        <PrintingLabel entry={entry} />
        {view.showAdded && addedText(entry.addedAt) && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} data-testid="list-entry-added">
            Added {addedText(entry.addedAt)}
          </Typography>
        )}
        {entry.priority && (
          <Box sx={{ mt: 0.25 }}>
            <PriorityTag
              priority={entry.priority}
              cardName={entry.name}
              onClick={onPriority && !readOnly ? (anchor) => onPriority(entry, anchor) : undefined}
            />
          </Box>
        )}
        {entry.note && (
          <Typography
            variant="caption"
            color={NOTE_COLOR}
            sx={{ display: 'block', fontStyle: 'italic', overflowWrap: 'anywhere' }}
            data-testid="list-entry-note"
          >
            “{entry.note}”
          </Typography>
        )}
        {short > 0 && (
          <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
            You only own {shortOwnedText(entry)} now. Offer fewer, or remove it from the list.
          </Typography>
        )}
        {ownedColumn && onEditCollection && (
          <Box sx={NARROW_ONLY}>
            <OwnedControl
              entry={entry}
              cardUrl={cardUrl}
              onEdit={onEditCollection}
              labelled
              testId="list-entry-owned-narrow"
            />
          </Box>
        )}
        {canTickOff && (
          <Typography variant="caption" color="warning.main" sx={{ display: 'block' }} data-testid="list-entry-can-check">
            You have {owned} in your collection. Check it off?
          </Typography>
        )}
        {showBoughtToOwner && bought > 0 && !done && (
          <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>
            Someone marked {finishText(boughtReg(entry), boughtFoil(entry))} as bought
            {onClearBought && (
              <Button
                size="small"
                color="inherit"
                onClick={() => onClearBought(entry)}
                sx={{ ml: 1, py: 0, minWidth: 0, fontSize: 'inherit', textTransform: 'none', textDecoration: 'underline' }}
                data-testid="list-entry-clear-bought"
              >
                Unmark
              </Button>
            )}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={WIDE_ONLY} className="wide-only" data-testid="list-entry-rarity">
        <Typography variant="body2" color={rarity ? 'text.primary' : 'text.secondary'}>
          {rarity ?? '\u2014'}
        </Typography>
      </TableCell>
      <TableCell align="center" className="row-amount">
        {onEditQuantity && !readOnly ? (
          <OnListControl entry={entry} heading={info.quantity} onEdit={onEditQuantity} />
        ) : (
          <Typography variant="body1" fontWeight={500} data-testid="list-entry-quantity">
            {isTrade && readOnly ? (
              <FinishAmount regular={entry.quantityReg - entry.haveReg} foil={entry.quantityFoil - entry.haveFoil} />
            ) : boughtRow ? (
              <FinishAmount regular={boughtReg(entry)} foil={boughtFoil(entry)} />
            ) : readOnly && leftToGet ? (
              <FinishAmount regular={leftReg} foil={leftFoil} />
            ) : readOnly ? (
              <FinishAmount regular={entry.quantityReg} foil={entry.quantityFoil} />
            ) : (
              quantityText(entry.quantityReg, entry.quantityFoil)
            )}
            {readOnly && !isTrade && !boughtRow && (
              <VisitorBreakdown
                name={entry.name}
                wanted={
                  leftToGet && (leftReg !== entry.quantityReg || leftFoil !== entry.quantityFoil)
                    ? finishText(entry.quantityReg, entry.quantityFoil)
                    : null
                }
                had={have > 0 && !done ? finishText(entry.haveReg, entry.haveFoil) : null}
                hadLabel={list.tracking === 'collection' ? 'Already has' : `Already ${info.doneWord}`}
                bought={giftVisitor && bought > 0 ? finishText(boughtReg(entry), boughtFoil(entry)) : null}
                left={leftToGet ? finishText(leftReg, leftFoil) : null}
              />
            )}
          </Typography>
        )}
        {showPrices && (
          <Typography variant="caption" color="text.secondary" sx={NARROW_ONLY}>
            {pricedReg > 0 ? priceText(entry.priceReg, money) : `${priceText(entry.priceFoil, money)} foil`}
            {priceInfo}
          </Typography>
        )}
        {isTrade && !readOnly && !ownedColumn && (
          <Typography
            variant="caption"
            color={short > 0 ? 'warning.main' : 'text.secondary'}
            sx={{ display: 'block' }}
          >
            own {owned}
          </Typography>
        )}
      </TableCell>
      {showPrices && (
        <TableCell align="right" sx={WIDE_ONLY} className="wide-only" data-testid="list-entry-each">
          {pricedReg > 0 && (
            <Typography variant="body2" component="div">
              {priceText(entry.priceReg, money)}
              {priceInfo}
            </Typography>
          )}
          {pricedFoil > 0 && (
            <Typography variant="body2" color={pricedReg > 0 ? 'text.secondary' : 'text.primary'}>
              {priceText(entry.priceFoil, money)} foil
            </Typography>
          )}
        </TableCell>
      )}
      {readOnly ? (
        <TableCell align="right" className="row-action">
          <VisitorAction
            list={list}
            entry={entry}
            done={done}
            allBought={allBought}
            boughtRow={boughtRow}
            busy={busy}
            onBought={onBought}
            onUnbought={onUnbought}
          />
        </TableCell>
      ) : (
        <>
          {tracked && (
            <TableCell align="center" className="row-action">
              {/* Off while selecting: the two columns of boxes were easy to mix up. */}
              <TrackCell
                list={list}
                entry={entry}
                onTick={onTick}
                busy={busy}
                disabled={selecting}
              />
            </TableCell>
          )}
          {ownedColumn && onEditCollection && (
            <TableCell align="center" sx={WIDE_ONLY} className="wide-only">
              <OwnedControl entry={entry} cardUrl={cardUrl} onEdit={onEditCollection} testId="list-entry-owned" />
            </TableCell>
          )}
          <TableCell align="right" sx={{ pl: '0 !important' }} className="row-menu">
            <IconButton
              size="small"
              aria-label={`More for ${entry.name}`}
              data-testid="list-entry-menu"
              onClick={(event) => onRowMenu?.(entry, event.currentTarget)}
            >
              <MoreVertIcon fontSize="small" />
            </IconButton>
          </TableCell>
        </>
      )}
    </>
  );
});


const WIDE_ONLY = { display: { xs: 'none', sm: 'table-cell' } } as const;

// On a phone the table is not a table (direction A of the phone deck, Brian, 2026-12-18). The
// columns left 115px for a card's name, "Mark as bought" wrapped to three lines and the table
// was wider than the screen. Each row is a block now: the picture, then the card with its
// amount and price on one line under it, then the row's action at full size. It is the same
// markup laid out by CSS, so the table and the phone cannot drift apart.
const PHONE = '@media (max-width:599.95px)';
const PHONE_ROWS = {
  '& .MuiTableCell-root': { px: 2 },
  [PHONE]: {
    display: 'block',
    '& thead': { display: 'none' },
    // While selecting, the heading is one line: the box that selects every card.
    '&.is-selecting thead': { display: 'block' },
    '&.is-selecting thead tr': { display: 'block' },
    '&.is-selecting thead th': { display: 'none' },
    '&.is-selecting thead th.head-select': {
      display: 'flex',
      alignItems: 'center',
      width: 'auto',
      px: 0.5,
      py: 0,
      '& .MuiCheckbox-root': { p: 1.5 },
    },
    '& tbody': { display: 'block' },
    '& tbody tr[data-testid="list-entry-row"]': {
      display: 'grid',
      gridTemplateColumns: 'auto 56px minmax(0, 1fr) auto',
      gridTemplateAreas: '"lead image card menu" "lead image amount menu" "lead image action action"',
      columnGap: 1.5,
      alignItems: 'start',
      pl: 0,
      pr: 1,
      py: 1.25,
      borderBottom: 1,
      borderColor: 'divider',
    },
    '& tbody tr:not([data-testid="list-entry-row"])': { display: 'block' },
    '& tbody .MuiTableCell-root': { display: 'block', border: 0, p: 0, textAlign: 'left', width: 'auto' },
    '& tbody .wide-only': { display: 'none' },
    '& tbody .row-lead': { gridArea: 'lead', alignSelf: 'center', ml: -1 },
    '& tbody .row-image': { gridArea: 'image', pt: 0.25 },
    '& tbody .row-card': { gridArea: 'card' },
    '& tbody .row-amount': { gridArea: 'amount', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1 },
    '& tbody .row-action': { gridArea: 'action', pt: 0.75 },
    '& tbody .row-action:empty': { display: 'none' },
    '& tbody .row-menu': { gridArea: 'menu', mt: -1, mr: -1 },
    // Full-size targets: 44px for the menu and the select box.
    '& .row-menu .MuiIconButton-root, & .row-lead .MuiIconButton-root': { width: 44, height: 44 },
    '& .row-lead .MuiCheckbox-root': { p: 1.5 },
    '& [data-testid="list-entry-image"]': { width: 56, height: 78 },
  },
} as const;
const NARROW_ONLY = { display: { xs: 'block', sm: 'none' } } as const;
const NARROW_INLINE = { display: { xs: 'inline', sm: 'none' } } as const;

export const PrintingLabel = ({ entry }: { entry: ListEntry }) =>
  entry.printing === 'exact' ? (
    <Typography variant="body2" color="text.secondary">
      {entry.setName}
      {entry.collectorNumber ? ` #${entry.collectorNumber}` : ''}
    </Typography>
  ) : (
    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
      <Tag>Any printing</Tag>
      {entry.printingCount !== null && entry.cheapestSetName && (
        <Typography variant="caption" color="text.secondary">
          cheapest of {entry.printingCount}: {entry.cheapestSetName}
        </Typography>
      )}
    </Stack>
  );

// An amount with its finishes named, for visitors. It only ever breaks between the finishes,
// so a narrow column reads "1 regular" over "+ 1 foil" and never "1" over "regular".
const FinishAmount = ({ regular, foil }: { regular: number; foil: number }) => {
  if (regular <= 0 || foil <= 0) return <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{finishText(regular, foil)}</Box>;
  return (
    <>
      <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{regular} regular</Box>{' '}
      <Box component="span" sx={{ whiteSpace: 'nowrap' }}>+ {foil} foil</Box>
    </>
  );
};

// How a visitor's amount was worked out, behind a click: what was asked for, what the owner
// already has, what is marked as bought and what is left. The row itself only says what is
// left. Nothing to explain, no button.
const VisitorBreakdown = ({ name, wanted, had, hadLabel, bought, left }: VisitorBreakdownProps) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  if (!wanted && !had && !bought) return null;
  const lines: [string, string | null, string][] = [
    ['Wanted', wanted, 'list-entry-wanted'],
    [hadLabel, had, 'list-entry-had'],
    ['Bought', bought, 'list-entry-bought'],
    ['Left to get', left, 'list-entry-left'],
  ];

  return (
    <>
      <IconButton
        size="small"
        aria-label={`How many of ${name} are wanted`}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        sx={{
          padding: 0,
          ml: 0.5,
          verticalAlign: 'text-bottom',
          color: 'action.disabled',
          '&:hover': { backgroundColor: 'transparent', color: 'primary.main' },
        }}
        data-testid="list-entry-detail"
      >
        <InfoOutlinedIcon fontSize="small" />
      </IconButton>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box
          sx={{ p: 2, display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 3, rowGap: 0.5 }}
          data-testid="list-entry-detail-popover"
        >
          {lines.map(
            ([label, value, testId]) =>
              value && (
                <Box key={testId} sx={{ display: 'contents' }}>
                  <Typography variant="body2" color="text.secondary" component="div">
                    {label}
                  </Typography>
                  <Typography
                    variant="body2"
                    component="div"
                    fontWeight={testId === 'list-entry-left' ? 600 : 400}
                    sx={{ textAlign: 'right' }}
                    data-testid={testId}
                  >
                    {value}
                  </Typography>
                </Box>
              ),
          )}
        </Box>
      </Popover>
    </>
  );
};

interface VisitorBreakdownProps {
  name: string;
  wanted: string | null;
  had: string | null;
  hadLabel: string;
  bought: string | null;
  left: string | null;
}

interface VisitorActionProps {
  list: ListView;
  entry: ListEntry;
  done: boolean;
  allBought: boolean;
  // The row is in "Already bought": it says so and holds the way back, never a way to mark.
  boughtRow: boolean;
  busy: boolean;
  // On a grid tile: the buttons are one over the other, each the tile's width.
  stacked?: boolean;
  onBought?: (entry: ListEntry) => void;
  onUnbought?: (entry: ListEntry) => void;
}

export const VisitorAction = ({
  list,
  entry,
  done,
  allBought,
  boughtRow,
  busy,
  stacked = false,
  onBought,
  onUnbought,
}: VisitorActionProps) => {
  const buyHref = generateTCGPlayerLink(
    entry.printing === 'any' ? entry.cheapestTcgplayerId : entry.tcgplayerId,
    entry.pureName || entry.name,
  );
  const buyButton = (
    <Button
      size="small"
      variant="outlined"
      endIcon={<OpenInNewIcon />}
      component="a"
      href={buyHref}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="list-entry-buy"
    >
      Buy
    </Button>
  );

  if (list.type === 'trade') {
    return <Tag>Available</Tag>;
  }
  if (done) {
    return (
      <Tag tone="green" icon={<CheckIcon />}>
        {doneLabel(list)}
      </Tag>
    );
  }
  if (!list.isGift) {
    return buyButton;
  }
  // Anyone can mark a card. Only the browser that marked it is offered the way back, and the
  // API refuses it from anyone else.
  const mine = myBought(entry);
  const undoButton = list.giftMarkingOpen && onUnbought && mine.regular + mine.foil > 0 && (
    <Button
      size="small"
      startIcon={<UndoIcon />}
      disabled={busy}
      onClick={() => onUnbought(entry)}
      data-testid="list-entry-unbought"
    >
      Undo
    </Button>
  );
  if (allBought || boughtRow) {
    return (
      <Stack
        direction={stacked ? 'column' : 'row'}
        spacing={stacked ? 0.5 : 1}
        justifyContent={stacked ? 'center' : { xs: 'flex-start', sm: 'flex-end' }}
        alignItems="center"
      >
        <Tag tone="green" icon={<GiftIcon />} data-testid="list-entry-bought-tag">
          {undoButton && mine.regular + mine.foil >= boughtQuantity(entry) ? 'Bought by you' : 'Bought'}
        </Tag>
        {undoButton}
      </Stack>
    );
  }
  return (
    // On a phone the two buttons share the row's full width, so neither wraps.
    <Stack
      direction={stacked ? 'column' : 'row'}
      spacing={stacked ? 0.75 : 1}
      justifyContent="flex-end"
      alignItems={stacked ? 'stretch' : 'center'}
      sx={{
        '& > .MuiButton-root': { whiteSpace: 'nowrap', minHeight: { xs: 40, sm: 0 }, ...(stacked && { px: 0.5 }) },
        '& > .MuiButton-contained': { flex: stacked ? 'none' : { xs: 1, sm: 'none' } },
      }}
    >
      {buyButton}
      {list.giftMarkingOpen && (
        <Button
          size="small"
          variant="contained"
          startIcon={<GiftIcon />}
          disabled={busy}
          onClick={() => onBought?.(entry)}
          data-testid="list-entry-mark-bought"
        >
          Mark as bought
        </Button>
      )}
    </Stack>
  );
};

