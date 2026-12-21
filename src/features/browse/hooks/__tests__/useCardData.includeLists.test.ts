import { createTestStore, renderHookWithRedux } from '@/__tests__/utils/testUtils';
import { setUser } from '@/redux/slices/authSlice';
import { useCardData } from '../useCardData';

const mockUseGetCardsQuery = jest.fn();
let mockListSettings = { cardListsIsVisible: true, tableListsIsVisible: true };

jest.mock('@/api/browse/browseApi', () => ({
  useGetCardsQuery: (args: unknown, options: unknown) => mockUseGetCardsQuery(args, options),
  useGetGoalSummaryQuery: () => ({ data: undefined, isFetching: false, refetch: jest.fn() }),
}));

jest.mock('@/hooks/usePriceType', () => ({
  usePriceType: () => 'market',
}));

jest.mock('@/contexts/DisplaySettingsContext', () => ({
  useCardDisplaySettings: () => ({ locationsIsVisible: true }),
  useCollectionSettings: () => ({ tableLocationsIsVisible: true }),
  useListDisplaySettings: () => mockListSettings,
}));

const USER = { userId: 1337, username: 'Manath', email: 'manath@example.com', isPublic: true };

const cardsArgs = (options: { loggedIn: boolean; userId?: number }) => {
  const store = createTestStore();
  if (options.loggedIn) store.dispatch(setUser(USER));
  const props = { searchParams: {}, pagination: { currentPage: 1, pageSize: 20 }, skip: false, userId: options.userId };
  renderHookWithRedux(() => useCardData(props), { store });
  return mockUseGetCardsQuery.mock.calls.at(-1)[0];
};

beforeEach(() => {
  mockListSettings = { cardListsIsVisible: true, tableListsIsVisible: true };
  mockUseGetCardsQuery.mockReset().mockImplementation(() => ({
    data: undefined,
    isLoading: false,
    isFetching: false,
    refetch: jest.fn(),
  }));
});

describe('useCardData includeLists', () => {
  it('asks for lists on a browse page when logged in', () => {
    expect(cardsArgs({ loggedIn: true }).includeLists).toBe(true);
  });

  it('asks for lists on a collection page when logged in, next to includeLocations', () => {
    const args = cardsArgs({ loggedIn: true, userId: 1337 });
    expect(args.includeLists).toBe(true);
    expect(args.includeLocations).toBe(true);
  });

  it('asks for lists on someone else\'s collection too, since the lists are the viewer\'s own', () => {
    expect(cardsArgs({ loggedIn: true, userId: 42 }).includeLists).toBe(true);
  });

  it('does not send includeLists when logged out', () => {
    expect(cardsArgs({ loggedIn: false })).not.toHaveProperty('includeLists');
    expect(cardsArgs({ loggedIn: false, userId: 42 })).not.toHaveProperty('includeLists');
  });

  it('does not send includeLists when both Lists settings are off', () => {
    mockListSettings = { cardListsIsVisible: false, tableListsIsVisible: false };
    expect(cardsArgs({ loggedIn: true })).not.toHaveProperty('includeLists');
    expect(cardsArgs({ loggedIn: true, userId: 1337 })).not.toHaveProperty('includeLists');
  });

  it('still sends it when only one of the two Lists settings is on', () => {
    mockListSettings = { cardListsIsVisible: false, tableListsIsVisible: true };
    expect(cardsArgs({ loggedIn: true }).includeLists).toBe(true);
    mockListSettings = { cardListsIsVisible: true, tableListsIsVisible: false };
    expect(cardsArgs({ loggedIn: true }).includeLists).toBe(true);
  });

  it('is not part of the select whitelist', () => {
    expect(cardsArgs({ loggedIn: true }).select).not.toContain('lists');
  });
});
