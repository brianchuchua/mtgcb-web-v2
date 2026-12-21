/**
 * @jest-environment jsdom
 */
import type { CardListMembership } from '@/api/lists/types';
import {
  LAST_LIST_KEY,
  LAST_LIST_KIND_KEY,
  forgetLastList,
  parseLastList,
  parseLastListKind,
  preselectedListId,
  readLastListKind,
  reconcileLastList,
  rememberLastList,
  rememberLastListKind,
  renameLastList,
} from '@/features/lists/lastList';

const membership = (listId: number): CardListMembership => ({
  listId,
  listName: `List ${listId}`,
  listType: 'wishlist',
  quantityReg: 1,
  quantityFoil: 0,
  addedAt: '2026-11-20 10:00:00.000',
});

const stored = () => parseLastList(window.localStorage.getItem(LAST_LIST_KEY));

describe('parseLastList', () => {
  it('reads a stored list', () => {
    expect(parseLastList('{"userId":7,"id":12,"name":"Wants"}')).toEqual({ userId: 7, id: 12, name: 'Wants' });
  });

  it('drops anything extra that was stored with it', () => {
    expect(parseLastList('{"userId":7,"id":12,"name":"Wants","admin":true}')).toEqual({
      userId: 7,
      id: 12,
      name: 'Wants',
    });
  });

  it.each([
    ['nothing', null],
    ['an empty string', ''],
    ['not JSON', '{oops'],
    ['JSON null', 'null'],
    ['a string id', '{"userId":7,"id":"12","name":"Wants"}'],
    ['a zero id', '{"userId":7,"id":0,"name":"Wants"}'],
    ['a negative user', '{"userId":-1,"id":12,"name":"Wants"}'],
    ['a fractional id', '{"userId":7,"id":1.5,"name":"Wants"}'],
    ['no name', '{"userId":7,"id":12}'],
    ['an empty name', '{"userId":7,"id":12,"name":""}'],
    ['an array', '[7,12,"Wants"]'],
  ])('gives null for %s', (_label, raw) => {
    expect(parseLastList(raw)).toBeNull();
  });
});

describe('parseLastListKind', () => {
  it.each(['plain', 'wishlist', 'trade'])('accepts %s', (kind) => {
    expect(parseLastListKind(kind)).toBe(kind);
  });

  it.each([null, undefined, '', 'gift', 'WISHLIST'])('gives null for %p', (kind) => {
    expect(parseLastListKind(kind)).toBeNull();
  });
});

describe('preselectedListId', () => {
  const lists = [{ id: 3 }, { id: 12 }, { id: 20 }];

  it('picks the last list used when it is still there', () => {
    expect(preselectedListId(lists, { userId: 7, id: 12, name: 'Wants' })).toBe(12);
  });

  it('picks nothing when the last list is gone and there are several', () => {
    expect(preselectedListId(lists, { userId: 7, id: 99, name: 'Gone' })).toBeNull();
    expect(preselectedListId(lists, null)).toBeNull();
  });

  it('picks the only list there is', () => {
    expect(preselectedListId([{ id: 3 }], null)).toBe(3);
    expect(preselectedListId([{ id: 3 }], { userId: 7, id: 99, name: 'Gone' })).toBe(3);
  });

  it('picks nothing when there are no lists', () => {
    expect(preselectedListId([], null)).toBeNull();
  });
});

describe('the remembered list', () => {
  beforeEach(() => window.localStorage.clear());

  it('is stored and read back', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    expect(stored()).toEqual({ userId: 7, id: 12, name: 'Wants' });
  });

  it('stores only the three fields, whatever else the list carries', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants', shareToken: 'secret' } as never);
    expect(window.localStorage.getItem(LAST_LIST_KEY)).not.toContain('secret');
  });

  it('is replaced by the next one', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    rememberLastList({ id: 13, userId: 7, name: 'Trades' });
    expect(stored()?.id).toBe(13);
  });

  it('tells listeners when it changes', () => {
    const heard = jest.fn();
    window.addEventListener('mtgcb-last-list-change', heard);
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    forgetLastList();
    window.removeEventListener('mtgcb-last-list-change', heard);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('is forgotten on request', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    forgetLastList();
    expect(stored()).toBeNull();
  });

  it('is only forgotten for its own id when one is given', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    forgetLastList(99);
    expect(stored()?.id).toBe(12);
    forgetLastList(12);
    expect(stored()).toBeNull();
  });

  it('follows a rename of that list and ignores a rename of another', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    renameLastList(99, 'Other');
    expect(stored()?.name).toBe('Wants');
    renameLastList(12, 'Wants 2027');
    expect(stored()).toEqual({ userId: 7, id: 12, name: 'Wants 2027' });
  });

  it('keeps the old name when the new one is empty', () => {
    rememberLastList({ id: 12, userId: 7, name: 'Wants' });
    renameLastList(12, '');
    expect(stored()?.name).toBe('Wants');
  });

  describe('checked against the lists the API returned', () => {
    it('is dropped when the list no longer exists', () => {
      rememberLastList({ id: 12, userId: 7, name: 'Wants' });
      reconcileLastList(7, [{ id: 3, name: 'Other' }]);
      expect(stored()).toBeNull();
    });

    it('takes the current name', () => {
      rememberLastList({ id: 12, userId: 7, name: 'Wants' });
      reconcileLastList(7, [{ id: 12, name: 'Renamed' }]);
      expect(stored()?.name).toBe('Renamed');
    });

    it('is left alone when nothing changed', () => {
      rememberLastList({ id: 12, userId: 7, name: 'Wants' });
      const heard = jest.fn();
      window.addEventListener('mtgcb-last-list-change', heard);
      reconcileLastList(7, [{ id: 12, name: 'Wants' }]);
      window.removeEventListener('mtgcb-last-list-change', heard);
      expect(heard).not.toHaveBeenCalled();
      expect(stored()?.id).toBe(12);
    });

    it('is left alone when it belongs to another account on this browser', () => {
      rememberLastList({ id: 12, userId: 7, name: 'Wants' });
      reconcileLastList(8, [{ id: 3, name: 'Theirs' }]);
      expect(stored()?.id).toBe(12);
    });

    it('is left alone when nobody is logged in', () => {
      rememberLastList({ id: 12, userId: 7, name: 'Wants' });
      reconcileLastList(undefined, []);
      expect(stored()?.id).toBe(12);
    });
  });

  it('survives storage that throws', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => rememberLastList({ id: 12, userId: 7, name: 'Wants' })).not.toThrow();
    expect(() => forgetLastList()).not.toThrow();
    expect(readLastListKind()).toBeNull();
    setItem.mockRestore();
    getItem.mockRestore();
  });
});

describe('the remembered kind', () => {
  beforeEach(() => window.localStorage.clear());

  it('is null until a list has been made', () => {
    expect(readLastListKind()).toBeNull();
  });

  it('is the kind of the list made last', () => {
    rememberLastListKind('wishlist');
    expect(readLastListKind()).toBe('wishlist');
    rememberLastListKind('trade');
    expect(readLastListKind()).toBe('trade');
  });

  it('ignores a value that is not a kind', () => {
    window.localStorage.setItem(LAST_LIST_KIND_KEY, 'gift');
    expect(readLastListKind()).toBeNull();
  });
});
