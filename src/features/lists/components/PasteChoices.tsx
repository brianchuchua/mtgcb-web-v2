'use client';

import { Autocomplete, Box, ListItemText, TextField, Typography } from '@mui/material';
import { useMemo } from 'react';
import { useGetListPrintingsOfCardQuery } from '@/api/lists/listsApi';
import type { ListCardPrinting, ListPriceType, NamedListCardChoice } from '@/api/lists/types';
import { NO_AUTOFILL } from '@/features/lists/noAutofill';
import { choicePrintings, choiceReason } from '@/features/lists/pasteChoices';
import { printingName, printingPrice } from '@/features/lists/printings';
import { useMoney } from '@/hooks/useMoney';

// What the owner picked for a line: 'any', a printing's card id, or nothing yet.
export type PastePick = string | null;

const ANY = 'any';
// How many printings a dropdown draws at once. Typing a set name finds the rest.
const PRINTINGS_SHOWN = 100;

interface PasteChoicesProps {
  listId: number;
  choices: NamedListCardChoice[];
  picks: PastePick[];
  onPick: (index: number, pick: PastePick) => void;
  priceType?: ListPriceType;
}

// Pasted lines whose set code did not settle on one printing, each with its card's printings to
// pick from. A line left alone is not added.
export const PasteChoices = ({ listId, choices, picks, onPick, priceType }: PasteChoicesProps) => (
  <Box sx={{ mb: 2 }} data-testid="paste-choices">
    <Typography variant="subtitle2" component="div">
      Pick a printing
    </Typography>
    <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 1.5 }}>
      {choices.length === 1 ? 'A line was' : 'Some lines were'} not added yet since there are multiple possible printings. Please choose one:
    </Typography>
    {choices.map((choice, index) => (
      <PasteChoiceRow
        key={`${choice.label}-${index}`}
        listId={listId}
        choice={choice}
        pick={picks[index] ?? null}
        onPick={(pick) => onPick(index, pick)}
        priceType={priceType}
      />
    ))}
  </Box>
);

interface Option {
  value: string;
  label: string;
  printing: ListCardPrinting | null;
}

interface PasteChoiceRowProps {
  listId: number;
  choice: NamedListCardChoice;
  pick: PastePick;
  onPick: (pick: PastePick) => void;
  priceType?: ListPriceType;
}

const PasteChoiceRow = ({ listId, choice, pick, onPick, priceType }: PasteChoiceRowProps) => {
  const money = useMoney();
  const { data, isFetching } = useGetListPrintingsOfCardQuery({ listId, cardId: choice.cardId, priceType });
  const options = useMemo<Option[]>(
    () => [
      { value: ANY, label: 'Any printing', printing: null },
      ...choicePrintings(choice, data?.data ?? []).map((printing) => ({
        value: String(printing.cardId),
        label: printingName(printing),
        printing,
      })),
    ],
    [choice, data],
  );
  // Kept the same object until the pick changes, so the box does not reset what is being typed.
  const selected = useMemo(() => options.find((option) => option.value === pick) ?? null, [options, pick]);
  const matched = new Set(choice.matchCardIds);
  const count = options.length - 1;

  return (
    <Box sx={{ mb: 1.5 }} data-testid="paste-choice" data-label={choice.label}>
      <Typography variant="body2" component="div" sx={{ fontFamily: 'monospace' }}>
        {choice.quantity} {choice.label}
        {choice.foil ? ' *F*' : ''}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        component="div"
        sx={{ mb: 0.75 }}
        data-testid="paste-choice-reason"
      >
        {choiceReason(choice)}
        {count > PRINTINGS_SHOWN && ` ${count} printings. Type a set name to find one.`}
      </Typography>
      <Autocomplete
        size="small"
        fullWidth
        openOnFocus
        selectOnFocus
        loading={isFetching}
        options={options}
        value={selected}
        onChange={(_event, option) => onPick(option ? option.value : null)}
        isOptionEqualToValue={(option, value) => option.value === value.value}
        getOptionLabel={(option) => option.label}
        // Two printings can share a set name and number, so the label is not a key.
        getOptionKey={(option) => String(option.value)}
        filterOptions={(all, state) => {
          const typed = state.inputValue.trim().toLowerCase();
          const found = all.filter((option) => option.printing && option.label.toLowerCase().includes(typed));
          return [all[0], ...found.slice(0, PRINTINGS_SHOWN)];
        }}
        renderOption={(props, option) => {
          const { key, ...rest } = props as React.HTMLAttributes<HTMLLIElement> & { key: string };
          const price = option.printing ? printingPrice(option.printing, money) : null;
          const note = !option.printing
            ? 'Shown and priced as the cheapest printing'
            : matched.has(option.printing.cardId)
              ? `Set code ${choice.setCode}`
              : option.printing.onList
                ? 'Already on this list'
                : undefined;
          return (
            <li key={key} {...rest} data-testid={`paste-choice-option-${option.value}`}>
              <ListItemText primary={option.label} secondary={note} />
              {price && (
                <Typography variant="body2" color="text.secondary" sx={{ pl: 2, whiteSpace: 'nowrap' }}>
                  {price}
                </Typography>
              )}
            </li>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder="Pick a printing"
            slotProps={{
              htmlInput: { ...params.inputProps, 'aria-label': `Printing for ${choice.label}`, ...NO_AUTOFILL },
            }}
          />
        )}
        data-testid="paste-choice-select"
      />
    </Box>
  );
};
