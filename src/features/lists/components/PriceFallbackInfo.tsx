'use client';

import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { Box, IconButton, Popover, Typography } from '@mui/material';
import { useState } from 'react';
import type { ListEntry, ListPriceType } from '@/api/lists/types';
import { priceTypeText } from '@/features/lists/listText';

// The price type a card's regular price came from, when it is not the one the page asked for.
// The API falls back to another type when a card has no price of the chosen one.
export const fallbackPriceType = (
  entry: Pick<ListEntry, 'priceReg' | 'priceRegType'>,
  asked: ListPriceType | undefined,
): ListPriceType | null =>
  asked && entry.priceReg && entry.priceRegType && entry.priceRegType !== asked ? entry.priceRegType : null;

export const fallbackPriceText = (asked: ListPriceType, shown: ListPriceType): string =>
  `${priceTypeText(asked)} is not available. Showing ${priceTypeText(shown).toLowerCase()} instead.`;

interface PriceFallbackInfoProps {
  asked: ListPriceType;
  shown: ListPriceType;
}

// What the card tiles and card pages say beside a price that is not the type chosen (Brian,
// 2026-12-20). The button is sized and coloured like the table's other info button
// (`list-entry-detail`), so a row's two match. A click, not a hover, so it works on a phone.
export const PriceFallbackInfo = ({ asked, shown }: PriceFallbackInfoProps) => {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  return (
    <>
      <IconButton
        size="small"
        aria-label="About this price"
        onClick={(event) => {
          event.stopPropagation();
          setAnchorEl(event.currentTarget);
        }}
        sx={{
          ml: 0.5,
          padding: 0,
          verticalAlign: 'text-bottom',
          color: 'action.disabled',
          '&:hover': { backgroundColor: 'transparent', color: 'primary.main' },
        }}
        data-testid="list-entry-price-info"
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
        <Box sx={{ p: 2, maxWidth: 300 }} data-testid="list-entry-price-info-text">
          <Typography variant="body2" component="div" sx={{ fontWeight: 'bold', mb: 0.5 }}>
            Price Information
          </Typography>
          <Typography variant="body2" component="div" color="text.secondary">
            {fallbackPriceText(asked, shown)}
          </Typography>
        </Box>
      </Popover>
    </>
  );
};
