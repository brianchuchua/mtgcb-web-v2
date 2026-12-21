import { useSelector } from 'react-redux';
import { useListDisplaySettings } from '@/contexts/DisplaySettingsContext';
import { shouldIncludeLists } from '@/features/lists/addToList';
import type { RootState } from '@/redux/store';

// Reads the flag straight from the store. useAuth also runs the /me query and its effects, which
// is too much for something every card tile calls.
export const useIsLoggedIn = (): boolean => useSelector((state: RootState) => state.auth.isAuthenticated);

// The logged-in user's id, or undefined. Read from the store for the same reason.
export const useLoggedInUserId = (): number | undefined =>
  useSelector((state: RootState) => (state.auth.isAuthenticated ? state.auth.user?.userId : undefined));

export const useListsDisplay = () => {
  const isLoggedIn = useIsLoggedIn();
  const { cardListsIsVisible, tableListsIsVisible, cardAddToIsVisible } = useListDisplaySettings();
  return {
    isLoggedIn,
    showListPills: isLoggedIn && cardListsIsVisible,
    // The "Add to..." chip under a tile. The pills stay when it is hidden.
    showAddTo: isLoggedIn && cardAddToIsVisible,
    showListsColumn: isLoggedIn && tableListsIsVisible,
  };
};

// Whether card search should be asked for each card's lists.
export const useIncludeLists = (): boolean => {
  const isLoggedIn = useIsLoggedIn();
  const { cardListsIsVisible, tableListsIsVisible } = useListDisplaySettings();
  return shouldIncludeLists({ isLoggedIn, cardListsIsVisible, tableListsIsVisible });
};
