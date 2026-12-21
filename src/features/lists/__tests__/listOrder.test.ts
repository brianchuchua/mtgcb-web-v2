import { applyOrder, moveInGroup, planMove, sameOrder } from '@/features/lists/listOrder';

// What the API does with a move: take the card out, put it back before the other one (or last).
const apiMove = (all: number[], cardId: number, beforeCardId: number | null): number[] => {
  const next = all.filter((id) => id !== cardId);
  next.splice(beforeCardId === null ? next.length : next.indexOf(beforeCardId), 0, cardId);
  return next;
};

describe('planMove', () => {
  it('moves a card when the group is the whole list', () => {
    expect(planMove([1, 2, 3, 4], [4, 1, 2, 3], 4)).toEqual({ order: [4, 1, 2, 3], beforeCardId: 1 });
    expect(planMove([1, 2, 3, 4], [1, 3, 2, 4], 3)).toEqual({ order: [1, 3, 2, 4], beforeCardId: 2 });
    expect(planMove([1, 2, 3, 4], [2, 3, 4, 1], 1)).toEqual({ order: [2, 3, 4, 1], beforeCardId: null });
  });

  it('leaves the cards that are not on screen where they were', () => {
    // 2 and 4 are ticked off and shown in their own table.
    expect(planMove([1, 2, 3, 4, 5, 6], [6, 1, 3, 5], 6)).toEqual({ order: [6, 1, 2, 3, 4, 5], beforeCardId: 1 });
    // Dropped last on screen: straight after the card above it, not at the end of the whole list.
    expect(planMove([1, 2, 3, 4, 5, 6], [3, 5, 1], 1)).toEqual({ order: [2, 3, 4, 5, 1, 6], beforeCardId: 6 });
    expect(planMove([1, 2, 3, 4, 5], [3, 5, 1], 1)).toEqual({ order: [2, 3, 4, 5, 1], beforeCardId: null });
  });

  it('always shows what the API will save, for every card, place and group', () => {
    const all = [1, 2, 3, 4, 5, 6, 7];
    const groups = [all, [1, 3, 5, 7], [2, 4, 6], [6, 7], [1, 7], [3, 4, 5]];
    for (const group of groups) {
      for (const cardId of group) {
        for (let to = 0; to < group.length; to += 1) {
          const groupOrder = group.filter((id) => id !== cardId);
          groupOrder.splice(to, 0, cardId);
          const plan = planMove(all, groupOrder, cardId);
          expect(plan).not.toBeNull();
          if (!plan) continue;
          // The screen and the API agree.
          expect(plan.order).toEqual(apiMove(all, cardId, plan.beforeCardId));
          // The cards on screen are in the order they were dropped in.
          expect(plan.order.filter((id) => group.includes(id))).toEqual(groupOrder);
          // The cards not on screen kept their order, and nothing was lost.
          expect(plan.order.filter((id) => !group.includes(id))).toEqual(all.filter((id) => !group.includes(id)));
          expect([...plan.order].sort()).toEqual(all);
        }
      }
    }
  });

  it('is null for a card that is not in the group, a group that is not on the list, and a lone card', () => {
    expect(planMove([1, 2, 3], [1, 2], 3)).toBeNull();
    expect(planMove([1, 2, 3], [9, 1], 1)).toBeNull();
    expect(planMove([1, 2, 3], [2], 2)).toBeNull();
    expect(planMove([], [], 1)).toBeNull();
  });
});

describe('moveInGroup', () => {
  const group = [1, 2, 3, 4];

  it('moves a card one place, or all the way', () => {
    expect(moveInGroup(group, 3, 'up')).toEqual([1, 3, 2, 4]);
    expect(moveInGroup(group, 3, 'down')).toEqual([1, 2, 4, 3]);
    expect(moveInGroup(group, 3, 'top')).toEqual([3, 1, 2, 4]);
    expect(moveInGroup(group, 2, 'bottom')).toEqual([1, 3, 4, 2]);
  });

  it('is null when the card is already there', () => {
    expect(moveInGroup(group, 1, 'up')).toBeNull();
    expect(moveInGroup(group, 1, 'top')).toBeNull();
    expect(moveInGroup(group, 4, 'down')).toBeNull();
    expect(moveInGroup(group, 4, 'bottom')).toBeNull();
    expect(moveInGroup([7], 7, 'down')).toBeNull();
  });

  it('is null for a card that is not in the group', () => {
    expect(moveInGroup(group, 9, 'up')).toBeNull();
  });

  it('does not change the group it was given', () => {
    moveInGroup(group, 3, 'top');
    expect(group).toEqual([1, 2, 3, 4]);
  });
});

describe('applyOrder', () => {
  const entries = [{ cardId: 1 }, { cardId: 2 }, { cardId: 3 }];

  it('is the list as given when nothing is waiting', () => {
    expect(applyOrder(entries, null)).toBe(entries);
  });

  it('puts the cards in the order named', () => {
    expect(applyOrder(entries, [3, 1, 2]).map((entry) => entry.cardId)).toEqual([3, 1, 2]);
  });

  it('puts a card the order does not name at the end, and skips one that has gone', () => {
    expect(applyOrder(entries, [3, 9, 1]).map((entry) => entry.cardId)).toEqual([3, 1, 2]);
  });
});

describe('sameOrder', () => {
  it('compares place by place', () => {
    expect(sameOrder([1, 2, 3], [1, 2, 3])).toBe(true);
    expect(sameOrder([1, 2, 3], [1, 3, 2])).toBe(false);
    expect(sameOrder([1, 2], [1, 2, 3])).toBe(false);
  });
});
