'use client';

import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import { useEffect, useState } from 'react';
import type { ListDetail } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { Tag } from '@/components/ui/Tag';
import { useTCGPlayer } from '@/context/TCGPlayerContext';
import {
  BuyGroup,
  TCGPLAYER_MASS_ENTRY_CHUNK,
  buildTcgplayerImport,
  buyGroups,
  buyLines,
  buyTotals,
} from '@/features/lists/listMath';
import { cardCount } from '@/features/lists/listText';
import { useMoney } from '@/hooks/useMoney';
import { getFormTarget } from '@/utils/browser/detectSafari';

interface BuyListDialogProps {
  open: boolean;
  onClose: () => void;
  list: ListDetail;
}

// Mass buying goes to TCGplayer only. Regular and foil copies go in as separate mass entries, in
// batches of 500, the same way the goal buy button sends them (TCGPlayerSplitByFinishDialog and
// TCGPlayerSplitByFinishChunksDialog): TCGplayer's mass entry cannot ask for a finish, so the
// person picks it under "Item Options" after each import.
export const BuyListDialog = ({ open, onClose, list }: BuyListDialogProps) => {
  const money = useMoney();
  const { submitToTCGPlayer } = useTCGPlayer();
  const [submitted, setSubmitted] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (open) setSubmitted(new Set());
  }, [open]);

  const totals = buyTotals(list, list.entries);
  const groups = buyGroups(buyLines(list, list.entries));
  const hasRegular = groups.some((group) => group.finish === 'regular');
  const hasFoil = groups.some((group) => group.finish === 'foil');
  const isBatched = groups.some((group) => group.parts > 1);
  const subtracts = list.type !== 'plain' && list.tracking !== 'off';
  const subtractLabel =
    list.isGift && list.boughtRevealed
      ? 'Already acquired or bought'
      : list.tracking === 'collection'
        ? 'Already in your collection'
        : 'Already acquired';

  const handleImport = (group: BuyGroup) => {
    submitToTCGPlayer(buildTcgplayerImport(group.lines, group.finish), getFormTarget());
    setSubmitted((previous) => new Set(previous).add(groupId(group)));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ elevation: 1 }} data-testid="buy-list-dialog">
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>Buy from {list.name}</DialogTitle>
      <DialogContent>
        {/* A gift list whose marks the owner has not asked to see: Buy cannot leave out what
            someone already bought, so it says so before anything is sent. */}
        {list.isGift && !list.boughtRevealed && (
          <Notice kind="warning" sx={{ mb: 2 }} data-testid="buy-list-hidden-marks">
            {HIDDEN_MARKS_WARNING}
          </Notice>
        )}
        <Stack spacing={0.75} sx={{ mb: 2 }}>
          <SummaryRow label="Cards on the list" value={`${totals.totalQuantity}`} />
          {subtracts && <SummaryRow label={subtractLabel} value={`− ${totals.alreadyQuantity}`} muted />}
          <Divider />
          <SummaryRow label="To buy" value={cardCount(totals.toBuyQuantity)} strong testId="buy-list-to-buy" />
        </Stack>

        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="baseline">
            <Typography variant="body2" color="text.secondary">
              Estimated total
            </Typography>
            <Typography variant="h5" color="warning.main" data-testid="buy-list-total">
              {money(totals.toBuyValue)}
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {totals.exactQuantity} sent as exact printings, {totals.anyQuantity} as any printing (priced at the
            cheapest).
          </Typography>
        </Paper>

        {groups.length > 0 && (
          <>
            <Notice kind="warning" sx={{ mb: 2 }} data-testid="buy-list-finish-notice">
              {finishNotice(hasRegular, hasFoil)}
              {isBatched &&
                ` TCGPlayer has issues with over ${TCGPLAYER_MASS_ENTRY_CHUNK} cards at once, so large imports are split into batches. Each button opens a new TCGPlayer tab.`}
            </Notice>

            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              {groups.length > 1 ? 'Mass Entry Options:' : 'Mass Entry:'}
            </Typography>
            <Stack spacing={1}>
              {groups.map((group) => {
                const isSubmitted = submitted.has(groupId(group));
                const isFoil = group.finish === 'foil';
                return (
                  <FinishButton
                    key={groupId(group)}
                    variant="outlined"
                    color={isSubmitted ? 'success' : isFoil ? 'secondary' : 'primary'}
                    onClick={() => handleImport(group)}
                    fullWidth
                    data-testid={`buy-list-import-${groupId(group)}`}
                  >
                    <span>
                      {groupLabel(group)}
                      {isSubmitted && ' ✓'}
                    </span>
                    <Tag tone={isSubmitted ? 'green' : isFoil ? 'purple' : 'neutral'} sx={{ ml: 2 }}>
                      {`${cardCount(group.cardCount)}, ${group.quantity} total`}
                    </Tag>
                  </FinishButton>
                );
              })}
            </Stack>
          </>
        )}

        <Box sx={{ mt: 2 }}>
          <Notice kind="note">
            TCGPlayer&apos;s cart optimizer can swap printings and conditions. If the exact printing matters, turn on
            Keep Current Printing before you optimize.
          </Notice>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export const HIDDEN_MARKS_WARNING =
  'People may have marked some of these as bought. Those marks are hidden from you, so you could end up with two of a card.';

const groupId = (group: BuyGroup): string => `${group.finish}-${group.part}`;

const groupLabel = (group: BuyGroup): string => {
  const noun = group.finish === 'foil' ? 'Foil' : 'Regular';
  if (group.parts === 1) return `Import ${noun} Cards`;
  const start = (group.part - 1) * TCGPLAYER_MASS_ENTRY_CHUNK + 1;
  return `${noun} cards ${start}-${start + group.cardCount - 1}`;
};

// The same instructions the goal buy dialogs give.
const finishNotice = (hasRegular: boolean, hasFoil: boolean): string => {
  if (hasRegular && hasFoil) {
    return 'This list has both regular and foil cards. It is easiest to import these into TCGPlayer by grouping foils and regulars separately. For foil cards, after importing, under "Item Options" in TCGPlayer, make sure only "Foil" is checked. For regular cards, make sure "Foil" is unchecked.';
  }
  if (hasFoil) {
    return 'After importing these foil cards into TCGPlayer, you must mark them as foils. Under "Item Options" in TCGPlayer, make sure only "Foil" is checked.';
  }
  return 'After importing these cards into TCGPlayer, make sure they are not marked as foils. Under "Item Options" in TCGPlayer, make sure "Foil" is unchecked.';
};

const FinishButton = styled(Button)(({ theme }) => ({
  justifyContent: 'space-between',
  textTransform: 'none',
  padding: theme.spacing(1.5, 2),
}));

interface SummaryRowProps {
  label: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
  testId?: string;
}

const SummaryRow = ({ label, value, muted, strong, testId }: SummaryRowProps) => (
  <Stack direction="row" justifyContent="space-between">
    <Typography variant="body2" color={muted ? 'text.secondary' : 'text.primary'} fontWeight={strong ? 600 : 400}>
      {label}
    </Typography>
    <Typography
      variant="body2"
      color={muted ? 'text.secondary' : 'text.primary'}
      fontWeight={strong ? 600 : 400}
      data-testid={testId}
    >
      {value}
    </Typography>
  </Stack>
);
