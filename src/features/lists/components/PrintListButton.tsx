'use client';

import PrintIcon from '@mui/icons-material/Print';
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormLabel,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import type { ListEntry, ListPriceType, ListSettings, ListViewer } from '@/api/lists/types';
import { printDocument } from '@/components/print/usePrint';
import { ListPrintout } from '@/features/lists/components/ListPrintout';
import {
  PrintOptions,
  PrintScope,
  entriesHaveNotes,
  entriesHavePrices,
  hasPrintScopeChoice,
  printCopies,
  printRows,
  printScopeLabel,
} from '@/features/lists/listPrint';
import { cardCount } from '@/features/lists/listText';

// "Print" on a list page: a few choices, then the browser's print window. The owner's page
// and the visitor's both use it; a visitor is only ever handed what the API sent them.
export const PrintListButton = ({ list, entries, compact = false, shareUrl }: PrintListButtonProps) => {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<PrintScope>('left');
  const [prices, setPrices] = useState(true);
  const [notes, setNotes] = useState(true);
  // Off until asked for, as on every other printout (Brian, 2026-12-20).
  const [qr, setQr] = useState(false);

  const scopeChoice = hasPrintScopeChoice(list, entries);
  const canPrice = entriesHavePrices(entries);
  const canNote = entriesHaveNotes(entries) || Boolean(list.note);
  const options: PrintOptions = {
    scope: scopeChoice ? scope : 'all',
    prices: canPrice && prices,
    notes: canNote && notes,
    qr: Boolean(shareUrl) && qr,
  };
  const count = (which: PrintScope) => cardCount(printCopies(printRows(list, entries, which)));
  const nothing = printRows(list, entries, options.scope).length === 0;

  const handlePrint = () => {
    setOpen(false);
    printDocument({
      title: list.name,
      content: <ListPrintout list={list} entries={entries} options={options} printedOn={new Date()} shareUrl={shareUrl} />,
    });
  };

  return (
    <>
      <Button
        variant="outlined"
        startIcon={compact ? undefined : <PrintIcon />}
        disabled={entries.length === 0}
        onClick={() => setOpen(true)}
        aria-label="Print"
        sx={compact ? COMPACT_BUTTON : undefined}
        data-testid="list-print-button"
      >
        {compact ? <PrintIcon fontSize="small" /> : 'Print'}
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth data-testid="print-list-dialog">
        <DialogTitle>Print This List</DialogTitle>
        <DialogContent>
          {scopeChoice && (
            <FormControl sx={{ mb: 2 }}>
              <FormLabel id="print-scope-label">Which cards</FormLabel>
              <RadioGroup
                aria-labelledby="print-scope-label"
                value={scope}
                onChange={(event) => setScope(event.target.value as PrintScope)}
              >
                <FormControlLabel
                  value="left"
                  control={<Radio />}
                  label={`${printScopeLabel(list, 'left')} (${count('left')})`}
                  data-testid="print-scope-left"
                />
                <FormControlLabel
                  value="all"
                  control={<Radio />}
                  label={`${printScopeLabel(list, 'all')} (${count('all')})`}
                  data-testid="print-scope-all"
                />
              </RadioGroup>
            </FormControl>
          )}
          {(canPrice || canNote || shareUrl) && (
            <FormControl sx={{ display: 'block', mb: 2 }}>
              <FormLabel>Include</FormLabel>
              <FormGroup>
                {canPrice && (
                  <FormControlLabel
                    control={<Checkbox checked={prices} onChange={(event) => setPrices(event.target.checked)} />}
                    label="Prices"
                    data-testid="print-prices"
                  />
                )}
                {canNote && (
                  <FormControlLabel
                    control={<Checkbox checked={notes} onChange={(event) => setNotes(event.target.checked)} />}
                    label="Notes"
                    data-testid="print-notes"
                  />
                )}
                {shareUrl && (
                  <FormControlLabel
                    control={<Checkbox checked={qr} onChange={(event) => setQr(event.target.checked)} />}
                    label="A QR code that opens this list"
                    data-testid="print-qr-option"
                  />
                )}
              </FormGroup>
            </FormControl>
          )}
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 1 }} data-testid="print-order-note">
            Cards print in the order on the page. Change it with Sort.
          </Typography>
          <Typography variant="body2" color="text.secondary" component="div">
            To keep it as a file, choose "Save as PDF" in the print window.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={nothing} onClick={handlePrint} data-testid="print-list-confirm">
            Print
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

// A phone's page top: the icon alone, a full-size target.
export const COMPACT_BUTTON = { minWidth: 40, px: 1 } as const;

interface PrintListButtonProps {
  // Icon only, for a phone's page top.
  compact?: boolean;
  list: Pick<ListSettings, 'name' | 'note' | 'type' | 'tracking'> & {
    ownerUsername?: string | null;
    priceType?: ListPriceType | null;
    viewer?: ListViewer;
  };
  entries: ListEntry[];
  // The list's share link. With one, the sheet can carry a QR code that opens the list.
  shareUrl?: string | null;
}
