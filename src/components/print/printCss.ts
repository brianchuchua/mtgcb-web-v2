// The stylesheet for everything printed. It is a plain string in a <style> tag, not Emotion:
// `@page` with margin boxes inside it is not something a CSS-in-JS library is sure to pass on.
//
// What it leans on:
// - Only the print root is on paper. Everything else under <body> is hidden, the app, open
//   dialogs and the dev overlay included.
// - Black on white, no backgrounds. Browsers leave backgrounds out unless the person asks.
//   The app is dark, and with "Background graphics" on Chrome painted the page margins in
//   the dark theme's canvas colour, so the light colour scheme is forced and @page is white.
// - No page size is set, so Letter and A4 both work; sizes are in pt and mm.
// - <thead> repeats on every page, and a row is never cut in two.
// - Page numbers go in the page margin (Chrome and Edge 131+). Other browsers leave them out.

export const PRINT_SITE_NAME = 'MTG Collection Builder';
export const PRINT_SITE = 'mtgcollectionbuilder.com';

const cssString = (text: string): string => text.replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ');

// The title in the page footer. The three footer boxes have fixed widths so the site stays in
// the centre; a long title used to push it to the right. A title too long for its box is cut.
export const FOOTER_TITLE_MAX = 48;
export const footerTitle = (title: string): string =>
  title.length > FOOTER_TITLE_MAX ? `${title.slice(0, FOOTER_TITLE_MAX - 1).trimEnd()}\u2026` : title;

export const printCss = (title: string): string => `
[data-print-root] { display: none; }

@page {
  margin: 16mm 16mm 18mm;
  background: #fff;
  @bottom-left { content: "${cssString(footerTitle(title))}"; width: 38%; text-align: left; font: 8pt Roboto, Arial, sans-serif; color: #666; }
  @bottom-center { content: "${PRINT_SITE}"; width: 24%; text-align: center; font: 8pt Roboto, Arial, sans-serif; color: #666; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); width: 38%; text-align: right; font: 8pt Roboto, Arial, sans-serif; color: #666; }
}

@media print {
  :root { color-scheme: light only !important; }
  html, body {
    height: auto !important;
    min-height: 0 !important;
    overflow: visible !important;
    background: #fff !important;
    color: #000 !important;
  }
  body > *:not([data-print-root]) { display: none !important; }

  [data-print-root] {
    display: block;
    color: #111;
    background: #fff;
    font-family: Roboto, "Helvetica Neue", Arial, sans-serif;
    font-size: 10pt;
    line-height: 1.4;
  }
  [data-print-root] * { box-sizing: border-box; }

  .print-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8mm; }
  .print-title { font-size: 21pt; font-weight: 700; line-height: 1.15; letter-spacing: -0.01em; margin: 0; overflow-wrap: anywhere; }
  .print-subtitle { font-size: 11pt; color: #444; margin: 1mm 0 0; overflow-wrap: anywhere; }
  .print-brand { flex: none; text-align: right; font-size: 8.5pt; line-height: 1.35; color: #666; padding-top: 1mm; }
  .print-brand strong { display: block; font-size: 9.5pt; font-weight: 700; color: #111; }
  .print-qr { margin-top: 2mm; display: flex; flex-direction: column; align-items: flex-end; }
  .print-qr svg { width: 24mm; height: 24mm; display: block; }
  .print-qr-caption { display: block; margin-top: 1mm; font-size: 7.5pt; color: #444; }
  .print-note { font-size: 10pt; font-style: italic; color: #333; margin: 4mm 0 0; overflow-wrap: anywhere; }

  .print-facts {
    display: flex; flex-wrap: wrap; gap: 2mm 10mm;
    margin: 5mm 0 6mm; padding: 2.6mm 0;
    border-top: 0.5mm solid #111; border-bottom: 0.2mm solid #999;
  }
  .print-fact-label { display: block; font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #666; }
  .print-fact-value { display: block; font-size: 10.5pt; font-weight: 600; }

  .print-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .print-table thead { display: table-header-group; }
  .print-table tr { break-inside: avoid; page-break-inside: avoid; }
  .print-table th {
    font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #666;
    text-align: left; vertical-align: bottom; padding: 0 5mm 1.8mm 0; border-bottom: 0.3mm solid #111;
  }
  .print-table td { vertical-align: top; padding: 2mm 5mm 2mm 0; border-bottom: 0.2mm solid #ccc; }
  /* Not 0: a digit flush on the page's edge had its right side shaved in print (Brian, 2026-12-20). */
  .print-table th:last-child, .print-table td:last-child { padding-right: 0.6mm; }
  .print-table .print-num { text-align: right; white-space: nowrap; }
  .print-table .print-nowrap { white-space: nowrap; }
  .print-table .print-check { width: 8mm; }
  .print-table .print-wide { width: 32%; }
  .print-table .print-muted { color: #444; }
  .print-sub { display: block; font-size: 8.5pt; color: #555; margin-top: 0.4mm; overflow-wrap: anywhere; }
  .print-strong { font-weight: 600; }
  .print-tight td { padding-top: 0.9mm; padding-bottom: 0.9mm; font-size: 9pt; line-height: 1.3; }
  .print-group td { font-weight: 700; font-size: 10.5pt; padding-top: 4mm; border-bottom: 0.3mm solid #111; break-after: avoid; page-break-after: avoid; }

  .print-compact-heading { font-size: 11pt; font-weight: 700; margin: 4mm 0 1.5mm; padding-bottom: 1mm; border-bottom: 0.3mm solid #111; break-after: avoid; page-break-after: avoid; }
  .print-compact { column-count: 3; column-gap: 6mm; font-size: 9pt; }
  .print-compact-row { display: flex; align-items: center; gap: 1.6mm; padding: 0.75mm 0; border-bottom: 0.2mm solid #ccc; break-inside: avoid; page-break-inside: avoid; }
  .print-compact-row .print-box { flex: none; vertical-align: 0; }
  .print-compact-number { flex: none; min-width: 7mm; color: #555; font-variant-numeric: tabular-nums; }
  .print-compact-name { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
  .print-compact-set { font-weight: 400; color: #666; }

  .print-compact-color { flex: none; line-height: 1; }

  /* The one place a background prints without being asked for: the circle behind a mana
     symbol. Without it the symbol is still told apart by its shape. */
  .print-symbols { white-space: nowrap; }
  .print-symbols .ms { font-size: 0.92em; margin-right: 0.4mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  .print-total td { border-bottom: 0; border-top: 0.3mm solid #111; font-weight: 700; padding-top: 2.6mm; }

  .print-box { display: inline-block; width: 3.8mm; height: 3.8mm; border: 0.3mm solid #333; border-radius: 0.7mm; vertical-align: -0.7mm; }
  .print-box-checked { font-size: 9pt; font-weight: 700; line-height: 3.2mm; text-align: center; color: #111; }
  .print-footnote { margin: 7mm 0 0; font-size: 8pt; line-height: 1.4; color: #666; break-inside: avoid; }
  .print-empty { margin-top: 6mm; color: #333; }
}
`;
