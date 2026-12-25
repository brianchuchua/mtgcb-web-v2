import { PRINT_STAR, printPriceFootnote } from '@/components/print/priceNote';
import { PrintQrCode } from '@/components/print/PrintQrCode';
import { PrintCheckBox, PrintSheet } from '@/components/print/PrintSheet';
import type { ListEntry, ListPriceType, ListSettings, ListViewer } from '@/api/lists/types';
import {
  PRICE_TYPE_LABEL,
  PRINT_PRICE_NOTE,
  PRINT_QR_CAPTION,
  PrintOptions,
  printCopies,
  printFacts,
  printQuantityHeader,
  printRows,
  printSubtitle,
  printValue,
} from '@/features/lists/listPrint';
import { cardCount } from '@/features/lists/listText';
import { useMoney } from '@/hooks/useMoney';

// A list on paper: a box to tick, how many, the card and its printing, and the price.
export const ListPrintout = ({ list, entries, options, printedOn, shareUrl }: ListPrintoutProps) => {
  const money = useMoney();
  const rows = printRows(list, entries, options.scope, list.priceType);
  const total = printValue(rows);
  const starred = rows.some((row) => row.otherPriceType && row.value !== null);
  const typeLabel = list.priceType ? PRICE_TYPE_LABEL[list.priceType] : null;

  return (
    <PrintSheet
      title={list.name}
      subtitle={printSubtitle(list, list.ownerUsername)}
      facts={printFacts(list, rows, options, printedOn, list.priceType, money)}
      note={options.notes ? list.note : null}
      corner={options.qr && shareUrl ? <PrintQrCode url={shareUrl} caption={PRINT_QR_CAPTION} /> : null}
      footnote={options.prices && total > 0 ? printPriceFootnote(PRINT_PRICE_NOTE, typeLabel, starred) : null}
    >
      {rows.length === 0 ? (
        <p className="print-empty">No cards to print.</p>
      ) : (
        <table className="print-table" data-testid="print-table">
          <thead>
            <tr>
              <th className="print-check" />
              <th data-testid="print-quantity-header">{printQuantityHeader(list, list.viewer === 'visitor')}</th>
              <th className="print-wide">Card</th>
              <th>Printing</th>
              <th>Rarity</th>
              {options.prices && <th className="print-num">Price</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.cardId} data-testid="print-row" data-done={row.done ? 'true' : undefined}>
                <td className="print-check">
                  <PrintCheckBox checked={row.done} />
                </td>
                <td className="print-nowrap">
                  {row.amount}
                  {row.status && (
                    <span className="print-sub" data-testid="print-status">
                      {row.status}
                    </span>
                  )}
                </td>
                <td>
                  <span className="print-strong">{row.name}</span>
                  {options.notes && row.note && <span className="print-sub">{row.note}</span>}
                </td>
                <td className="print-muted">{row.printing}</td>
                <td className="print-muted print-nowrap">{row.rarity ?? '\u2014'}</td>
                {options.prices && (
                  <td className="print-num" data-testid="print-price">
                    {row.value === null ? '\u2014' : `${money(row.value)}${row.otherPriceType && typeLabel ? PRINT_STAR : ''}`}
                  </td>
                )}
              </tr>
            ))}
            {options.prices && total > 0 && (
              <tr className="print-total" data-testid="print-total">
                <td />
                <td colSpan={4}>{cardCount(printCopies(rows))}</td>
                <td className="print-num">{money(total)}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </PrintSheet>
  );
};

interface ListPrintoutProps {
  list: Pick<ListSettings, 'name' | 'note' | 'type' | 'tracking'> & {
    ownerUsername?: string | null;
    priceType?: ListPriceType | null;
    viewer?: ListViewer;
  };
  entries: ListEntry[];
  options: PrintOptions;
  printedOn: Date;
  // The list's share link, for the QR code. Absent on a private list.
  shareUrl?: string | null;
}
