import type { ListEntry, ListPriority } from '@/api/lists/types';
import type { TagTone } from '@/components/ui/Tag';

// Most wanted first, as the API sorts them.
export const LIST_PRIORITIES: ListPriority[] = ['high', 'medium', 'low'];

export const PRIORITY_INFO: Record<ListPriority, { label: string; tag: string; tone: TagTone }> = {
  high: { label: 'High', tag: 'High priority', tone: 'red' },
  medium: { label: 'Medium', tag: 'Medium priority', tone: 'amber' },
  low: { label: 'Low', tag: 'Low priority', tone: 'neutral' },
};

export type MoveWhere = 'top' | 'up' | 'down' | 'bottom';

export interface PlannedMove {
  // The whole list afterwards, worked out the way the API does it.
  order: number[];
  // What the API is told: the card the moved one goes straight before, or null for the end.
  beforeCardId: number | null;
}

// The cards on screen are often only some of the list: the ones not ticked off yet, or the ones
// "Find on this list" left. `groupOrder` is those cards in the order they were just put in.
//
// The moved card goes straight before the card that now follows it on screen. When it was
// dropped last, it goes straight after the card that is now above it. Either way the cards that
// are not on screen stay where they were, and the screen shows exactly what the API will save.
// Null when the card or the group is not on the list.
export const planMove = (allIds: number[], groupOrder: number[], cardId: number): PlannedMove | null => {
  const index = groupOrder.indexOf(cardId);
  if (index === -1 || !groupOrder.every((id) => allIds.includes(id))) return null;
  const rest = allIds.filter((id) => id !== cardId);

  let beforeCardId: number | null;
  if (index < groupOrder.length - 1) {
    beforeCardId = groupOrder[index + 1];
  } else if (index > 0) {
    beforeCardId = rest[rest.indexOf(groupOrder[index - 1]) + 1] ?? null;
  } else {
    // The only card on screen: it has nowhere to go.
    return null;
  }

  const order = [...rest];
  order.splice(beforeCardId === null ? order.length : order.indexOf(beforeCardId), 0, cardId);
  return { order, beforeCardId };
};

// The group's order after one menu move. Null when the card is already there or not in the group.
export const moveInGroup = (groupOrder: number[], cardId: number, where: MoveWhere): number[] | null => {
  const from = groupOrder.indexOf(cardId);
  if (from === -1) return null;
  const last = groupOrder.length - 1;
  const to = where === 'top' ? 0 : where === 'bottom' ? last : where === 'up' ? from - 1 : from + 1;
  if (to === from || to < 0 || to > last) return null;
  const next = groupOrder.filter((id) => id !== cardId);
  next.splice(to, 0, cardId);
  return next;
};

// The list in an order made on screen that the API has not confirmed yet. A card the order does
// not name (added in another tab since) goes to the end, where the API puts it too.
export const applyOrder = <T extends Pick<ListEntry, 'cardId'>>(entries: T[], order: number[] | null): T[] => {
  if (!order) return entries;
  const byId = new Map(entries.map((entry) => [entry.cardId, entry]));
  const named = order.map((id) => byId.get(id)).filter((entry): entry is T => Boolean(entry));
  const inOrder = new Set(order);
  return [...named, ...entries.filter((entry) => !inOrder.has(entry.cardId))];
};

export const sameOrder = (a: number[], b: number[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);
