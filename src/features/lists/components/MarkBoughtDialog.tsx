'use client';

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { QuantitySelector } from '@/components/shared/QuantitySelector';

export interface MarkBoughtAsk {
  cardId: number;
  name: string;
  // Copies nobody has marked yet, by finish.
  regularLeft: number;
  foilLeft: number;
}

interface MarkBoughtDialogProps {
  ask: MarkBoughtAsk | null;
  onClose: () => void;
  onMark: (regular: number, foil: number) => void;
}

// Asked when more than one copy of a card is left to buy: how many, and in which finish. One
// click used to mark one copy, regular first, and nothing said so: someone who bought all four
// had to click four times, and someone who bought the foil could not say it.
export const MarkBoughtDialog = ({ ask, onClose, onMark }: MarkBoughtDialogProps) => {
  const [regular, setRegular] = useState(0);
  const [foil, setFoil] = useState(0);
  // The card is kept while the dialog closes, so its text does not empty on the way out.
  const [shown, setShown] = useState<MarkBoughtAsk | null>(null);

  const cardId = ask?.cardId ?? null;
  const regularLeft = ask?.regularLeft ?? 0;
  const foilLeft = ask?.foilLeft ?? 0;

  // A new card starts on one copy. The same card with new amounts (the list was read again
  // while the dialog was open) keeps what was chosen, cut to what is still left.
  useEffect(() => {
    if (cardId === null) return;
    setRegular(regularLeft > 0 ? 1 : 0);
    setFoil(regularLeft > 0 ? 0 : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  useEffect(() => {
    if (cardId === null) return;
    setShown({ cardId, name: ask?.name ?? '', regularLeft, foilLeft });
    setRegular((current) => Math.min(current, regularLeft));
    setFoil((current) => Math.min(current, foilLeft));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, regularLeft, foilLeft]);

  const bothFinishes = Boolean(shown && shown.regularLeft > 0 && shown.foilLeft > 0);

  return (
    <Dialog
      open={Boolean(ask)}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{ elevation: 0 }}
      data-testid="mark-bought-dialog"
    >
      <DialogTitle>Mark as bought</DialogTitle>
      {shown && (
        <DialogContent>
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 2 }}>
            How many copies of {shown.name} did you buy?
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {shown.regularLeft > 0 && (
              <Finish
                label={bothFinishes ? 'Regular' : 'Copies'}
                left={shown.regularLeft}
                value={regular}
                onChange={setRegular}
                testId="mark-bought-regular"
              />
            )}
            {shown.foilLeft > 0 && (
              <Finish
                label={bothFinishes ? 'Foil' : 'Foil copies'}
                left={shown.foilLeft}
                value={foil}
                onChange={setFoil}
                testId="mark-bought-foil"
              />
            )}
          </Stack>
        </DialogContent>
      )}
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={regular + foil === 0}
          onClick={() => onMark(regular, foil)}
          data-testid="mark-bought-save"
        >
          Mark as bought
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface FinishProps {
  label: string;
  left: number;
  value: number;
  onChange: (value: number) => void;
  testId: string;
}

const Finish = ({ label, left, value, onChange, testId }: FinishProps) => (
  <Box data-testid={testId}>
    <QuantitySelector
      label={label}
      value={value}
      onChange={(next) => onChange(Math.max(0, Math.min(left, next)))}
      min={0}
      max={left}
      size="medium"
    />
    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
      {left} still wanted
    </Typography>
  </Box>
);
