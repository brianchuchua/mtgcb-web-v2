// The effects an owner can put on their collection, as saved on the account. A new one needs its
// options here, its pieces in effectPieces.ts, and its object in the API's collectionEffects.ts.
export const SNOW_STYLES = ['soft', 'mixed', 'flakes'] as const;
export const EFFECT_AMOUNTS = ['light', 'medium', 'heavy'] as const;
// Whether it falls in front of the cards or behind them. The page calls 'under' "Below cards".
export const EFFECT_LAYERS = ['above', 'under'] as const;

export type SnowStyle = (typeof SNOW_STYLES)[number];
export type EffectAmount = (typeof EFFECT_AMOUNTS)[number];
export type EffectLayer = (typeof EFFECT_LAYERS)[number];

export interface CollectionEffect {
  id: 'snow';
  style: SnowStyle;
  amount: EffectAmount;
  layer: EffectLayer;
}

export const DEFAULT_SNOW: CollectionEffect = { id: 'snow', style: 'mixed', amount: 'medium', layer: 'above' };

// How many pieces a 1440 x 900 screen gets. Other sizes get their share by area, so a phone has
// fewer and looks the same.
const REFERENCE_AREA = 1440 * 900;
const PIECES_PER_REFERENCE: Record<EffectAmount, number> = { light: 40, medium: 90, heavy: 180 };
// A very large screen stops here: the cost grows with the pieces and the pixels.
export const MAX_PIECES = 400;

export const pieceCount = (amount: EffectAmount, width: number, height: number): number =>
  Math.min(MAX_PIECES, Math.round((PIECES_PER_REFERENCE[amount] * width * height) / REFERENCE_AREA));
