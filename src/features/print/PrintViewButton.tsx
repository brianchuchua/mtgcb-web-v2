'use client';

import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PrintIcon from '@mui/icons-material/Print';
import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormLabel,
  IconButton,
  Radio,
  RadioGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useSearchDescription } from '@/components/browse/SearchDescription';
import { printDocument } from '@/components/print/usePrint';
import { CardsPrintout, SetsPrintout } from '@/features/print/ViewPrintout';
import { usePrintItems } from '@/features/print/usePrintItems';
import {
  COLUMN_LABELS,
  COMPACT_COLUMNS,
  DEFAULT_COLUMNS,
  FINISH_HEADING,
  PRINT_ALL_START_MAX,
  PRINT_CARDS_MAX,
  PrintColorsAs,
  PrintColumns,
  PrintFinish,
  PrintLayout,
  PrintOwned,
  PrintSource,
  PrintWhich,
  cardRows,
  cardSubtitle,
  defaultOwned,
  filterCards,
  finishLabel,
  hasColorColumn,
  hasFinishChoice,
  hasOwnedChoice,
  ownedLabel,
  planCards,
  printContext,
  qrUrlFor,
  setRows,
} from '@/features/print/viewPrint';
import { useAuth } from '@/hooks/useAuth';
import { useLocalStorage } from '@/hooks/useLocalStorage';

// "Print" in the paging bar: prints what the page is showing. The dialog is drawn only while
// open, so a page that never prints reads nothing extra.
export const PrintViewButton = ({ source, title, disabled = false }: PrintViewButtonProps) => {
  const [open, setOpen] = useState(false);
  const noun = source.kind === 'cards' ? 'cards' : 'sets';

  return (
    <>
      <Tooltip title={printLabel(source.kind === 'cards')}>
        <span>
          <IconButton
            size="small"
            aria-label="Print"
            disabled={disabled || source.total === 0}
            onClick={() => setOpen(true)}
            data-testid="print-view-button"
          >
            <PrintIcon color={disabled || source.total === 0 ? 'disabled' : 'action'} />
          </IconButton>
        </span>
      </Tooltip>
      {open && <PrintViewDialog source={source} title={title} onClose={() => setOpen(false)} />}
    </>
  );
};

// "Print these cards" read as printing the cards themselves, proxies (Brian, 2026-12-18).
const printLabel = (isCards: boolean): string => (isCards ? 'Print a Checklist' : 'Print a List of Sets');

interface PrintViewButtonProps {
  source: PrintSource;
  // The sheet's title: the set, or what the page is. Each page names its own.
  title?: string;
  disabled?: boolean;
}

// Seven choices in one dialog: the rows are kept short so it fits a laptop screen.
const DENSE = {
  '& .MuiRadio-root, & .MuiCheckbox-root': { py: 0.5 },
  '& .MuiFormControlLabel-label': { fontSize: '0.9375rem' },
} as const;

interface SavedChoices {
  layout: PrintLayout;
  columns: PrintColumns;
  // The rest are not there in choices saved before 2026-12-26.
  colorsAs?: PrintColorsAs;
  owned?: PrintOwned;
  // With a goal the sides mean something else, so that pick is kept apart.
  goalOwned?: PrintOwned;
  finish?: PrintFinish;
  qr?: boolean;
}

const OWNED_SIDES: PrintOwned[] = ['missing', 'owned', 'both'];
const FINISHES: PrintFinish[] = ['any', 'regular', 'foil'];
const known = <T,>(choices: T[], value: T | undefined, fallback: T): T =>
  value !== undefined && choices.includes(value) ? value : fallback;

const SAVED_KEY = 'mtgcb-print-view';
const SAVED_DEFAULT: SavedChoices = { layout: 'detailed', columns: DEFAULT_COLUMNS };

const defaultTitle = (source: PrintSource): string => {
  if (source.apiArgs.userId && source.username) return `${source.username}\u2019s collection`;
  return source.kind === 'cards' ? 'Cards' : 'Sets';
};

const PrintViewDialog = ({ source, title, onClose }: { source: PrintSource; title?: string; onClose: () => void }) => {
  const pathname = usePathname() ?? '';
  const { user } = useAuth();
  const search = useSearchDescription(source.kind);
  const [saved, setSaved] = useLocalStorage<SavedChoices>(SAVED_KEY, SAVED_DEFAULT);
  const layout: PrintLayout = saved.layout === 'compact' ? 'compact' : 'detailed';
  const columns: PrintColumns = { ...DEFAULT_COLUMNS, ...saved.columns };
  const colorsAs: PrintColorsAs = saved.colorsAs === 'text' ? 'text' : 'symbols';
  const save = (change: Partial<SavedChoices>) => setSaved({ ...saved, layout, columns, colorsAs, ...change });

  const context = printContext(source);
  const isCards = source.kind === 'cards';
  const noun = isCards ? 'cards' : 'sets';
  const morePages = source.total > source.pageItems.length;
  const tooMany = isCards && source.total > PRINT_CARDS_MAX;
  // The one pick that is not remembered: it starts from how many cards there are.
  const [which, setWhich] = useState<PrintWhich>(tooMany || source.total > PRINT_ALL_START_MAX ? 'page' : 'all');
  // Once "All" has been picked the results are kept, so going back and forth reads them once.
  const [wantedAll, setWantedAll] = useState(which === 'all');
  const owned = known(OWNED_SIDES, context.goal ? saved.goalOwned : saved.owned, defaultOwned(source));
  // A pick made elsewhere must not count where it is not offered: with a goal, or on Browse.
  const finish = hasFinishChoice(source) ? known(FINISHES, saved.finish, 'any') : 'any';
  // Starts open when a remembered pick is in there, so it is never at work out of sight.
  const [moreToggled, setMoreToggled] = useState<boolean | null>(null);
  const moreOpen = moreToggled ?? finish !== 'any';
  const qr = saved.qr === true;

  const readAll = morePages && !tooMany;
  const all = usePrintItems(source, readAll && wantedAll);
  const useAll = which === 'all' && readAll;
  const waiting = useAll && !all.done && !all.failed;

  const ownedChoice = hasOwnedChoice(source);
  const cards = source.kind === 'cards' ? (useAll ? all.cards : source.pageItems) : [];
  const sets = source.kind === 'sets' ? (useAll ? all.sets : source.pageItems) : [];
  const shownCards = filterCards(cards, ownedChoice ? owned : 'both', context, finish);
  const plan = planCards(cardRows(shownCards, context, source.priceType, finish));
  const rowCount = isCards ? shownCards.length : sets.length;
  const countOf = (side: PrintOwned) => filterCards(cards, side, context, finish).length.toLocaleString('en-US');

  const ownCollection = Boolean(user?.userId) && user?.userId === source.apiArgs.userId;
  const qrUrl =
    typeof window === 'undefined'
      ? null
      : qrUrlFor(window.location.href, pathname, { ownCollection, collectionIsPublic: Boolean(user?.isPublic) });

  const setColumn = (key: keyof PrintColumns, value: boolean) =>
    save({ columns: { ...columns, [key]: value } });

  const columnKeys = (Object.keys(COLUMN_LABELS) as Array<keyof PrintColumns>).filter(
    (key) =>
      (layout === 'detailed' || COMPACT_COLUMNS.includes(key)) &&
      (key !== 'owned' || context.collection) &&
      (key !== 'need' || context.goal),
  );

  const handlePrint = () => {
    const sheetTitle = title || defaultTitle(source);
    const top = {
      title: sheetTitle,
      search: search ? `Searching ${search}` : null,
      qrUrl: qr ? qrUrl : null,
      printedOn: new Date(),
      priceType: source.priceType,
    };
    const collectionLine =
      context.collection && source.username && title ? `${source.username}\u2019s collection` : undefined;
    onClose();
    if (source.kind === 'cards') {
      printDocument({
        title: sheetTitle,
        content: (
          <CardsPrintout
            {...top}
            subtitle={cardSubtitle({
              username: title ? source.username : undefined,
              goalName: source.goalName,
              owned: ownedChoice ? owned : 'both',
              context,
              finish,
            })}
            plan={plan}
            layout={layout}
            columns={columns}
            showOwned={context.collection}
            showNeed={context.goal}
            finish={finish}
            colorsAs={colorsAs}
          />
        ),
      });
    } else {
      printDocument({
        title: sheetTitle,
        content: (
          <SetsPrintout
            {...top}
            subtitle={collectionLine}
            rows={setRows(sets, {
              collection: context.collection,
              withSubsets: Boolean(source.apiArgs.includeSubsetsInSets),
            })}
            collection={context.collection}
            showValue={ownCollection || source.hideCollectionValue === false}
          />
        ),
      });
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth data-testid="print-view-dialog">
      <DialogTitle>{printLabel(isCards)}</DialogTitle>
      <DialogContent sx={DENSE}>
        {morePages && (
          <FormControl sx={{ display: 'block', mb: 2 }}>
            <FormLabel id="print-which-label">Which {noun}</FormLabel>
            <RadioGroup
              aria-labelledby="print-which-label"
              value={which}
              onChange={(event) => {
                setWhich(event.target.value as PrintWhich);
                if (event.target.value === 'all') setWantedAll(true);
              }}
            >
              <FormControlLabel
                value="all"
                control={<Radio />}
                disabled={tooMany}
                label={`All ${source.total.toLocaleString('en-US')} ${noun}`}
                data-testid="print-which-all"
              />
              <FormControlLabel
                value="page"
                control={<Radio />}
                label={`Only the ${source.pageItems.length} on this page`}
                data-testid="print-which-page"
              />
            </RadioGroup>
            {tooMany && (
              <Typography variant="body2" color="text.secondary" component="div" data-testid="print-too-many">
                More than {PRINT_CARDS_MAX.toLocaleString('en-US')} cards is too much to print at once. Narrow the
                search, or use Export.
              </Typography>
            )}
          </FormControl>
        )}

        {ownedChoice && (
          <FormControl sx={{ display: 'block', mb: 2 }}>
            <FormLabel id="print-owned-label">{context.goal ? 'For the goal' : 'Owned or missing'}</FormLabel>
            <RadioGroup
              aria-labelledby="print-owned-label"
              value={owned}
              onChange={(event) => {
                const side = event.target.value as PrintOwned;
                save(context.goal ? { goalOwned: side } : { owned: side });
              }}
            >
              {OWNED_SIDES.map((side) => (
                <FormControlLabel
                  key={side}
                  value={side}
                  control={<Radio />}
                  label={waiting ? ownedLabel(side, context) : `${ownedLabel(side, context)} (${countOf(side)})`}
                  data-testid={`print-owned-${side}`}
                />
              ))}
            </RadioGroup>
            {hasFinishChoice(source) && (
              <>
                <Button
                  size="small"
                  color="inherit"
                  aria-expanded={moreOpen}
                  aria-controls="print-more-options"
                  onClick={() => setMoreToggled(!moreOpen)}
                  endIcon={moreOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                  sx={{ textTransform: 'none', ml: -0.5, mt: 0.5 }}
                  data-testid="print-more-options"
                >
                  More options
                </Button>
                <Collapse in={moreOpen} id="print-more-options" unmountOnExit>
                  <FormLabel id="print-finish-label" sx={{ display: 'block', mt: 1 }} data-testid="print-finish-label">
                    {FINISH_HEADING[owned]}
                  </FormLabel>
                  <RadioGroup
                    aria-labelledby="print-finish-label"
                    value={finish}
                    onChange={(event) => {
                      setMoreToggled(true);
                      save({ finish: event.target.value as PrintFinish });
                    }}
                  >
                    {FINISHES.map((choice) => (
                      <FormControlLabel
                        key={choice}
                        value={choice}
                        control={<Radio />}
                        label={finishLabel(choice, owned)}
                        data-testid={`print-finish-${choice}`}
                      />
                    ))}
                  </RadioGroup>
                </Collapse>
              </>
            )}
          </FormControl>
        )}

        {isCards && (
          <FormControl sx={{ display: 'block', mb: 2 }}>
            <FormLabel id="print-layout-label">Layout</FormLabel>
            <RadioGroup
              aria-labelledby="print-layout-label"
              value={layout}
              onChange={(event) => save({ layout: event.target.value as PrintLayout })}
            >
              <FormControlLabel
                value="detailed"
                control={<Radio />}
                label="Detailed: a row for each card"
                data-testid="print-layout-detailed"
              />
              <FormControlLabel
                value="compact"
                control={<Radio />}
                label="Compact: a checklist in three columns"
                data-testid="print-layout-compact"
              />
            </RadioGroup>
          </FormControl>
        )}

        {(isCards || qrUrl) && (
          <FormControl sx={{ display: 'block', mb: 2 }}>
            <FormLabel>Include</FormLabel>
            <FormGroup sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              {isCards &&
                columnKeys.map((key) => (
                  <FormControlLabel
                    key={key}
                    control={<Checkbox checked={columns[key]} onChange={(event) => setColumn(key, event.target.checked)} />}
                    label={COLUMN_LABELS[key]}
                    data-testid={`print-column-${key}`}
                  />
                ))}
              {qrUrl && (
                <FormControlLabel
                  control={<Checkbox checked={qr} onChange={(event) => save({ qr: event.target.checked })} />}
                  label="A QR code that opens this page"
                  data-testid="print-qr-option"
                />
              )}
            </FormGroup>
          </FormControl>
        )}

        {isCards && hasColorColumn(columns, layout) && (
          <FormControl sx={{ display: 'block', mb: 2 }}>
            <FormLabel id="print-colors-label">Show colors as</FormLabel>
            <RadioGroup
              aria-labelledby="print-colors-label"
              value={colorsAs}
              onChange={(event) => save({ colorsAs: event.target.value as PrintColorsAs })}
              sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}
            >
              <FormControlLabel value="symbols" control={<Radio />} label="Symbols" data-testid="print-colors-symbols" />
              <FormControlLabel value="text" control={<Radio />} label="Text" data-testid="print-colors-text" />
            </RadioGroup>
          </FormControl>
        )}

        {all.failed && useAll && (
          <Alert severity="error" sx={{ mb: 1 }} data-testid="print-failed">
            Could not get all the {noun}. Close this and try again.
          </Alert>
        )}
        {/* No count and no page estimate here: the choices above carry the counts, and the
            estimate was often far off (Brian, 2026-12-20). */}
        {(waiting || rowCount === 0) && (
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 1 }} data-testid="print-status-line">
            {waiting
              ? `Getting ${noun}: ${all.loaded.toLocaleString('en-US')} of ${source.total.toLocaleString('en-US')}`
              : `No ${noun} to print.`}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" component="div">
          They print in the order on the page. To keep it as a file, choose "Save as PDF" in the print window.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={waiting || rowCount === 0 || (useAll && all.failed)}
          onClick={handlePrint}
          data-testid="print-view-confirm"
          data-rows={waiting ? undefined : rowCount}
        >
          Print
        </Button>
      </DialogActions>
    </Dialog>
  );
};
