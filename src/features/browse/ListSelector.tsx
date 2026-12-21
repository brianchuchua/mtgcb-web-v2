'use client';

import AddIcon from '@mui/icons-material/Add';
import { Box, Divider, FormControl, InputLabel, MenuItem, Select, SelectChangeEvent, Skeleton, Typography } from '@mui/material';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useGetListsQuery } from '@/api/lists/listsApi';
import { LIST_TYPE_INFO } from '@/features/lists/listText';
import { useLoggedInUserId } from '@/features/lists/useListsDisplay';
import { resetSearch, selectSelectedListId, setSelectedListId } from '@/redux/slices/browse';

const NO_LIST = 'No list selected';

interface ListSelectorProps {
  // Whose collection is on screen.
  userId: number;
}

// The search options' list filter: only cards on one of your own lists. Built like the location
// filter above it. It shows on your own collection only (Brian, 2026-12-20): not on Browse and
// not on someone else's collection, whose owner's lists are never shown to anyone.
const ListSelector = ({ userId }: ListSelectorProps) => {
  const dispatch = useDispatch();
  const router = useRouter();
  const isLoggedIn = useLoggedInUserId() === userId;
  const selectedListId = useSelector(selectSelectedListId);
  const { data: listsResponse, isLoading, isSuccess } = useGetListsQuery(undefined, { skip: !isLoggedIn });
  const lists = listsResponse?.data ?? [];
  const selected = lists.find((list) => list.id === selectedListId);

  // A list id from a link someone else sent, or of a list since deleted, filters by nothing the
  // user can see. Drop it once the user's own lists are known.
  const isStale = isLoggedIn && isSuccess && selectedListId != null && !selected;
  useEffect(() => {
    if (isStale) dispatch(setSelectedListId(null));
  }, [isStale, dispatch]);

  if (!isLoggedIn) return null;

  if (isLoading) {
    return (
      <FormControl fullWidth margin="dense">
        <Skeleton variant="rectangular" height={40} />
      </FormControl>
    );
  }

  if (lists.length === 0) return null;

  const handleChange = (event: SelectChangeEvent<number | '' | 'create-new-list'>) => {
    const value = event.target.value;
    if (value === 'create-new-list') return;

    const listId = value === '' ? null : Number(value);
    if (listId !== (selectedListId ?? null)) {
      // As the location filter does: the other filters are cleared, goal and location kept.
      dispatch(resetSearch({ preserveGoal: true, preserveLocation: true }));
      dispatch(setSelectedListId(listId));
    }
  };

  return (
    <Box data-testid="list-filter-selector">
      <FormControl fullWidth margin="dense" sx={{ mt: 0 }}>
        <InputLabel id="list-filter-label" shrink>
          List
        </InputLabel>
        <Select
          labelId="list-filter-label"
          value={selected ? selected.id : ''}
          onChange={handleChange}
          label="List"
          displayEmpty
          renderValue={() => selected?.name ?? NO_LIST}
          SelectDisplayProps={{ 'data-testid': 'list-filter-select' } as React.HTMLAttributes<HTMLDivElement>}
        >
          <MenuItem value="" data-testid="list-filter-option-none">
            <em>{NO_LIST}</em>
          </MenuItem>
          <Divider />
          {lists.map((list) => (
            <MenuItem key={list.id} value={list.id} sx={{ p: 1.5 }} data-testid={`list-filter-option-${list.id}`}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {list.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {LIST_TYPE_INFO[list.type].label}
                </Typography>
              </Box>
            </MenuItem>
          ))}
          <Divider />
          <MenuItem
            value="create-new-list"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              router.push('/lists?new=1');
            }}
            onMouseDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            sx={{ p: 1.5 }}
            disableRipple
            data-testid="list-filter-create"
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AddIcon fontSize="small" />
              <Typography variant="body2">Create new list</Typography>
            </Box>
          </MenuItem>
        </Select>
      </FormControl>
    </Box>
  );
};

export default ListSelector;
