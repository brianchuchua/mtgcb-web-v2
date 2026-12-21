import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';
import { createTestStore } from '@/__tests__/utils/testUtils';
import {
  DEFAULT_SETTINGS,
  DisplaySettingsProvider,
  useDisplaySettings,
  useListDisplaySettings,
} from '@/contexts/DisplaySettingsContext';
import { useIncludeLists, useListsDisplay } from '@/features/lists/useListsDisplay';
import { useCardSettingGroups } from '@/hooks/useCardSettingGroups';
import { setUser } from '@/redux/slices/authSlice';

const STORAGE_KEY = 'mtgcb-display-settings';
const USER = { userId: 1337, username: 'Manath', email: 'manath@example.com', isPublic: true };

const setup = <T,>(hook: () => T, options: { loggedIn: boolean }) => {
  const store = createTestStore();
  if (options.loggedIn) store.dispatch(setUser(USER));
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>
      <DisplaySettingsProvider>{children}</DisplaySettingsProvider>
    </Provider>
  );
  return renderHook(hook, { wrapper });
};

const toggleLabels = (groups: ReturnType<typeof useCardSettingGroups>, groupLabel: string) =>
  groups.find((group) => group.label === groupLabel)?.settings.map((setting) => setting.label) ?? [];

beforeEach(() => {
  window.localStorage.clear();
});

describe('Lists display setting', () => {
  it('is on by default for the grid and the table', () => {
    expect(DEFAULT_SETTINGS.cardListsIsVisible).toBe(true);
    expect(DEFAULT_SETTINGS.tableListsIsVisible).toBe(true);
    const { result } = setup(() => useListDisplaySettings(), { loggedIn: true });
    expect(result.current).toEqual({ cardListsIsVisible: true, tableListsIsVisible: true, cardAddToIsVisible: true });
  });

  it('is on for someone whose saved settings predate it', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cardLocationsIsVisible: false }));
    const { result } = setup(() => useListDisplaySettings(), { loggedIn: true });
    expect(result.current).toEqual({ cardListsIsVisible: true, tableListsIsVisible: true, cardAddToIsVisible: true });
  });

  it('is stored with the other display settings and read back', () => {
    const { result } = setup(() => ({ all: useDisplaySettings(), lists: useListDisplaySettings() }), {
      loggedIn: true,
    });
    act(() => result.current.all.updateSetting('cardListsIsVisible', false));
    expect(result.current.lists.cardListsIsVisible).toBe(false);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}').cardListsIsVisible).toBe(false);

    const again = setup(() => useListDisplaySettings(), { loggedIn: true });
    expect(again.result.current).toEqual({ cardListsIsVisible: false, tableListsIsVisible: true, cardAddToIsVisible: true });
  });
});

describe('useListsDisplay', () => {
  it('shows pills and the column when logged in with the setting on', () => {
    const { result } = setup(() => useListsDisplay(), { loggedIn: true });
    expect(result.current).toEqual({ isLoggedIn: true, showListPills: true, showAddTo: true, showListsColumn: true });
  });

  it('hides only the "Add to..." chip when that setting is off', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cardAddToIsVisible: false }));
    const { result } = setup(() => useListsDisplay(), { loggedIn: true });
    expect(result.current).toEqual({ isLoggedIn: true, showListPills: true, showAddTo: false, showListsColumn: true });
  });

  it('shows neither when logged out', () => {
    const { result } = setup(() => useListsDisplay(), { loggedIn: false });
    expect(result.current).toEqual({ isLoggedIn: false, showListPills: false, showAddTo: false, showListsColumn: false });
  });

  it('follows each toggle separately, and keeps the add chip (isLoggedIn) either way', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cardListsIsVisible: false }));
    const grid = setup(() => useListsDisplay(), { loggedIn: true });
    expect(grid.result.current).toEqual({ isLoggedIn: true, showListPills: false, showAddTo: true, showListsColumn: true });

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ tableListsIsVisible: false }));
    const table = setup(() => useListsDisplay(), { loggedIn: true });
    expect(table.result.current).toEqual({ isLoggedIn: true, showListPills: true, showAddTo: true, showListsColumn: false });
  });
});

describe('useIncludeLists', () => {
  it('is true only when logged in with a Lists setting on', () => {
    expect(setup(() => useIncludeLists(), { loggedIn: true }).result.current).toBe(true);
    expect(setup(() => useIncludeLists(), { loggedIn: false }).result.current).toBe(false);

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cardListsIsVisible: false, tableListsIsVisible: false }));
    expect(setup(() => useIncludeLists(), { loggedIn: true }).result.current).toBe(false);
  });
});

describe('the Lists toggle in the settings gear', () => {
  it('sits right after Locations in the grid settings', () => {
    const { result } = setup(() => useCardSettingGroups('grid'), { loggedIn: true });
    expect(toggleLabels(result.current, 'Card Fields')).toEqual([
      'Name',
      'Set',
      'Price',
      'Locations',
      'Lists',
      '"Add to..." button',
    ]);
  });

  it('sits right after Locations in the table settings', () => {
    const { result } = setup(() => useCardSettingGroups('table'), { loggedIn: true });
    expect(toggleLabels(result.current, 'Table Columns').slice(-2)).toEqual(['Locations', 'Lists']);
  });

  it('is not offered when logged out', () => {
    const grid = setup(() => useCardSettingGroups('grid'), { loggedIn: false });
    expect(toggleLabels(grid.result.current, 'Card Fields')).toEqual(['Name', 'Set', 'Price', 'Locations']);
    const table = setup(() => useCardSettingGroups('table'), { loggedIn: false });
    expect(toggleLabels(table.result.current, 'Table Columns')).not.toContain('Lists');
  });

  it('turning it off turns the pills off', () => {
    const { result } = setup(() => ({ groups: useCardSettingGroups('grid'), display: useListsDisplay() }), {
      loggedIn: true,
    });
    const toggle = result.current.groups
      .find((group) => group.label === 'Card Fields')
      ?.settings.find((setting) => setting.label === 'Lists') as { setVisibility: (value: boolean) => void };
    act(() => toggle.setVisibility(false));
    expect(result.current.display.showListPills).toBe(false);
    expect(result.current.display.isLoggedIn).toBe(true);
  });
});
