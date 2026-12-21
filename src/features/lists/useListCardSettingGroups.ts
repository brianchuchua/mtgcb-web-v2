'use client';

import { CardSettingGroup } from '@/components/cards/CardSettingsPanel';
import { useCardSettingGroups } from '@/hooks/useCardSettingGroups';

// The card fields a list tile can show. Locations and Lists belong to Browse and the collection.
const LIST_TILE_FIELDS = ['name', 'set', 'price'];

// A list page's display settings are Browse's own, so a change in either place shows in both.
// The grid gets the card fields, cards per row, card size and price type. The table has its own
// columns, so it only gets the price type.
export const listCardSettingGroups = (groups: CardSettingGroup[], view: 'grid' | 'table'): CardSettingGroup[] =>
  groups
    .filter((group) => (view === 'grid' ? group.label !== 'Table Columns' : group.label === 'Price Settings'))
    .map((group) =>
      group.label === 'Card Fields'
        ? { ...group, settings: group.settings.filter((setting) => LIST_TILE_FIELDS.includes(setting.key)) }
        : group,
    );

export const useListCardSettingGroups = (view: 'grid' | 'table'): CardSettingGroup[] =>
  listCardSettingGroups(useCardSettingGroups(view), view);
