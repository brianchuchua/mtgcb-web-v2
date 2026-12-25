'use client';

import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Share as ShareIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useGetListsPageQuery } from '@/api/lists/listsApi';
import type { List, ListIndexSortBy, ListPriceType, ListSortDirection, ListType, ListWithSummary } from '@/api/lists/types';
import { CollectionProgressBar } from '@/components/collections/CollectionProgressBar';
import Pagination, { PaginationProps } from '@/components/pagination/Pagination';
import { Notice } from '@/components/ui/Notice';
import { usePriceType } from '@/contexts/DisplaySettingsContext';
import { CreateListDialog } from '@/features/lists/components/CreateListDialog';
import { DeleteListDialog } from '@/features/lists/components/DeleteListDialog';
import { ListSettingsDialog } from '@/features/lists/components/ListSettingsDialog';
import { ListTags } from '@/features/lists/components/ListTags';
import { ShareListDialog } from '@/features/lists/components/ShareListDialog';
import { LIST_TYPE_INFO, cardCount, formatListDate } from '@/features/lists/listText';
import { useMoney } from '@/hooks/useMoney';
import { LISTS_PAGE_SIZES, useListsIndex } from '@/features/lists/useListsIndex';
import { LIST_NAME_MAX_LENGTH } from '@/utils/validationLimits';

// The find box and the type filter show from the first list (Brian, 2026-12-20). Paging shows
// once the lists no longer fit the smallest page, and the sort boxes from two lists.
const PAGING_FROM = LISTS_PAGE_SIZES[0];
const KINDS: { value: ListType | 'all'; label: string }[] = [
  { value: 'all', label: 'All list types' },
  { value: 'wishlist', label: 'Wishlists' },
  { value: 'trade', label: 'Trade Lists' },
  { value: 'plain', label: 'Plain Lists' },
];

type CardAction = { kind: 'share' | 'settings' | 'delete'; list: List };

// The lists page. The API finds, filters, orders and cuts the page (GET /lists/page), and reads
// the cards of only the lists on it. Nothing is sorted or filtered here.
export function ListsClient() {
  const router = useRouter();
  const [displayPriceType] = usePriceType();
  const priceType = displayPriceType.toLowerCase() as ListPriceType;
  const index = useListsIndex();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<ListType | 'all'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [action, setAction] = useState<CardAction | null>(null);
  const { page, setPage } = index;

  // "/lists?new=1" opens Create List: the "Create new list" option in the search options' list
  // filter comes here. The mark is taken out of the address so a reload does not ask again.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') !== '1') return;
    setCreateOpen(true);
    router.replace('/lists');
  }, [router]);

  // The search runs a moment after the typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed, setPage]);

  const { data, isLoading, isFetching, error } = useGetListsPageQuery(
    {
      priceType,
      limit: index.pageSize,
      offset: (page - 1) * index.pageSize,
      sortBy: index.sortBy,
      sortDirection: index.sortDirection,
      search: search || undefined,
      type: kind === 'all' ? undefined : kind,
    },
    { skip: !index.ready },
  );

  const lists = data?.data?.lists ?? [];
  const totalCount = data?.data?.totalCount ?? 0;
  const totalLists = data?.data?.totalLists ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / index.pageSize));
  const loading = isLoading || !index.ready;
  const narrowed = Boolean(search) || kind !== 'all';

  // Deleting the last list of the last page leaves that page empty: step back to one that is not.
  useEffect(() => {
    if (!isFetching && data?.data && page > totalPages) setPage(totalPages);
  }, [isFetching, data?.data, page, totalPages, setPage]);

  // The open dialog reads the list as the page has it now, so a saved change shows in it.
  const actionList = action ? (lists.find((list) => list.id === action.list.id) ?? action.list) : null;

  const paginationProps: PaginationProps = {
    contentType: 'cards',
    currentPage: page,
    pageSize: index.pageSize,
    pageSizeOptions: LISTS_PAGE_SIZES,
    totalPages,
    totalItems: totalCount,
    onPageChange: setPage,
    onPageSizeChange: index.setPageSize,
    viewMode: 'grid',
    onViewModeChange: () => {},
    isLoading: loading,
    hideContentTypeToggle: true,
    hideViewModeToggle: true,
    customItemName: 'lists',
    hideSearchButton: true,
    hideSettingsPanel: true,
  };

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1" color="primary">
          Lists
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setCreateOpen(true)}
          data-testid="create-list-button"
        >
          Create List
        </Button>
      </Box>

      {loading && (
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
          <CircularProgress />
        </Box>
      )}

      {Boolean(error) && !loading && (
        <Notice kind="error" data-testid="lists-error">
          Could not load your lists. Try again later.
        </Notice>
      )}

      {!loading && !error && totalLists === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="lists-empty">
          <Typography variant="h6" color="text.secondary" gutterBottom>
            No lists yet
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            A list is any set of cards you want to keep together: a wishlist (optionally sharable as a gift list), cards
            to trade, or just your favorites.
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
            Create Your First List
          </Button>
        </Paper>
      )}

      {!loading && !error && totalLists > 0 && (
        <Box
          sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 1, mb: 2 }}
          data-testid="lists-toolbar"
        >
          <TextField
            size="small"
            placeholder="Find a list"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            sx={{ mr: { sm: 'auto' }, width: { xs: '100%', sm: 240 } }}
            slotProps={{
              htmlInput: { maxLength: LIST_NAME_MAX_LENGTH, 'aria-label': 'Find a list', 'data-testid': 'lists-find' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="disabled" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <FormControl size="small" sx={{ minWidth: 150, flex: { xs: 1, sm: 'none' } }}>
            <InputLabel id="lists-kind-label">List Type</InputLabel>
            <Select
              labelId="lists-kind-label"
              label="List Type"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as ListType | 'all');
                setPage(1);
              }}
              data-testid="lists-kind"
            >
              {KINDS.map((option) => (
                <MenuItem key={option.value} value={option.value} data-testid={`lists-kind-${option.value}`}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {totalLists > 1 && (
            <Stack direction="row" spacing={1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
              <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 150 }, flex: { xs: 1, sm: 'none' } }}>
                <InputLabel id="lists-sort-label">Sort</InputLabel>
                <Select
                  labelId="lists-sort-label"
                  label="Sort"
                  value={index.sortBy}
                  onChange={(event) => index.setSortBy(event.target.value as ListIndexSortBy)}
                  data-testid="lists-sort"
                >
                  <MenuItem value="name" data-testid="lists-sort-name">
                    Name
                  </MenuItem>
                  <MenuItem value="edited" data-testid="lists-sort-edited">
                    Last edited
                  </MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 90 }}>
                <InputLabel id="lists-sort-order-label">Order</InputLabel>
                <Select
                  labelId="lists-sort-order-label"
                  label="Order"
                  value={index.sortDirection}
                  onChange={(event) => index.setSortDirection(event.target.value as ListSortDirection)}
                  data-testid="lists-sort-order"
                >
                  <MenuItem value="asc" data-testid="lists-sort-order-asc">
                    ASC
                  </MenuItem>
                  <MenuItem value="desc" data-testid="lists-sort-order-desc">
                    DESC
                  </MenuItem>
                </Select>
              </FormControl>
            </Stack>
          )}
        </Box>
      )}

      {!loading && !error && totalLists > PAGING_FROM && totalCount > 0 && (
        <Box data-testid="lists-pagination">
          <Pagination {...paginationProps} />
        </Box>
      )}

      {!loading && !error && totalLists > 0 && totalCount === 0 && narrowed && (
        <Paper sx={{ p: 4, textAlign: 'center' }} data-testid="lists-none-found">
          <Typography variant="h6" color="text.secondary" gutterBottom>
            No lists found
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            {search ? `No list matches "${search}".` : 'You have no lists of this type.'}
          </Typography>
          <Button
            variant="outlined"
            onClick={() => {
              setTyped('');
              setSearch('');
              setKind('all');
              setPage(1);
            }}
            data-testid="lists-find-clear"
          >
            Clear
          </Button>
        </Paper>
      )}

      {lists.length > 0 && !loading && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1fr 1fr 1fr' },
            gap: 2,
            mt: { xs: 2, sm: 0 },
            opacity: isFetching ? 0.6 : 1,
          }}
          data-testid="lists-grid"
        >
          {lists.map((list) => (
            <ListCard key={list.id} list={list} onAction={(kindOf) => setAction({ kind: kindOf, list })} />
          ))}
        </Box>
      )}

      {!loading && !error && totalLists > PAGING_FROM && totalCount > 0 && (
        <Box sx={{ display: { xs: 'block', sm: 'none' }, mt: 4 }}>
          <Pagination {...paginationProps} position="bottom" />
        </Box>
      )}

      <CreateListDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(list) => router.push(`/lists/${list.id}`)}
      />
      {actionList && action?.kind === 'share' && <ShareListDialog open onClose={() => setAction(null)} list={actionList} />}
      {actionList && action?.kind === 'settings' && (
        <ListSettingsDialog open onClose={() => setAction(null)} list={actionList} />
      )}
      <DeleteListDialog list={action?.kind === 'delete' ? actionList : null} onClose={() => setAction(null)} />
    </Box>
  );
}

interface ListCardProps {
  list: ListWithSummary;
  onAction: (kind: CardAction['kind']) => void;
}

const ListCard = ({ list, onAction }: ListCardProps) => {
  const money = useMoney();
  const { summary } = list;
  const info = LIST_TYPE_INFO[list.type];
  const tracked = list.tracking !== 'off';
  const isPlain = list.type === 'plain';
  const valueColor =
    list.type === 'wishlist' ? 'warning.main' : list.type === 'trade' ? 'success.main' : 'text.primary';

  return (
    <Card sx={{ display: 'flex', flexDirection: 'column' }} data-testid="list-card">
      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', '&:last-child': { pb: 2 } }}>
        <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={1}>
          <Link href={`/lists/${list.id}`} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
            <Typography
              variant="h6"
              sx={{ '&:hover': { textDecoration: 'underline' }, overflowWrap: 'anywhere' }}
              data-testid="list-card-name"
            >
              {list.name}
            </Typography>
          </Link>
          {/* The same three as on a goal's box: each opens the dialog the list page uses. */}
          <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
            <Tooltip title="Share">
              <IconButton size="small" onClick={() => onAction('share')} aria-label={`Share ${list.name}`} data-testid="list-card-share">
                <ShareIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Settings">
              <IconButton
                size="small"
                onClick={() => onAction('settings')}
                aria-label={`Settings for ${list.name}`}
                data-testid="list-card-settings"
              >
                <SettingsIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Delete">
              <IconButton
                size="small"
                color="error"
                onClick={() => onAction('delete')}
                aria-label={`Delete ${list.name}`}
                data-testid="list-card-delete"
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        </Box>
        <Box sx={{ my: 1 }}>
          <ListTags list={list} />
        </Box>
        {list.note && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2, overflowWrap: 'anywhere' }}>
            {list.note}
          </Typography>
        )}

        <Box sx={{ mt: 'auto' }}>
          {list.tracking === 'collection' ? (
            <Box sx={{ mb: 1 }}>
              <Box display="flex" justifyContent="space-between">
                <Typography variant="caption" color="text.secondary">
                  In your collection
                </Typography>
                <Typography variant="caption" fontWeight="medium">
                  {summary.haveQuantity} / {cardCount(summary.totalQuantity)}
                </Typography>
              </Box>
              <CollectionProgressBar percentage={summary.percentage} height={20} showLabel labelFormat="long" />
            </Box>
          ) : (
            <Typography variant="body2" sx={{ mb: 1 }} data-testid="list-card-count">
              <strong>{tracked ? summary.remainingQuantity : summary.totalQuantity}</strong>{' '}
              {tracked ? info.left : summary.totalQuantity === 1 ? 'card' : 'cards'}
              {tracked && summary.haveQuantity > 0 && (
                <Typography component="span" variant="body2" color="success.main">
                  {' '}
                  · {summary.haveQuantity} {info.doneWord}
                </Typography>
              )}
            </Typography>
          )}
          <Stack direction="row" spacing={2}>
            <Box>
              <Typography variant="caption" color="text.secondary" component="div">
                {info.cost}
              </Typography>
              <Typography variant="body2" color={valueColor} fontWeight="medium">
                {money((isPlain ? summary.totalValue : summary.remainingValue) ?? 0)}
              </Typography>
            </Box>
            <Box sx={{ flex: 1, textAlign: 'right' }}>
              <Typography variant="caption" color="text.secondary" component="div">
                {summary.entryCount === 0 ? 'Empty' : cardCount(summary.totalQuantity)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Edited {formatListDate(list.updatedAt)}
              </Typography>
            </Box>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
};
