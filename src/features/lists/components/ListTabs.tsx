'use client';

import { Tab, Tabs } from '@mui/material';

export type ListTab = 'open' | 'done';

interface ListTabsProps {
  value: ListTab;
  onChange: (tab: ListTab) => void;
  openLabel: string;
  openCount: number;
  doneLabel: string;
  doneCount: number;
}

// What is left and what is finished, as two tabs over the cards (2026-12-18, option B of the
// finished-cards deck). Finished cards used to sit in a second table under the first, which on
// a long list was a long scroll away with nothing at the top to say it was there. A tab with
// no cards is off.
export const ListTabs = ({ value, onChange, openLabel, openCount, doneLabel, doneCount }: ListTabsProps) => (
  <Tabs
    value={value}
    onChange={(_event, next: ListTab) => onChange(next)}
    variant="scrollable"
    scrollButtons={false}
    sx={{ mb: 1, minHeight: 40, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { minHeight: 40, textTransform: 'none' } }}
    data-testid="list-tabs"
  >
    <Tab value="open" label={`${openLabel} · ${openCount}`} disabled={openCount === 0} data-testid="list-tab-open" />
    <Tab value="done" label={`${doneLabel} · ${doneCount}`} disabled={doneCount === 0} data-testid="list-tab-done" />
  </Tabs>
);

// The tab on screen: the one picked, unless it has no cards and the other has.
export const shownTab = (picked: ListTab, openCount: number, doneCount: number): ListTab => {
  if (picked === 'done' && doneCount > 0) return 'done';
  if (openCount === 0 && doneCount > 0) return 'done';
  return 'open';
};
