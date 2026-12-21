'use client';

import {
  ContentCopy as CopyIcon,
  Link as LinkIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import type { InputHTMLAttributes } from 'react';
import { ReactNode, useEffect, useState } from 'react';
import { useResetListShareTokenMutation, useUpdateListMutation } from '@/api/lists/listsApi';
import type { List, ListVisibility } from '@/api/lists/types';
import { Notice } from '@/components/ui/Notice';
import { apiErrorMessage } from '@/features/lists/apiErrorMessage';
import { copyText, copyWhenReady } from '@/features/lists/copyLink';

interface ShareListDialogProps {
  open: boolean;
  onClose: () => void;
  list: List;
}

export const listShareUrl = (list: Pick<List, 'id' | 'visibility' | 'shareToken'>, origin: string): string | null => {
  // Under /lists, not /shared: every path under /shared is treated as a shared collection (its
  // search sidebar, its share token, its collection context).
  if (list.visibility === 'link' && list.shareToken) return `${origin}/lists/shared/${list.shareToken}`;
  return null;
};

const LINK_FOR_QUESTION = 'Who is the link for?';

export const ShareListDialog = ({ open, onClose, list }: ShareListDialogProps) => {
  const { enqueueSnackbar } = useSnackbar();
  const [updateList, { isLoading: isSaving }] = useUpdateListMutation();
  const [resetShareToken, { isLoading: isResetting }] = useResetListShareTokenMutation();
  const [visibility, setVisibility] = useState<ListVisibility>(list.visibility);
  const [isGift, setIsGift] = useState(list.isGift);
  const [giftSurprise, setGiftSurprise] = useState(list.giftSurprise);
  const [sharePrices, setSharePrices] = useState(list.sharePrices);
  const [shareProgress, setShareProgress] = useState(list.shareProgress);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // Opening Share on a private list starts on Shared link, since that is why it was opened.
    setVisibility(list.visibility === 'private' ? 'link' : list.visibility);
    setIsGift(list.isGift);
    setGiftSurprise(list.giftSurprise);
    setSharePrices(list.sharePrices);
    setShareProgress(list.shareProgress);
    setError(null);
    // Only when the dialog opens: a save inside it must not reset what is on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const readsCollection = list.tracking === 'collection';
  const tracked = list.tracking !== 'off';
  const isWishlist = list.type === 'wishlist';
  const shared = visibility !== 'private';
  // A gift list is shared by link. The question only shows there, and Private turns it off.
  const giftOn = isWishlist && isGift && shared;
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const savedUrl = list.visibility === visibility ? listShareUrl(list, origin) : null;

  const progressLabel = readsCollection
    ? 'Cards I already have'
    : list.type === 'trade'
      ? 'Cards already traded'
      : list.type === 'plain'
        ? 'Cards I have checked off'
        : 'Cards I already acquired';

  // Saving a shared list also copies its link and closes, so sharing is Share, then Save. When
  // the browser refuses the copy, the dialog stays open with the link in it.
  const handleSave = async () => {
    setError(null);
    const saving = updateList({
      listId: list.id,
      body: { visibility, isGift: giftOn, giftSurprise, sharePrices, shareProgress },
    }).unwrap();
    const copying =
      visibility === 'private'
        ? Promise.resolve(false)
        : copyWhenReady(
            saving.then(
              (result) => (result.data ? listShareUrl(result.data, origin) : null),
              () => null,
            ),
          );

    try {
      await saving;
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not save the sharing settings.'));
      return;
    }

    if (visibility === 'private') {
      onClose();
    } else if (await copying) {
      enqueueSnackbar('Sharing saved. Link copied.', { variant: 'success' });
      onClose();
    } else {
      enqueueSnackbar('Sharing saved', { variant: 'success' });
    }
  };

  const handleCopy = async () => {
    if (!savedUrl) return;
    if (await copyText(savedUrl)) {
      enqueueSnackbar('Link copied', { variant: 'success' });
    } else {
      enqueueSnackbar('Could not copy the link', { variant: 'error' });
    }
  };

  const handleReset = async () => {
    setError(null);
    try {
      await resetShareToken(list.id).unwrap();
      enqueueSnackbar('New link made. The old one no longer works.', { variant: 'success' });
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not make a new link.'));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ elevation: 1 }} data-testid="share-list-dialog">
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>Share {list.name}</DialogTitle>
      <DialogContent>
        {error && (
          <Notice kind="error" sx={{ mb: 2 }}>
            {error}
          </Notice>
        )}
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          Who can see this list
        </Typography>
        <RadioGroup value={visibility} onChange={(event) => setVisibility(event.target.value as ListVisibility)}>
          <ShareOption value="private" icon={<LockIcon fontSize="small" />} title="Private" text="Only you." />
          <ShareOption
            value="link"
            icon={<LinkIcon fontSize="small" />}
            title="Shared link"
            text="Anyone you send the link to. Not listed anywhere."
          />
        </RadioGroup>

        {shared && (
          <>
            {savedUrl ? (
              <>
                <TextField
                  fullWidth
                  size="small"
                  value={savedUrl}
                  sx={{ mt: 2 }}
                  slotProps={{
                    htmlInput: { readOnly: true, 'data-testid': 'share-list-url' },
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton edge="end" size="small" aria-label="Copy link" onClick={handleCopy} data-testid="share-list-copy">
                            <CopyIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                {visibility === 'link' && (
                  <Button size="small" disabled={isResetting} onClick={handleReset} sx={{ mt: 0.5 }} data-testid="share-list-reset">
                    Make a new link
                  </Button>
                )}
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }} data-testid="share-list-save-first">
                Save to get the link.
              </Typography>
            )}

            {isWishlist && visibility === 'link' && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" color="text.secondary" data-testid="share-list-for-question">
                  {LINK_FOR_QUESTION}
                </Typography>
                <Box
                  role="radiogroup"
                  aria-label={LINK_FOR_QUESTION}
                  sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mt: 1 }}
                >
                  <LinkForCard
                    title="Trading or Selling"
                    text="People who may trade or sell you these cards."
                    selected={!isGift}
                    color="primary.main"
                    onSelect={() => setIsGift(false)}
                    testId="share-list-for-open"
                  />
                  <LinkForCard
                    title="Gift List"
                    text="People buying for you. They can mark a card as bought."
                    selected={isGift}
                    color="success.main"
                    onSelect={() => {
                      if (isGift) return;
                      setIsGift(true);
                      // People buying from the list have to see what is already there.
                      setShareProgress(true);
                    }}
                    testId="share-list-for-gift"
                  />
                </Box>
                {isGift && (
                  <FormControlLabel
                    sx={{ mt: 1 }}
                    control={
                      <Switch
                        size="small"
                        checked={giftSurprise}
                        onChange={(event) => setGiftSurprise(event.target.checked)}
                        inputProps={{ 'data-testid': 'share-list-surprise' } as InputHTMLAttributes<HTMLInputElement>}
                      />
                    }
                    label="Keep it a surprise. Do not show me what has been bought."
                  />
                )}
              </>
            )}

            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" color="text.secondary">
              What they see
            </Typography>
            <Stack>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={sharePrices}
                    onChange={(event) => setSharePrices(event.target.checked)}
                    inputProps={{ 'data-testid': 'share-list-prices' } as InputHTMLAttributes<HTMLInputElement>}
                  />
                }
                label="Prices and totals"
              />
              {tracked && (
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={shareProgress}
                      onChange={(event) => setShareProgress(event.target.checked)}
                      inputProps={{ 'data-testid': 'share-list-progress' } as InputHTMLAttributes<HTMLInputElement>}
                    />
                  }
                  label={progressLabel}
                />
              )}
            </Stack>

          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{savedUrl ? 'Close' : 'Cancel'}</Button>
        <Button variant="contained" disabled={isSaving} onClick={handleSave} data-testid="share-list-save">
          {shared ? 'Save and copy link' : 'Save'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface ShareOptionProps {
  value: ListVisibility;
  icon: ReactNode;
  title: string;
  text: string;
}

const ShareOption = ({ value, icon, title, text }: ShareOptionProps) => (
  <FormControlLabel
    value={value}
    control={<Radio inputProps={{ 'data-testid': `share-list-visibility-${value}` } as InputHTMLAttributes<HTMLInputElement>} />}
    sx={{ alignItems: 'flex-start', mb: 0.5, '& .MuiRadio-root': { pt: 0.5 } }}
    label={
      <Box>
        <Stack direction="row" spacing={0.75} alignItems="center">
          {icon}
          <Typography variant="body1" fontWeight={500}>
            {title}
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {text}
        </Typography>
      </Box>
    }
  />
);

interface LinkForCardProps {
  title: string;
  text: string;
  selected: boolean;
  color: string;
  onSelect: () => void;
  testId: string;
}

// One answer to "Who is the link for?", drawn like the tracking question's cards.
const LinkForCard = ({ title, text, selected, color, onSelect, testId }: LinkForCardProps) => (
  <Paper
    variant="outlined"
    role="radio"
    aria-checked={selected}
    tabIndex={0}
    onClick={onSelect}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect();
      }
    }}
    data-testid={testId}
    sx={{ p: 1.5, cursor: 'pointer', borderColor: selected ? color : 'divider', borderWidth: 2 }}
  >
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
      <Typography variant="body2" fontWeight={600}>
        {title}
      </Typography>
      <Radio checked={selected} size="small" sx={{ p: 0 }} tabIndex={-1} color={color === 'success.main' ? 'success' : 'primary'} />
    </Stack>
    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
      {text}
    </Typography>
  </Paper>
);
