import { NestableSet, countSets, nestSets, visibleSets } from '../nestSets';

const set = (id: number, name: string, extra: Partial<NestableSet> = {}): NestableSet => ({
  id,
  name,
  code: null,
  releasedAt: '2020-01-01',
  parentSetId: null,
  subsetGroupId: null,
  isSubsetGroup: false,
  ...extra,
});

const sets: NestableSet[] = [
  set(1, 'Alpha', { code: 'LEA', releasedAt: '1993-08-05' }),
  set(2, 'Duskmourn', { code: 'DSK', releasedAt: '2024-09-27' }),
  set(3, 'Duskmourn Variants', { code: 'DSK', releasedAt: '2024-09-27', parentSetId: 2 }),
  set(4, 'Duskmourn Tokens', { code: 'TDSK', releasedAt: '2024-09-27', parentSetId: 2, subsetGroupId: 20 }),
  set(5, 'Duskmourn Tokens (Foil)', { code: 'TDSK', parentSetId: 4, subsetGroupId: 20 }),
  set(10, 'Secret Lair Drop Series', { code: 'SLD', releasedAt: '2019-12-02', isSubsetGroup: true }),
  set(11, 'Angels Deck', { code: 'SLD', subsetGroupId: 10 }),
  set(12, 'Bitterblossom Dreams', { code: 'SLD', subsetGroupId: 10 }),
  set(20, 'Tokens', { isSubsetGroup: true, releasedAt: '2030-01-01' }),
  set(30, 'Bloomburrow', { code: 'BLB', releasedAt: '2024-08-02' }),
];

const names = (rows: { name: string; depth: number }[]) => rows.map((row) => `${'  '.repeat(row.depth)}${row.name}`);

describe('nestSets', () => {
  it('puts main sets newest first, each followed by its children', () => {
    expect(names(nestSets(sets))).toEqual([
      'Duskmourn',
      '  Duskmourn Variants',
      '  Duskmourn Tokens',
      '    Duskmourn Tokens (Foil)',
      'Bloomburrow',
      'Secret Lair Drop Series',
      '  Angels Deck',
      '  Bitterblossom Dreams',
      'Alpha',
    ]);
  });

  it('puts a set with no parent under its group, and a set with a parent under the parent', () => {
    const nested = nestSets(sets);
    expect(nested.find((row) => row.name === 'Angels Deck')).toMatchObject({ depth: 1, parentId: '10' });
    expect(nested.find((row) => row.name === 'Duskmourn Tokens')).toMatchObject({ depth: 1, parentId: '2' });
  });

  it('leaves out a group with nothing under it', () => {
    expect(nestSets(sets).some((row) => row.name === 'Tokens')).toBe(false);
  });

  it('labels a set with its code and counts everything under it', () => {
    const nested = nestSets(sets);
    expect(nested[0]).toMatchObject({ id: '2', label: 'Duskmourn (DSK)', descendantCount: 3 });
    expect(nested.find((row) => row.id === '4')?.descendantCount).toBe(1);
    expect(nestSets([set(1, 'No Code')])[0].label).toBe('No Code');
  });

  it('keeps the order it was given for sets released the same day', () => {
    const same = [set(1, 'Zebra'), set(2, 'Apple'), set(3, 'Mango')];
    expect(names(nestSets(same))).toEqual(['Zebra', 'Apple', 'Mango']);
  });

  it('puts a set with no date last and treats a missing parent as a main set', () => {
    const rows = nestSets([set(1, 'Undated', { releasedAt: null }), set(2, 'Orphan', { parentSetId: 999 })]);
    expect(names(rows)).toEqual(['Orphan', 'Undated']);
  });

  it('gives every set one row when two sets point at each other', () => {
    const loop = [set(1, 'One', { parentSetId: 2 }), set(2, 'Two', { parentSetId: 1 }), set(3, 'Self', { parentSetId: 3 })];
    expect(nestSets(loop).map((row) => row.id).sort()).toEqual(['1', '2', '3']);
  });

  it('gives nothing for nothing', () => {
    expect(nestSets([])).toEqual([]);
  });
});

describe('visibleSets', () => {
  const nested = nestSets(sets);

  it('shows only the main sets when nothing is typed', () => {
    expect(names(visibleSets(nested, ''))).toEqual(['Duskmourn', 'Bloomburrow', 'Secret Lair Drop Series', 'Alpha']);
    expect(names(visibleSets(nested, '   '))).toHaveLength(4);
  });

  it('shows a set that matches with everything under it', () => {
    expect(names(visibleSets(nested, 'secret'))).toEqual(['Secret Lair Drop Series', '  Angels Deck', '  Bitterblossom Dreams']);
  });

  it('shows a child that matches under the sets above it', () => {
    expect(names(visibleSets(nested, 'angels'))).toEqual(['Secret Lair Drop Series', '  Angels Deck']);
    expect(names(visibleSets(nested, '(foil)'))).toEqual(['Duskmourn', '  Duskmourn Tokens', '    Duskmourn Tokens (Foil)']);
  });

  it('matches the set code, in any case', () => {
    expect(names(visibleSets(nested, 'blb'))).toEqual(['Bloomburrow']);
    expect(names(visibleSets(nested, 'tdsk'))).toEqual(['Duskmourn', '  Duskmourn Tokens', '    Duskmourn Tokens (Foil)']);
  });

  it('shows nothing when nothing matches, and no more than the limit', () => {
    expect(visibleSets(nested, 'zzzz')).toEqual([]);
    expect(visibleSets(nested, '', { limit: 2 })).toHaveLength(2);
    expect(visibleSets(nested, 'd', { limit: 3 })).toHaveLength(3);
  });

  it('shows the children of a set that has been opened, and theirs only when they are opened too', () => {
    expect(names(visibleSets(nested, '', { expanded: new Set(['2']) }))).toEqual([
      'Duskmourn',
      '  Duskmourn Variants',
      '  Duskmourn Tokens',
      'Bloomburrow',
      'Secret Lair Drop Series',
      'Alpha',
    ]);
    expect(names(visibleSets(nested, '', { expanded: new Set(['2', '4']) })).slice(0, 4)).toEqual([
      'Duskmourn',
      '  Duskmourn Variants',
      '  Duskmourn Tokens',
      '    Duskmourn Tokens (Foil)',
    ]);
    // A grandchild's parent has to be on screen.
    expect(names(visibleSets(nested, '', { expanded: new Set(['4']) }))).toHaveLength(4);
  });

  it('counts only main sets against the limit, so opening one hides nothing', () => {
    const rows = visibleSets(nested, '', { expanded: new Set(['2', '10']), limit: 3 });
    expect(names(rows)).toEqual([
      'Duskmourn',
      '  Duskmourn Variants',
      '  Duskmourn Tokens',
      'Bloomburrow',
      'Secret Lair Drop Series',
      '  Angels Deck',
      '  Bitterblossom Dreams',
    ]);
  });
});

describe('countSets', () => {
  const nested = nestSets(sets);

  it('counts the main sets when nothing is typed', () => {
    expect(countSets(nested, '')).toBe(visibleSets(nested, '', { limit: 9999 }).length);
    expect(countSets(nested, '  ')).toBe(4);
  });

  it('counts every row a search finds, the sets above and under a match included', () => {
    expect(countSets(nested, 'secret')).toBe(3);
    expect(countSets(nested, 'tdsk')).toBe(3);
    expect(countSets(nested, 'zzzz')).toBe(0);
  });

  it('says when a limit leaves sets out', () => {
    expect(countSets(nested, '') > 2).toBe(true);
    expect(visibleSets(nested, '', { limit: 2 })).toHaveLength(2);
    expect(visibleSets(nested, '', { limit: 4 })).toHaveLength(countSets(nested, ''));
  });
});
