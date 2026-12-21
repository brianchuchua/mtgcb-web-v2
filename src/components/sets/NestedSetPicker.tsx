'use client';

import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Autocomplete, Box, Button, IconButton, TextField, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { createContext, forwardRef, useContext, useMemo, useRef, useState } from 'react';
import type { HTMLAttributes } from 'react';
import {
  NESTED_SETS_SHOWN,
  type NestableSet,
  type NestedSet,
  countSets,
  nestSets,
  visibleSets,
} from '@/utils/sets/nestSets';

interface NestedSetPickerProps {
  sets: NestableSet[];
  // The chosen set's id, or null for every set.
  value: string | null;
  onChange: (set: NestedSet | null) => void;
  loading?: boolean;
  label?: string;
  placeholder?: string;
  sx?: SxProps<Theme>;
  'data-testid'?: string;
}

// A set dropdown that opens on the main sets, newest first. Promos, tokens, variants and the
// like sit under their parent, indented. They show when the parent's arrow is clicked, or once
// something is typed, so a family is read together. Picking a set means that one set, not the
// sets under it.
export const NestedSetPicker = ({
  sets,
  value,
  onChange,
  loading,
  label = 'Set',
  placeholder = 'All sets',
  sx,
  'data-testid': testId = 'set-picker',
}: NestedSetPickerProps) => {
  const nested = useMemo(() => nestSets(sets), [sets]);
  // The same object until the choice changes: the box resets its text when this changes.
  const chosen = useMemo(() => nested.find((set) => set.id === value) ?? null, [nested, value]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // What is in the box, to know how many sets there are to show. The chosen set's name is not a
  // search.
  const [typed, setTyped] = useState('');
  const text = chosen && typed === chosen.label ? '' : typed;
  const [limit, setLimit] = useState(NESTED_SETS_SHOWN);
  const hasMore = countSets(nested, text) > limit;
  const listboxRef = useRef<HTMLUListElement | null>(null);
  const showMore = () => {
    // The list jumps to the top when its rows change, so it is put back where it was.
    const top = listboxRef.current?.scrollTop ?? 0;
    setLimit((current) => current + NESTED_SETS_SHOWN);
    requestAnimationFrame(() => {
      if (listboxRef.current) listboxRef.current.scrollTop = top;
    });
  };
  const more = useMemo(() => ({ hasMore, showMore, listboxRef, testId }), [hasMore, testId]);

  return (
    <MoreContext.Provider value={more}>
    <Autocomplete<NestedSet, false, false, false>
      size="small"
      options={nested}
      value={chosen}
      onChange={(_event, option) => onChange(option)}
      onInputChange={(_event, input) => {
        setTyped(input);
        setLimit(NESTED_SETS_SHOWN);
      }}
      onClose={() => setLimit(NESTED_SETS_SHOWN)}
      getOptionLabel={(option) => option.label}
      getOptionKey={(option) => option.id}
      isOptionEqualToValue={(option, other) => option.id === other.id}
      // With a set chosen the box holds its name. That is not a search: the main sets are shown.
      filterOptions={(all, state) =>
        visibleSets(all, chosen && state.inputValue === chosen.label ? '' : state.inputValue, { expanded, limit })
      }
      loading={loading}
      noOptionsText="No sets with that name"
      sx={sx}
      data-testid={testId}
      slotProps={{ paper: { sx: { minWidth: 320 } }, listbox: { component: SetListbox } }}
      renderOption={(props, option, state) => {
        const { key: _key, ...rest } = props as typeof props & { key: string };
        const searching = state.inputValue.trim() !== '' && state.inputValue !== chosen?.label;
        const open = expanded.has(option.id);
        return (
          <Box
            component="li"
            key={option.id}
            {...rest}
            data-testid={`${testId}-option`}
            data-set-id={option.id}
            data-depth={option.depth}
            sx={{ pl: `${16 + option.depth * 20}px !important`, pr: '8px !important', gap: 1 }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="body2"
                component="div"
                color={option.depth === 0 ? 'text.primary' : 'text.secondary'}
                sx={{ fontWeight: option.depth === 0 ? 500 : 400 }}
              >
                {option.label}
              </Typography>
              {/* What is under this set, while it is not on screen. */}
              {!searching && !open && option.descendantCount > 0 && (
                <Typography variant="caption" color="text.secondary" component="div">
                  {option.descendantCount === 1 ? '1 related set' : `${option.descendantCount} related sets`}
                </Typography>
              )}
            </Box>
            {/* Opens the set's children without choosing it. A search already shows them. */}
            {!searching && option.descendantCount > 0 && (
              <IconButton
                size="small"
                aria-label={open ? `Hide sets under ${option.name}` : `Show sets under ${option.name}`}
                aria-expanded={open}
                // Keeps the cursor in the box, so the dropdown stays open.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  toggle(option.id);
                }}
                data-testid={`${testId}-expand`}
              >
                {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
              </IconButton>
            )}
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: {
              ...params.inputProps,
              maxLength: 255,
              'data-testid': `${testId}-input`,
              autoComplete: 'off',
            },
          }}
        />
      )}
    />
    </MoreContext.Provider>
  );
};

interface More {
  hasMore: boolean;
  showMore: () => void;
  listboxRef: { current: HTMLUListElement | null };
  testId: string;
}

const MoreContext = createContext<More | null>(null);

// The dropdown's list, with "Show more sets" under the last set while there are more. It is one
// component for the life of the picker, so the list is not rebuilt when more are shown.
const SetListbox = forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement>>(({ children, ...props }, ref) => {
  const more = useContext(MoreContext);
  return (
    <ul
      {...props}
      ref={(node) => {
        if (more) more.listboxRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
    >
      {children}
      {more?.hasMore && (
        <Box component="li" sx={{ display: 'block', p: 0 }}>
          <Button
            fullWidth
            // Keeps the cursor in the box, so the dropdown stays open.
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              more.showMore();
            }}
            startIcon={<ExpandMoreIcon />}
            sx={{ py: 1, borderTop: 1, borderColor: 'divider', borderRadius: 0, textTransform: 'none' }}
            data-testid={`${more.testId}-more`}
          >
            Show more sets
          </Button>
        </Box>
      )}
    </ul>
  );
});

SetListbox.displayName = 'SetListbox';
