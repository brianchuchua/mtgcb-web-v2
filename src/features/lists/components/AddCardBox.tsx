'use client';

import { Autocomplete, Box, CircularProgress, TextField, Typography, debounce } from '@mui/material';
import { useSnackbar } from 'notistack';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLazyGetCardsQuery } from '@/api/browse/browseApi';
import type { CardModel } from '@/api/browse/types';
import { useAddCardToListMutation, useAddCardsToListByNameMutation } from '@/api/lists/listsApi';
import { useGetAllSetsQuery } from '@/api/sets/setsApi';
import type { List } from '@/api/lists/types';
import { NestedSetPicker } from '@/components/sets/NestedSetPicker';
import { usePriceType } from '@/contexts/DisplaySettingsContext';
import { quickAddQuantities } from '@/features/lists/addToList';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { getCardImageUrl } from '@/utils/cards/getCardImageUrl';
import type { NestedSet } from '@/utils/sets/nestSets';
import { SEARCH_TEXT_MAX_LENGTH } from '@/utils/validationLimits';

const SEARCH_LIMIT = 60;
// With a set chosen the box lists the set, so it asks for a whole page of it.
const SET_SEARCH_LIMIT = 500;
const MIN_SEARCH_LENGTH = 2;

interface AddCardBoxProps {
  list: Pick<List, 'id' | 'name' | 'printingDefault'>;
}

interface CardOption {
  key: string;
  name: string;
  detail: string;
  card: CardModel;
}

// The box is never switched off while a card is being saved: that would take the cursor out of
// it. A second pick during a save is ignored instead.
// Type a name, pick a card, and it is on the list. One copy each time, so picking it again adds
// another. A list that takes any printing offers each name once.
// A list that adds exact printings also has a set box. With a set chosen the search stays inside
// it, and with nothing typed the box lists the set's cards. The set stays chosen between adds. A
// list that takes any printing has no set box: the API picks the printing there.
export const AddCardBox = ({ list }: AddCardBoxProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [priceType] = usePriceType();
  const [searchCards, { data, isFetching, originalArgs }] = useLazyGetCardsQuery();
  const [addCardToList] = useAddCardToListMutation();
  const [addCardsByName] = useAddCardsToListByNameMutation();
  const [inputValue, setInputValue] = useState('');
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const anyPrinting = list.printingDefault === 'any';
  const [chosenSet, setChosenSet] = useState<NestedSet | null>(null);
  const { data: setsResponse, isFetching: isLoadingSets } = useGetAllSetsQuery(undefined, { skip: anyPrinting });
  const allSets = useMemo(() => setsResponse?.data?.sets ?? [], [setsResponse]);
  const setId = anyPrinting ? null : (chosenSet?.id ?? null);

  const debouncedSetSearch = useMemo(() => debounce((value: string) => setSearch(value), 300), []);
  useEffect(() => () => debouncedSetSearch.clear(), [debouncedSetSearch]);

  useEffect(() => {
    const named = search.length >= MIN_SEARCH_LENGTH;
    if (!named && !setId) return;
    // The API orders these. Nothing here re-sorts them.
    searchCards(
      setId
        ? {
            ...(named && { name: search }),
            setId: { OR: [setId] },
            limit: SET_SEARCH_LIMIT,
            offset: 0,
            sortBy: 'name',
            sortDirection: 'asc',
            priceType,
          }
        : { name: search, limit: SEARCH_LIMIT, offset: 0, sortBy: 'releasedAt', sortDirection: 'desc', priceType },
    );
  }, [search, setId, priceType, searchCards]);

  // The cards on hand are offered only when they answer what is in the boxes now. While a new
  // name or set is being searched, the last answer is not shown: it would offer the wrong cards.
  const typedName = inputValue.trim().length >= MIN_SEARCH_LENGTH ? inputValue.trim() : undefined;
  const askedSetId = (originalArgs?.setId as { OR?: string[] } | undefined)?.OR?.[0] ?? null;
  const isCurrent =
    (typedName !== undefined || Boolean(setId)) &&
    !isFetching &&
    originalArgs?.name === typedName &&
    askedSetId === setId;

  const options = useMemo<CardOption[]>(() => {
    if (!isCurrent) return [];
    const cards = data?.data?.cards ?? [];
    if (!anyPrinting) {
      return cards.map((card) => ({
        key: card.id,
        name: card.name,
        detail: [card.setName, card.collectorNumber ? `#${card.collectorNumber}` : ''].filter(Boolean).join(' '),
        card,
      }));
    }
    const seen = new Set<string>();
    const byName: CardOption[] = [];
    for (const card of cards) {
      const name = card.pureName || card.name;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      byName.push({ key, name, detail: 'Any printing', card });
    }
    return byName;
  }, [data, anyPrinting, isCurrent]);

  const handlePick = async (option: CardOption | null) => {
    if (!option || isAdding) return;
    setIsAdding(true);
    try {
      if (anyPrinting) {
        const result = await addCardsByName({ listId: list.id, cards: [{ name: option.name, quantity: 1 }] }).unwrap();
        if (!result.data || result.data.added + result.data.updated === 0) {
          enqueueSnackbar(`Could not add ${option.name}.`, { variant: 'error' });
          return;
        }
      } else {
        await addCardToList({
          listId: list.id,
          body: { cardId: Number(option.card.id), ...quickAddQuantities(option.card), printing: 'exact' },
        }).unwrap();
      }
      enqueueSnackbar(`Added ${option.name} to ${list.name}`, { variant: 'success' });
      setInputValue('');
      setSearch('');
    } catch (caught) {
      enqueueSnackbar(apiErrorMessage(caught, 'Could not add that card.'), { variant: 'error' });
    } finally {
      setIsAdding(false);
      inputRef.current?.focus();
    }
  };

  // With a set chosen there is something to show before anything is typed.
  const typedEnough = inputValue.trim().length >= MIN_SEARCH_LENGTH || Boolean(setId);

  const cardBox = (
    <Autocomplete<CardOption, false, false, false>
      fullWidth
      openOnFocus
      size="small"
      options={options}
      value={null}
      inputValue={inputValue}
      onInputChange={(_event, value, reason) => {
        // Only what the owner typed or cleared is a search. Picking a card also reports its name
        // here, and searching for that left the box on "Searching" after the first add.
        if (reason !== 'input' && reason !== 'clear') return;
        setInputValue(value);
        const typed = value.trim();
        if (typed.length >= MIN_SEARCH_LENGTH) debouncedSetSearch(typed);
        // Back to the whole set once the name is cleared.
        else if (setId) debouncedSetSearch('');
      }}
      onChange={(_event, option) => handlePick(option)}
      getOptionLabel={(option) => option.name}
      getOptionKey={(option) => option.key}
      isOptionEqualToValue={(option, value) => option.key === value.key}
      // The API already matched these to what was typed.
      filterOptions={(all) => all}
      open={isOpen && typedEnough}
      onOpen={() => setIsOpen(true)}
      onClose={() => setIsOpen(false)}
      loading={!isCurrent}
      loadingText="Searching"
      noOptionsText={!isCurrent ? 'Searching' : chosenSet ? 'No cards with that name in this set' : 'No cards with that name'}
      blurOnSelect={false}
      clearOnBlur={false}
      autoHighlight
      data-testid="list-add-box"
      renderOption={(props, option) => {
        const { key: _key, ...rest } = props as typeof props & { key: string };
        return (
          // The key goes before the spread. After it, the key is lost in a dev build.
          <Box component="li" key={option.key} {...rest} data-testid="list-add-option" sx={{ gap: 1.5 }}>
            <Box
              component="img"
              src={getCardImageUrl(option.card.id)}
              alt=""
              loading="lazy"
              sx={{ width: 30, height: 42, borderRadius: '2px', flexShrink: 0 }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" component="div" noWrap>
                {option.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div" noWrap>
                {option.detail}
              </Typography>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Search for a card to add"
          placeholder="Type a card name"
          inputRef={inputRef}
          slotProps={{
            htmlInput: {
              ...params.inputProps,
              maxLength: SEARCH_TEXT_MAX_LENGTH,
              'data-testid': 'list-add-input',
            },
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {isFetching || isAdding ? <CircularProgress color="inherit" size={18} /> : null}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );

  if (anyPrinting) return <Box sx={{ width: { xs: '100%', sm: CARD_BOX_WIDTH } }}>{cardBox}</Box>;

  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5, width: { xs: '100%', sm: 'auto' } }}>
      <Box sx={{ width: { xs: '100%', sm: CARD_BOX_WIDTH } }}>{cardBox}</Box>
      <NestedSetPicker
        sets={allSets}
        value={chosenSet?.id ?? null}
        onChange={(option) => {
          setChosenSet(option);
          // What was found in the other set is not offered while the new search runs.
          setSearch(inputValue.trim().length >= MIN_SEARCH_LENGTH ? inputValue.trim() : '');
        }}
        loading={isLoadingSets}
        sx={{ width: { xs: '100%', sm: SET_BOX_WIDTH } }}
        data-testid="list-add-set"
      />
    </Box>
  );
};

// Most card names are short. The box used to take up to 420px.
const CARD_BOX_WIDTH = 260;
const SET_BOX_WIDTH = 200;
