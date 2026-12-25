'use client';

import { FormControl, InputLabel, MenuItem, Select, SelectChangeEvent, Typography } from '@mui/material';
import { useSnackbar } from 'notistack';
import {
  CURRENCY_LABEL,
  CURRENCY_SAVE_ERROR,
  convertedNote,
  fallbackNote,
} from '@/features/currency/currencyText';
import { useCurrency } from '@/hooks/useCurrency';
import { useCurrencyState } from '@/hooks/useMoney';
import { CURRENCIES, currencyLabel } from '@/utils/currencies';
import { BASE_CURRENCY, activeConversion, isCurrencyFallback } from '@/utils/money';

interface CurrencySelectProps {
  size?: 'small' | 'medium';
  // The line under the dropdown saying what the prices were converted with.
  showNote?: boolean;
  maxWidth?: number | string;
}

// The one control that picks the currency. On the account it saves to the account, logged out it
// saves to this browser.
export const CurrencySelect = ({ size = 'medium', showNote = true, maxWidth = 300 }: CurrencySelectProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const { currency, setCurrency, isSaving } = useCurrency();

  const handleChange = async (event: SelectChangeEvent<string>) => {
    try {
      await setCurrency(event.target.value);
    } catch {
      enqueueSnackbar(CURRENCY_SAVE_ERROR, { variant: 'error' });
    }
  };

  return (
    <>
      <FormControl fullWidth size={size} sx={{ maxWidth }}>
        <InputLabel id="currency-select-label">{CURRENCY_LABEL}</InputLabel>
        <Select
          labelId="currency-select-label"
          label={CURRENCY_LABEL}
          value={currency}
          onChange={handleChange}
          disabled={isSaving}
          data-testid="currency-select"
          MenuProps={{ slotProps: { paper: { sx: { maxHeight: 360 } } } }}
        >
          {CURRENCIES.map(({ code }) => (
            <MenuItem key={code} value={code} data-testid={`currency-option-${code}`}>
              {currencyLabel(code)}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      {showNote && <CurrencyNote />}
    </>
  );
};

// Says prices are converted, with the rate and its day. Says nothing for US dollars. Reads only
// the shared currency state, so it can sit in any component.
export const CurrencyNote = ({ sx }: { sx?: object }) => {
  const state = useCurrencyState();
  const shown = activeConversion(state);

  if (isCurrencyFallback(state)) {
    return (
      <Typography variant="caption" color="warning.main" data-testid="currency-note" sx={{ display: 'block', mt: 1, ...sx }}>
        {fallbackNote(state.currency)}
      </Typography>
    );
  }
  if (shown.currency === BASE_CURRENCY) return null;

  return (
    <Typography variant="caption" color="text.secondary" data-testid="currency-note" sx={{ display: 'block', mt: 1, ...sx }}>
      {convertedNote(shown.currency, shown.rate, state.rateDate, state.locale)}
    </Typography>
  );
};
