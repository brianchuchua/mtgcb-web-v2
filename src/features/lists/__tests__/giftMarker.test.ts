import {
  GIFT_MARKER_ID_PATTERN,
  GIFT_MARKER_KEY,
  GIFT_MARKER_SECRET_PATTERN,
  giftMarkerForMarking,
  newGiftMarker,
  parseGiftMarker,
  readGiftMarker,
} from '@/features/lists/giftMarker';

const good = { markerId: '0a'.repeat(16), markerSecret: 'f1'.repeat(32) };

describe('parseGiftMarker', () => {
  it('reads a stored marker', () => {
    expect(parseGiftMarker(JSON.stringify(good))).toEqual(good);
  });

  it('drops anything extra that was stored beside it', () => {
    expect(parseGiftMarker(JSON.stringify({ ...good, admin: true }))).toEqual(good);
  });

  it.each([
    ['nothing', null],
    ['an empty string', ''],
    ['text that is not JSON', '{nope'],
    ['JSON null', 'null'],
    ['a bare string', '"abc"'],
    ['a short id', JSON.stringify({ ...good, markerId: 'a'.repeat(31) })],
    ['an upper-case id', JSON.stringify({ ...good, markerId: 'A'.repeat(32) })],
    ['an id that is a number', JSON.stringify({ ...good, markerId: 5 })],
    ['a short secret', JSON.stringify({ ...good, markerSecret: 'b'.repeat(63) })],
    ['a secret with markup in it', JSON.stringify({ ...good, markerSecret: `${'b'.repeat(40)}<img src=x onerror=1>` })],
    ['a missing secret', JSON.stringify({ markerId: good.markerId })],
  ])('treats %s as no marker', (_label, raw) => {
    expect(parseGiftMarker(raw)).toBeNull();
  });
});

describe('newGiftMarker', () => {
  it('makes an id of 32 hex characters and a secret of 64', () => {
    const marker = newGiftMarker();
    expect(marker.markerId).toMatch(GIFT_MARKER_ID_PATTERN);
    expect(marker.markerSecret).toMatch(GIFT_MARKER_SECRET_PATTERN);
  });

  it('makes a different one every time', () => {
    const made = new Set(Array.from({ length: 20 }, () => JSON.stringify(newGiftMarker())));
    expect(made.size).toBe(20);
  });
});

describe('giftMarkerForMarking', () => {
  beforeEach(() => window.localStorage.clear());

  it('keeps one marker for the browser once it has been made', () => {
    const first = giftMarkerForMarking();
    expect(JSON.parse(window.localStorage.getItem(GIFT_MARKER_KEY) ?? '{}')).toEqual(first);
    expect(giftMarkerForMarking()).toEqual(first);
    expect(readGiftMarker()).toEqual(first);
  });

  it('uses the one already stored', () => {
    window.localStorage.setItem(GIFT_MARKER_KEY, JSON.stringify(good));
    expect(giftMarkerForMarking()).toEqual(good);
  });

  it('replaces a stored value that is not a marker', () => {
    window.localStorage.setItem(GIFT_MARKER_KEY, '{"markerId":"<script>","markerSecret":1}');
    const made = giftMarkerForMarking();
    expect(made.markerId).toMatch(GIFT_MARKER_ID_PATTERN);
    expect(parseGiftMarker(window.localStorage.getItem(GIFT_MARKER_KEY))).not.toBeNull();
  });

  it('tells the page when a marker is saved, so the list is read again with it', () => {
    const heard = jest.fn();
    window.addEventListener('mtgcb-gift-marker-change', heard);
    giftMarkerForMarking();
    expect(heard).toHaveBeenCalledTimes(1);
    // Already saved: nothing new to tell.
    giftMarkerForMarking();
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener('mtgcb-gift-marker-change', heard);
  });

  it('still hands out a marker when storage is blocked', () => {
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const first = giftMarkerForMarking();
    expect(first.markerId).toMatch(GIFT_MARKER_ID_PATTERN);
    // The same one for as long as the page is open, so a mark can be undone straight away.
    expect(giftMarkerForMarking()).toEqual(first);
    setItem.mockRestore();
    getItem.mockRestore();
  });
});
