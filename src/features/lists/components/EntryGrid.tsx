'use client';

import { Check as CheckIcon, Edit as EditIcon, MoreVert as MoreVertIcon } from '@mui/icons-material';
import { Box, ButtonBase, IconButton, Popover, Typography } from '@mui/material';
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ListDetail, ListEntry } from '@/api/lists/types';
import CardItem from '@/components/cards/CardItem';
import VirtualizedRowGallery from '@/components/common/VirtualizedRowGallery';
import { Tag } from '@/components/ui/Tag';
import { PriorityTag } from '@/features/lists/components/PriorityTag';
import { StatusButton } from '@/features/lists/components/TrackCell';
import { useCardDisplaySettings, useLayoutSettings } from '@/contexts/DisplaySettingsContext';
import { amountLabel, ownerLabel, tileCard, tileLabel } from '@/features/lists/entryTile';
import { NOTE_COLOR, finishText } from '@/features/lists/listText';
import { boughtFoil, boughtQuantity, boughtReg, isEntryDone } from '@/features/lists/listMath';
import { PriceType } from '@/types/pricing';

type ListView = Pick<ListDetail, 'type' | 'tracking' | 'viewer' | 'userId'>;

interface EntryGridProps {
  list: ListView;
  entries: ListEntry[];
  priceType: PriceType;
  // Owner only: opens the same menu the table row has.
  onRowMenu?: (entry: ListEntry, anchor: HTMLElement) => void;
  // Owner only: makes the tile's label a button that opens the table's Regular and Foils boxes.
  onEditQuantity?: (entry: ListEntry, anchor: HTMLElement) => void;
  // Owner of a gift list who has chosen to see what people marked as bought.
  showBoughtToOwner?: boolean;
  // Owner of a list checked off by hand: each tile gets a status button that checks the card
  // off or back on. Called with whether the card is now done.
  onTick?: (entry: ListEntry, done: boolean) => Promise<boolean>;
  busyCardId?: number | null;
  // A visitor's tile: its own label, and the row's buttons under it.
  visitorLabel?: (entry: ListEntry) => string;
  renderAction?: (entry: ListEntry) => ReactNode;
  // False where the owner does not share prices: the API sends none, so the tile shows none.
  showPrices?: boolean;
  testId?: string;
}

// A list as a grid. The tiles are Browse's own (CardItem in the same gallery), sized and filled
// by the same display settings, with the card's place on the list at the bottom of each.
export const EntryGrid = ({
  list,
  entries,
  priceType,
  onRowMenu,
  onEditQuantity,
  showBoughtToOwner = false,
  onTick,
  busyCardId = null,
  visitorLabel,
  renderAction,
  showPrices = true,
  testId = 'list-entry-grid',
}: EntryGridProps) => {
  const layout = useLayoutSettings();
  const fields = useCardDisplaySettings();
  const { type, tracking, viewer, userId } = list;
  const { nameIsVisible, setIconIsVisible, priceIsVisible } = fields;
  // A long note is cut to two lines on the tile. A click shows all of it.
  const [openNote, setOpenNote] = useState<{ anchor: HTMLElement; text: string } | null>(null);

  const renderItem = useCallback(
    (entry: ListEntry) => {
      const done = isEntryDone({ tracking }, entry);
      // With a status button the pill is the amount only; the button says whether it is done.
      const hasStatus = Boolean(onTick) && tracking === 'ticks';
      const label = hasStatus ? amountLabel({ type, tracking }, entry) : ownerLabel({ type, tracking }, entry);
      const bought = showBoughtToOwner ? boughtQuantity(entry) : 0;
      return (
        <Box sx={{ height: '100%' }} data-testid="list-entry-tile" data-card-id={entry.cardId}>
          <CardItem
            {...tileCard(entry, { viewer, userId })}
            priceType={priceType}
            display={{
              nameIsVisible,
              setIsVisible: setIconIsVisible,
              priceIsVisible: priceIsVisible && showPrices,
              quantityIsVisible: false,
              goalProgressIsVisible: false,
              locationsIsVisible: false,
            }}
            footer={
              <>
              <Box
                sx={{ mt: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}
                data-testid="list-entry-tile-footer"
              >
                {onEditQuantity ? (
                  <ButtonBase
                    onClick={(event) => {
                      event.stopPropagation();
                      onEditQuantity(entry, event.currentTarget);
                    }}
                    aria-label={`${label}. Change for ${entry.name}`}
                    sx={{ borderRadius: 1, '&:hover': { backgroundColor: 'action.hover' } }}
                    data-testid="list-entry-quantity"
                  >
                    <Tag
                      tone={done && !hasStatus ? 'green' : 'neutral'}
                      icon={done && !hasStatus ? <CheckIcon /> : undefined}
                      data-testid="list-entry-tile-label"
                    >
                      {label}
                    </Tag>
                    <EditIcon sx={{ ml: 0.5, fontSize: 16, color: 'text.secondary' }} />
                  </ButtonBase>
                ) : (
                  <Tag
                    tone={done && type !== 'trade' ? 'green' : 'neutral'}
                    icon={done && type !== 'trade' ? <CheckIcon /> : undefined}
                    data-testid="list-entry-tile-label"
                  >
                    {visitorLabel ? visitorLabel(entry) : tileLabel({ type, tracking }, entry)}
                  </Tag>
                )}
                {onRowMenu && (
                  <IconButton
                    size="small"
                    aria-label={`More for ${entry.name}`}
                    data-testid="list-entry-menu"
                    onClick={(event) => onRowMenu(entry, event.currentTarget)}
                    sx={{ p: 0.25 }}
                  >
                    <MoreVertIcon fontSize="small" />
                  </IconButton>
                )}
              </Box>
              {onTick && hasStatus && (
                // A status, not a form control: a checkbox here was tried on 2026-12-12 and Brian
                // found it ugly. Like the table's box it follows the server, so it changes when
                // the save comes back.
                <Box sx={{ mt: 0.75, textAlign: 'center' }}>
                  <StatusButton
                    type={type}
                    name={entry.name}
                    done={done}
                    disabled={busyCardId === entry.cardId}
                    onClick={() => void onTick(entry, !done)}
                    testId="list-entry-tile-status"
                  />
                </Box>
              )}
              {renderAction && (
                <Box sx={{ mt: 0.75, px: 0.5, textAlign: 'center' }} data-testid="list-entry-tile-action">
                  {renderAction(entry)}
                </Box>
              )}
              {entry.priority && (
                <Box sx={{ mt: 0.5, textAlign: 'center' }}>
                  <PriorityTag priority={entry.priority} cardName={entry.name} />
                </Box>
              )}
              {bought > 0 && !done && (
                <Typography
                  variant="caption"
                  color="success.main"
                  component="div"
                  sx={{ mt: 0.5, textAlign: 'center' }}
                  data-testid="list-entry-tile-bought"
                >
                  Someone marked {finishText(boughtReg(entry), boughtFoil(entry))} as bought
                </Typography>
              )}
              {entry.note && (
                <ButtonBase
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenNote({ anchor: event.currentTarget, text: entry.note ?? '' });
                  }}
                  aria-label={`Note for ${entry.name}`}
                  sx={{ mt: 0.5, px: 1, width: '100%', justifyContent: 'center', borderRadius: 1 }}
                  data-testid="list-entry-tile-note"
                >
                  <TileNote note={entry.note} />
                </ButtonBase>
              )}
              </>
            }
          />
        </Box>
      );
    },
    [
      type,
      tracking,
      viewer,
      userId,
      priceType,
      nameIsVisible,
      setIconIsVisible,
      priceIsVisible,
      onRowMenu,
      showBoughtToOwner,
      onEditQuantity,
      onTick,
      busyCardId,
      visitorLabel,
      renderAction,
      showPrices,
    ],
  );

  return (
    <>
      <VirtualizedRowGallery
        items={entries}
        renderItem={renderItem}
        columnsPerRow={layout.cardsPerRow}
        mobileColumnsPerRow={layout.mobileCardsPerRow}
        galleryWidth={100}
        horizontalPadding={layout.cardSizeMargin}
        computeItemKey={(index) => entries[index]?.cardId ?? index}
        emptyStateComponent={
          <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No cards on this list yet.
          </Typography>
        }
        data-testid={testId}
      />
      <Popover
        open={Boolean(openNote)}
        anchorEl={openNote?.anchor}
        onClose={() => setOpenNote(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, maxWidth: 300 }}>
          <Typography
            variant="body2"
            component="div"
            color={NOTE_COLOR}
            // The whole note, drawn as the tile draws it: the note colour, italic, in quote marks.
            sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', fontStyle: 'italic' }}
            data-testid="list-entry-tile-note-full"
          >
            “{openNote?.text}”
          </Typography>
        </Box>
      </Popover>
    </>
  );
};

// A note on a tile, in quote marks and cut to two lines. When it is cut the closing mark would
// be lost behind the "…", so it is drawn again after the text.
const TileNote = ({ note }: { note: string }) => {
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [isCut, setIsCut] = useState(false);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element) return undefined;
    const measure = () => setIsCut(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [note]);

  return (
    <Typography
      variant="caption"
      color={NOTE_COLOR}
      component="span"
      sx={{ display: 'flex', alignItems: 'flex-end', fontStyle: 'italic', minWidth: 0 }}
    >
      <Box
        component="span"
        ref={textRef}
        sx={{
          textAlign: 'center',
          overflowWrap: 'anywhere',
          // Italic marks lean past the edge of the box, and the cut below would shave them off.
          px: '0.35em',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        “{note}”
      </Box>
      {isCut && (
        <Box component="span" aria-hidden sx={{ ml: '-0.35em' }} data-testid="list-entry-tile-note-close">
          ”
        </Box>
      )}
    </Typography>
  );
};
