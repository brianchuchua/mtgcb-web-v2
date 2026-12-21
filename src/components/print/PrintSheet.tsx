import { ReactNode } from 'react';
import { PRINT_SITE, PRINT_SITE_NAME } from '@/components/print/printCss';

// The top of every printed page set: a title with a line under it, the site's name, a row of
// labelled facts and an optional note. What follows is the caller's, usually a table with
// class "print-table".
export const PrintSheet = ({ title, subtitle, facts, note, footnote, corner, children }: PrintSheetProps) => (
  <div>
    <div className="print-head">
      <div>
        <h1 className="print-title" data-testid="print-title">
          {title}
        </h1>
        {subtitle && (
          <p className="print-subtitle" data-testid="print-subtitle">
            {subtitle}
          </p>
        )}
      </div>
      <div className="print-brand">
        <strong>{PRINT_SITE_NAME}</strong>
        {PRINT_SITE}
        {corner}
      </div>
    </div>
    {note && <p className="print-note">{note}</p>}
    {facts.length > 0 && (
      <div className="print-facts" data-testid="print-facts">
        {facts.map((fact) => (
          <div key={fact.label} data-testid="print-fact">
            <span className="print-fact-label">{fact.label}</span>
            <span className="print-fact-value">{fact.value}</span>
          </div>
        ))}
      </div>
    )}
    {children}
    {footnote && (
      <p className="print-footnote" data-testid="print-footnote">
        {footnote}
      </p>
    )}
  </div>
);

export interface PrintFact {
  label: string;
  value: string;
}

interface PrintSheetProps {
  title: string;
  subtitle?: string | null;
  facts: PrintFact[];
  note?: string | null;
  // Under the site's name at the top right: a QR code, for one.
  corner?: ReactNode;
  // Small print under everything, after the last row.
  footnote?: string | null;
  children: ReactNode;
}

// The square to check with a pen. `checked` prints it already checked.
export const PrintCheckBox = ({ checked = false }: { checked?: boolean }) => (
  <span className={checked ? 'print-box print-box-checked' : 'print-box'} data-checked={checked ? 'true' : undefined} aria-hidden="true">
    {checked ? '\u2713' : null}
  </span>
);
