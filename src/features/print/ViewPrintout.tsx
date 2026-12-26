import { PRINT_STAR, printPriceFootnote } from '@/components/print/priceNote';
import { ReactNode } from 'react';
import { PrintQrCode } from '@/components/print/PrintQrCode';
import { PrintSymbols } from '@/components/print/PrintSymbols';
import { PrintCheckBox, PrintFact, PrintSheet } from '@/components/print/PrintSheet';
import {
  CardPrintPlan,
  CardPrintRow,
  PRICE_TYPE_LABEL,
  PRINT_PRICE_NOTE,
  PRINT_QR_CAPTION,
  PriceType,
  PrintColorsAs,
  PrintColumns,
  PrintFinish,
  PrintLayout,
  SetPrintRow,
  cardFacts,
  oneOfEach,
  priceHeading,
  printedText,
  setsValue,
} from '@/features/print/viewPrint';
import { useMoney } from '@/hooks/useMoney';

const DASH = '\u2014';

interface SheetTop {
  title: string;
  subtitle?: string | null;
  // The search in words, as the page shows it.
  search?: string | null;
  qrUrl?: string | null;
  printedOn: Date;
  priceType: PriceType;
}

const corner = (qrUrl?: string | null): ReactNode =>
  qrUrl ? <PrintQrCode url={qrUrl} caption={PRINT_QR_CAPTION} /> : null;

// Cards on paper. Detailed is a row per card with the columns picked; Compact is the classic
// set checklist, a box, a number and a name in three columns.
export const CardsPrintout = ({ plan, layout, columns, showOwned, showNeed, finish, colorsAs, ...top }: CardsPrintoutProps) => {
  const money = useMoney();
  const letters = colorsAs === 'text';
  const prices = layout === 'detailed' && columns.price;
  const priced = prices && plan.total > 0;

  return (
    <PrintSheet
      title={top.title}
      subtitle={top.subtitle}
      note={top.search}
      facts={cardFacts(plan, { prices, priceType: top.priceType, printedOn: top.printedOn, finish }, money)}
      corner={corner(top.qrUrl)}
      footnote={
        priced
          ? printPriceFootnote(
              PRINT_PRICE_NOTE,
              PRICE_TYPE_LABEL[top.priceType],
              plan.groups.some((group) => group.rows.some((row) => row.otherPriceType)),
            )
          : null
      }
    >
      {plan.count === 0 ? (
        <p className="print-empty">No cards to print.</p>
      ) : layout === 'compact' ? (
        <CompactCards plan={plan} color={columns.color} letters={letters} />
      ) : (
        <DetailedCards
          plan={plan}
          columns={columns}
          showOwned={showOwned}
          showNeed={showNeed}
          priced={priced}
          finish={finish}
          letters={letters}
        />
      )}
    </PrintSheet>
  );
};

interface CardsPrintoutProps extends SheetTop {
  plan: CardPrintPlan;
  layout: PrintLayout;
  columns: PrintColumns;
  // The search came with someone's quantities, and with a goal's.
  showOwned: boolean;
  showNeed: boolean;
  finish: PrintFinish;
  colorsAs: PrintColorsAs;
}

const DetailedCards = ({ plan, columns, showOwned, showNeed, priced, finish, letters }: DetailedProps) => {
  const money = useMoney();
  const owned = showOwned && columns.owned;
  const need = showNeed && columns.need;
  const span =
    2 +
    [
      columns.number,
      plan.setOnRows,
      columns.manaCost,
      columns.color,
      columns.colorIdentity,
      columns.rarity,
      columns.type,
      owned,
      need,
      columns.price,
    ].filter(Boolean).length;

  return (
    <table className="print-table print-tight" data-testid="print-table" data-layout="detailed">
      <thead>
        <tr>
          <th className="print-check" />
          {columns.number && <th>No.</th>}
          <th className="print-wide">Card</th>
          {plan.setOnRows && <th>Set</th>}
          {columns.manaCost && <th>Mana cost</th>}
          {columns.color && <th>Color</th>}
          {columns.colorIdentity && <th>Color identity</th>}
          {columns.rarity && <th>Rarity</th>}
          {columns.type && <th>Type</th>}
          {owned && <th>Owned</th>}
          {need && <th>Need</th>}
          {columns.price && <th className="print-num">{priceHeading(finish)}</th>}
        </tr>
      </thead>
      <tbody>
        {plan.groups.map((group, index) => (
          <GroupRows key={group.setName ?? index} heading={group.setName} span={span}>
            {group.rows.map((row) => (
              <tr key={row.id} data-testid="print-row" data-done={row.done ? 'true' : undefined}>
                <td className="print-check">
                  <PrintCheckBox checked={row.done} />
                </td>
                {columns.number && <td className="print-muted print-nowrap">{row.number}</td>}
                <td className="print-strong">{row.name}</td>
                {plan.setOnRows && <td className="print-muted">{row.setName}</td>}
                {columns.manaCost && (
                  <td data-testid="print-mana-cost">
                    <PrintSymbols text={row.manaCost} letters={letters} />
                  </td>
                )}
                {columns.color && (
                  <td data-testid="print-color">
                    <PrintSymbols text={row.color} letters={letters} />
                  </td>
                )}
                {columns.colorIdentity && (
                  <td data-testid="print-color-identity">
                    <PrintSymbols text={row.colorIdentity} letters={letters} />
                  </td>
                )}
                {columns.rarity && <td className="print-muted print-nowrap">{row.rarity}</td>}
                {columns.type && <td className="print-muted">{row.type}</td>}
                {owned && (
                  <td className="print-nowrap" data-testid="print-owned">
                    {row.owned || DASH}
                  </td>
                )}
                {need && (
                  <td className="print-nowrap" data-testid="print-need">
                    {row.need || DASH}
                  </td>
                )}
                {columns.price && (
                  <td className="print-num" data-testid="print-price">
                    {row.price === null ? DASH : `${money(row.price)}${row.otherPriceType ? PRINT_STAR : ''}${row.foilPrice ? ' foil' : ''}`}
                  </td>
                )}
              </tr>
            ))}
          </GroupRows>
        ))}
        {priced && (
          <tr className="print-total" data-testid="print-total">
            <td />
            <td colSpan={span - 2}>
              {plan.count.toLocaleString('en-US')} {plan.count === 1 ? 'card' : 'cards'}, {oneOfEach(finish)}
            </td>
            <td className="print-num">{money(plan.total)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
};

interface DetailedProps {
  plan: CardPrintPlan;
  columns: PrintColumns;
  showOwned: boolean;
  showNeed: boolean;
  priced: boolean;
  finish: PrintFinish;
  letters: boolean;
}

const GroupRows = ({ heading, span, children }: { heading: string | null; span: number; children: ReactNode }) => (
  <>
    {heading && (
      <tr className="print-group" data-testid="print-group">
        <td colSpan={span}>{heading}</td>
      </tr>
    )}
    {children}
  </>
);

const CompactCards = ({ plan, color, letters }: { plan: CardPrintPlan; color: boolean; letters: boolean }) => (
  <div data-testid="print-table" data-layout="compact">
    {plan.groups.map((group, index) => (
      <div key={group.setName ?? index} className="print-compact-group">
        {group.setName && (
          <h2 className="print-compact-heading" data-testid="print-group">
            {group.setName}
          </h2>
        )}
        <div className="print-compact">
          {group.rows.map((row) => (
            <CompactRow key={row.id} row={row} withSet={plan.setOnRows} color={color} letters={letters} />
          ))}
        </div>
      </div>
    ))}
  </div>
);

const CompactRow = ({ row, withSet, color, letters }: CompactRowProps) => (
  <div className="print-compact-row" data-testid="print-row" data-done={row.done ? 'true' : undefined}>
    <PrintCheckBox checked={row.done} />
    <span className="print-compact-number">{row.number}</span>
    <span className="print-compact-name">
      {row.name}
      {withSet && <span className="print-compact-set"> {row.setName}</span>}
    </span>
    {color && (
      <span className="print-compact-color" data-testid="print-color">
        <PrintSymbols text={row.color} letters={letters} />
      </span>
    )}
  </div>
);

interface CompactRowProps {
  row: CardPrintRow;
  withSet: boolean;
  color: boolean;
  letters: boolean;
}

// A page of sets on paper: one row per set, with how much of it is collected where the page
// knows.
export const SetsPrintout = ({ rows, collection, showValue, ...top }: SetsPrintoutProps) => {
  const money = useMoney();
  const value = setsValue(rows);
  const valued = collection && showValue && value > 0;
  const facts: PrintFact[] = [
    { label: 'Sets', value: rows.length.toLocaleString('en-US') },
    ...(valued ? [{ label: 'Value', value: money(value) }] : []),
    ...(valued ? [{ label: 'Price type', value: PRICE_TYPE_LABEL[top.priceType] }] : []),
    { label: 'Printed', value: printedText(top.printedOn) },
  ];

  return (
    <PrintSheet
      title={top.title}
      subtitle={top.subtitle}
      note={top.search}
      facts={facts}
      corner={corner(top.qrUrl)}
      footnote={valued ? PRINT_PRICE_NOTE : null}
    >
      {rows.length === 0 ? (
        <p className="print-empty">No sets to print.</p>
      ) : (
        <table className="print-table print-tight" data-testid="print-table" data-layout="sets">
          <thead>
            <tr>
              <th className="print-check" />
              <th className="print-wide">Set</th>
              <th>Code</th>
              <th>Released</th>
              <th className="print-num">{collection ? 'Collected' : 'Cards'}</th>
              {collection && <th className="print-num">Complete</th>}
              {valued && <th className="print-num">Value</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const complete = collection && row.cards > 0 && (row.collected ?? 0) >= row.cards;
              return (
                <tr key={row.id} data-testid="print-row" data-done={complete ? 'true' : undefined}>
                  {/* Always a box, empty outside a collection, to check off by hand (Brian, 2026-12-20). */}
                  <td className="print-check">
                    <PrintCheckBox checked={complete} />
                  </td>
                  <td className="print-strong">{row.name}</td>
                  <td className="print-muted print-nowrap">{row.code}</td>
                  <td className="print-muted print-nowrap">{row.released}</td>
                  <td className="print-num">
                    {collection ? `${row.collected ?? 0} of ${row.cards}` : row.cards.toLocaleString('en-US')}
                  </td>
                  {collection && <td className="print-num">{row.percent ?? 0}%</td>}
                  {valued && <td className="print-num">{row.value === null ? DASH : money(row.value)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </PrintSheet>
  );
};

interface SetsPrintoutProps extends SheetTop {
  rows: SetPrintRow[];
  collection: boolean;
  showValue: boolean;
}
