'use client';

import { FormControl, InputLabel, MenuItem, Select, Stack } from '@mui/material';
import type { ListSortDirection } from '@/api/lists/types';
import { type SortChoice, type SortField, hasDirection, parseSort, sortChoice, sortFieldLabel } from '@/features/lists/sortFields';

interface ListSortControlsProps {
  value: SortChoice;
  onChange: (choice: SortChoice) => void;
  // The fields on offer, in order. A visitor is not offered price where the owner shares none.
  fields: readonly SortField[];
  // A visitor's name for the owner's own order.
  manualLabel?: string;
}

// A list's "Sort" and "Order" boxes, the same pair as on Browse (2026-12-18). The owner's page
// and a visitor's draw this one component. "My order" has no direction, so its Order box is off.
export const ListSortControls = ({ value, onChange, fields, manualLabel }: ListSortControlsProps) => {
  const { field, direction } = parseSort(value);
  const label = (option: SortField) => (option === 'manual' && manualLabel ? manualLabel : sortFieldLabel(option));
  return (
    // On a phone the pair has a line of its own: beside the other buttons the Sort box had 25px.
    <Stack direction="row" spacing={1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
      <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 190 }, flex: { xs: 1, sm: 'none' } }}>
        <InputLabel id="list-sort-label">Sort</InputLabel>
        <Select
          labelId="list-sort-label"
          label="Sort"
          value={field}
          // A new field starts the way it always has: A to Z, dearest first, newest first.
          onChange={(event) => onChange(sortChoice(event.target.value as SortField))}
          data-testid="list-sort"
        >
          {fields.map((option) => (
            <MenuItem key={option} value={option} data-testid={`list-sort-${option}`}>
              {label(option)}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl size="small" sx={{ minWidth: 90 }} disabled={!hasDirection(field)}>
        <InputLabel id="list-sort-order-label">Order</InputLabel>
        <Select
          labelId="list-sort-order-label"
          label="Order"
          value={direction}
          onChange={(event) => onChange(sortChoice(field, event.target.value as ListSortDirection))}
          data-testid="list-sort-order"
        >
          <MenuItem value="asc" data-testid="list-sort-order-asc">
            ASC
          </MenuItem>
          <MenuItem value="desc" data-testid="list-sort-order-desc">
            DESC
          </MenuItem>
        </Select>
      </FormControl>
    </Stack>
  );
};
