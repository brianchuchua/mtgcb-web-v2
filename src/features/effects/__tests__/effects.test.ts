import { lookFor } from '@/features/effects/effectPieces';
import { EFFECT_AMOUNTS, MAX_PIECES, SNOW_STYLES, pieceCount } from '@/features/effects/effects';
import { PACE_FRAMES, SLOW_FRAME_MS, createPaceWatch } from '@/features/effects/paceWatch';

describe('pieceCount', () => {
  it('goes by the area of the screen', () => {
    expect(EFFECT_AMOUNTS.map((amount) => pieceCount(amount, 1440, 900))).toEqual([40, 90, 180]);
    expect(pieceCount('medium', 390, 844)).toBe(23);
  });

  it('stops growing on a very large screen', () => {
    expect(pieceCount('heavy', 7680, 4320)).toBe(MAX_PIECES);
  });
});

describe('lookFor', () => {
  it.each(SNOW_STYLES)('gives %s pieces that add up to a whole', (style) => {
    const { kinds } = lookFor({ id: 'snow', style, amount: 'medium', layer: 'under' });
    expect(kinds.reduce((sum, kind) => sum + kind.share, 0)).toBeCloseTo(1);
  });
});

describe('createPaceWatch', () => {
  const run = (gaps: number[]) => {
    const isSlow = createPaceWatch();
    return gaps.map(isSlow).some(Boolean);
  };

  it('is content with frames that arrive on time', () => {
    expect(run(Array(PACE_FRAMES * 3).fill(33))).toBe(false);
  });

  it('forgives long gaps while most frames are on time', () => {
    const gaps = Array.from({ length: PACE_FRAMES }, (_, index) => (index % 3 === 0 ? 2000 : 33));
    expect(run(gaps)).toBe(false);
  });

  it('says so when most frames are late, but only after a full watch', () => {
    expect(run(Array(PACE_FRAMES - 1).fill(SLOW_FRAME_MS + 1))).toBe(false);
    expect(run(Array(PACE_FRAMES).fill(SLOW_FRAME_MS + 1))).toBe(true);
  });
});
