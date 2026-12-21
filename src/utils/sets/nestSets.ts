// Sets as a tree, for a set picker that does not bury the main sets under their promos, tokens
// and variants. Most sets are a child of another: about 6 in 10.

export interface NestableSet {
  id: string | number;
  name: string;
  code?: string | null;
  releasedAt?: string | null;
  parentSetId?: string | number | null;
  subsetGroupId?: string | number | null;
  isSubsetGroup?: boolean;
}

export interface NestedSet {
  id: string;
  name: string;
  // "Duskmourn: House of Horror (DSK)"
  label: string;
  // 0 for a main set, 1 for its children, and so on.
  depth: number;
  parentId: string | null;
  // Every set under this one, at any depth.
  descendantCount: number;
}

// How many rows a picker draws at once.
export const NESTED_SETS_SHOWN = 100;

// A set sits under its parent set. One with no parent sits under its group when it has one:
// that is how the Secret Lair drops come under "Secret Lair Drop Series".
const parentOf = (set: NestableSet): string | null => {
  const parent = set.parentSetId ?? set.subsetGroupId;
  return parent === null || parent === undefined || String(parent) === String(set.id) ? null : String(parent);
};

// Every set in tree order: main sets newest first, each followed by its children. Sets that
// share a date, and the children of a set, keep the order they were given in, which is the
// API's. A group that ends up with nothing under it is left out: its sets all sit under their
// own parents, and it holds no cards itself.
export const nestSets = (sets: NestableSet[]): NestedSet[] => {
  const ids = new Set(sets.map((set) => String(set.id)));
  const children = new Map<string, NestableSet[]>();
  const roots: NestableSet[] = [];
  for (const set of sets) {
    const parent = parentOf(set);
    if (parent !== null && ids.has(parent)) {
      const siblings = children.get(parent);
      if (siblings) siblings.push(set);
      else children.set(parent, [set]);
    } else {
      roots.push(set);
    }
  }

  const released = (set: NestableSet) => set.releasedAt ?? '';
  const newestFirst = roots
    .map((set, index) => ({ set, index }))
    .sort((a, b) => released(b.set).localeCompare(released(a.set)) || a.index - b.index)
    .map(({ set }) => set);

  const nested: NestedSet[] = [];
  const placed = new Set<string>();
  const place = (set: NestableSet, depth: number, parentId: string | null): number => {
    const id = String(set.id);
    // A set that points back up its own line is placed once.
    if (placed.has(id)) return 0;
    placed.add(id);
    const row: NestedSet = {
      id,
      name: set.name,
      label: set.code ? `${set.name} (${set.code})` : set.name,
      depth,
      parentId,
      descendantCount: 0,
    };
    nested.push(row);
    for (const child of children.get(id) ?? []) {
      row.descendantCount += place(child, depth + 1, id);
    }
    return 1 + row.descendantCount;
  };
  for (const root of newestFirst) {
    if (root.isSubsetGroup && !children.has(String(root.id))) continue;
    place(root, 0, null);
  }
  // Sets caught in a loop with no way in from a main set still get a row.
  for (const set of sets) {
    if (!placed.has(String(set.id)) && !(set.isSubsetGroup && !children.has(String(set.id)))) place(set, 0, null);
  }
  return nested;
};

interface VisibleOptions {
  // The sets opened to show what is under them.
  expanded?: ReadonlySet<string>;
  // How many main sets with nothing typed, or rows in all with something typed.
  limit?: number;
}

// The rows to draw. With nothing typed, the main sets, and under any that has been opened, its
// children. With something typed, the sets whose name or code has it, each under the sets above
// it and with everything under it, so a family is read together. The tree order is kept.
export const visibleSets = (nested: NestedSet[], typed: string, options: VisibleOptions = {}): NestedSet[] => {
  const { expanded, limit = NESTED_SETS_SHOWN } = options;
  const text = typed.trim().toLowerCase();
  if (!text) {
    const shown = new Set<string>();
    let mainSets = 0;
    return nested.filter((set) => {
      const show =
        set.parentId === null
          ? mainSets++ < limit
          : shown.has(set.parentId) && Boolean(expanded?.has(set.parentId));
      if (show) shown.add(set.id);
      return show;
    });
  }

  return found(nested, text).slice(0, limit);
};

// How many rows the limit is counted against: the main sets with nothing typed, or every row a
// search finds. More than the limit means there is more to show.
export const countSets = (nested: NestedSet[], typed: string): number => {
  const text = typed.trim().toLowerCase();
  return text ? found(nested, text).length : nested.filter((set) => set.parentId === null).length;
};

const found = (nested: NestedSet[], text: string): NestedSet[] => {
  const byId = new Map(nested.map((set) => [set.id, set]));
  const shown = new Set<string>();
  const matched = new Set<string>();
  for (const set of nested) {
    const underMatch = set.parentId !== null && matched.has(set.parentId);
    if (underMatch || set.label.toLowerCase().includes(text)) {
      matched.add(set.id);
      shown.add(set.id);
      for (let up = set.parentId; up !== null && !shown.has(up); up = byId.get(up)?.parentId ?? null) shown.add(up);
    }
  }
  return nested.filter((set) => shown.has(set.id));
};
