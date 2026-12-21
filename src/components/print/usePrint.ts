import { ReactNode, useSyncExternalStore } from 'react';

// One thing being printed. `title` becomes the tab title while printing, which is the file
// name a browser offers for "Save as PDF", and the line at the bottom of each page.
// `content` is drawn for paper with the classes in printCss.ts, usually inside a PrintSheet.
export interface PrintJob {
  title: string;
  content: ReactNode;
}

// The job lives outside React, and PrintHost at the root of the app draws it. It cannot live
// in the page that asked: laying a page out at paper width can cross the phone breakpoint,
// and pages that are drawn from scratch there (a list page is) would take their own print
// page down with them, mid-print. `content` is made at the click, so it is a snapshot.
let current: PrintJob | null = null;
const listeners = new Set<() => void>();

const setJob = (job: PrintJob | null) => {
  current = job;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// Printing is the browser's own: the print window opens on a page drawn for paper, and
// "Save as PDF" there makes the file. See PrintHost for the how and the why.
export const printDocument = (job: PrintJob): void => setJob(job);

export const finishPrinting = (): void => setJob(null);

export const usePrintJob = (): PrintJob | null =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
