import { LISTS_PAGE_SIZES, LISTS_PAGE_SIZE_DEFAULT, defaultListsDirection, readListsIndex } from '../useListsIndex';

describe('what the lists page remembers', () => {
  it('starts on 9 lists a page, by name', () => {
    expect(readListsIndex(null)).toEqual({ pageSize: LISTS_PAGE_SIZE_DEFAULT, sortBy: 'name', sortDirection: 'asc' });
  });

  it('offers 9 first, and a stored size from before that is dropped', () => {
    expect(LISTS_PAGE_SIZE_DEFAULT).toBe(9);
    expect(LISTS_PAGE_SIZES[0]).toBe(9);
    expect(readListsIndex(JSON.stringify({ pageSize: 24 })).pageSize).toBe(9);
  });

  it('reads back what was stored', () => {
    expect(readListsIndex(JSON.stringify({ pageSize: 36, sortBy: 'edited', sortDirection: 'asc' }))).toEqual({
      pageSize: 36,
      sortBy: 'edited',
      sortDirection: 'asc',
    });
  });

  it('ignores a page size, sort or direction it does not offer', () => {
    expect(readListsIndex(JSON.stringify({ pageSize: 5000, sortBy: 'price', sortDirection: 'up' }))).toEqual({
      pageSize: LISTS_PAGE_SIZE_DEFAULT,
      sortBy: 'name',
      sortDirection: 'asc',
    });
    expect(readListsIndex('not json')).toEqual({ pageSize: LISTS_PAGE_SIZE_DEFAULT, sortBy: 'name', sortDirection: 'asc' });
    expect(readListsIndex('null')).toEqual({ pageSize: LISTS_PAGE_SIZE_DEFAULT, sortBy: 'name', sortDirection: 'asc' });
  });

  it('edits start with the newest when no direction was stored', () => {
    expect(readListsIndex(JSON.stringify({ sortBy: 'edited' })).sortDirection).toBe('desc');
    expect(defaultListsDirection('name')).toBe('asc');
  });
});
