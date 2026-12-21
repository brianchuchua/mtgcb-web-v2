import { SORT_CHOICES, SORT_FIELDS, hasDirection, parseSort, sortChoice, sortParams } from '../sortFields';

describe('a list sort is a field and a direction', () => {
  it('reads the words saved before the two were split', () => {
    expect(parseSort('name')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseSort('rarity')).toEqual({ field: 'rarity', direction: 'desc' });
    expect(parseSort('priority')).toEqual({ field: 'priority', direction: 'desc' });
    expect(parseSort('collector')).toEqual({ field: 'collector', direction: 'asc' });
    expect(parseSort('price-asc')).toEqual({ field: 'price', direction: 'asc' });
    expect(parseSort('added-desc')).toEqual({ field: 'added', direction: 'desc' });
  });

  it('falls back to name for a word it does not know', () => {
    expect(parseSort('nonsense')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseSort('nonsense-desc')).toEqual({ field: 'name', direction: 'asc' });
    expect(parseSort(null)).toEqual({ field: 'name', direction: 'asc' });
  });

  it('every choice survives being read and written back', () => {
    for (const choice of SORT_CHOICES) {
      const { field, direction } = parseSort(choice);
      expect(sortChoice(field, direction)).toBe(choice);
    }
  });

  it('every field has both directions among the choices, except the owner’s own order', () => {
    for (const field of SORT_FIELDS) {
      const both = new Set([sortChoice(field, 'asc'), sortChoice(field, 'desc')]);
      expect(both.size).toBe(hasDirection(field) ? 2 : 1);
      for (const choice of both) expect(SORT_CHOICES).toContain(choice);
    }
  });

  it('a field picked with no direction starts the way it always did', () => {
    expect(sortChoice('name')).toBe('name');
    expect(sortChoice('price')).toBe('price-desc');
    expect(sortChoice('added')).toBe('added-desc');
    expect(sortChoice('manual', 'desc')).toBe('manual');
  });

  it('gives the API its own names', () => {
    expect(sortParams('collector-desc')).toEqual({ sortBy: 'collectorNumber', sortDirection: 'desc' });
    expect(sortParams('manual')).toEqual({ sortBy: 'manual', sortDirection: 'asc' });
    expect(sortParams('priority-asc')).toEqual({ sortBy: 'priority', sortDirection: 'asc' });
  });
});
