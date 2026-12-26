'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { printCss } from '@/components/print/printCss';
import { finishPrinting, usePrintJob } from '@/components/print/usePrint';

// A slow or blocked font must not keep the print window from opening.
const FONT_WAIT_MS = 3000;

// `fonts.ready` only waits for fonts the page has started to load, and nothing starts one for
// the print root while it is hidden: mana symbols printed blank unless the page showed some.
const fontsReady = async (): Promise<void> => {
  if (!document.fonts) return;
  const symbols = document.querySelector('[data-print-root] .ms') ? document.fonts.load('16px Mana') : Promise.resolve();
  await Promise.race([
    Promise.all([symbols, document.fonts.ready]).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
  ]);
};

// Mounted once, in the root layout. When something calls printDocument() it draws that job
// for paper and opens the browser's print window.
//
// Why the browser's print and not a PDF library: the text stays real text, every card name
// prints whatever its letters, the person picks their own paper and printer, "Save as PDF" is
// in every browser's print window, and nothing is added to the bundle. The cost is that the
// browser, not the app, has the last say on margins and its own header and footer.
//
// The page for paper is a child of <body> next to the app, hidden on screen. While it is
// there the print stylesheet hides everything else. It goes away when the print window
// closes (`afterprint`).
const PrintHost = () => {
  const job = usePrintJob();

  useEffect(() => {
    if (!job) return undefined;
    let cancelled = false;
    const previousTitle = document.title;
    document.title = job.title;

    window.addEventListener('afterprint', finishPrinting);

    // Wait for the fonts and for the page to be drawn before the print window takes its copy.
    void fontsReady().then(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!cancelled) window.print();
        });
      });
    });

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', finishPrinting);
      document.title = previousTitle;
    };
  }, [job]);

  if (!job || typeof document === 'undefined') return null;

  return createPortal(
    <div data-print-root="" data-testid="print-root">
      <style dangerouslySetInnerHTML={{ __html: printCss(job.title) }} />
      {job.content}
    </div>,
    document.body,
  );
};

export default PrintHost;
