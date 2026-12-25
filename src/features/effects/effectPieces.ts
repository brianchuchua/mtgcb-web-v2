import type { CollectionEffect } from '@/features/effects/effects';

export type Range = readonly [number, number];

// One kind of piece. An effect is a mix of these and the engine knows nothing else about it, so
// a new effect is only data (and a sprite). A negative fall rises.
export interface PieceKind {
  share: number;
  size: Range; // px across
  fall: Range; // px a second
  sway: number; // px a second, side to side
  drift: number; // px a second, to the right
  opacity: Range;
  // Drawn once at the largest size and then copied. Without one the piece is a plain dot.
  sprite?: (ctx: CanvasRenderingContext2D, radius: number) => void;
}

const SNOW_COLOR = '#ecf4ff';

// Six arms with two pairs of branches each.
const drawFlake = (ctx: CanvasRenderingContext2D, radius: number) => {
  const branches = [
    [0.4, 0.64, 0.24],
    [0.66, 0.84, 0.17],
  ];
  ctx.strokeStyle = SNOW_COLOR;
  ctx.lineWidth = Math.max(1, radius * 0.12);
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius * 0.9);
    for (const [inner, outer, width] of branches) {
      ctx.moveTo(radius * width, -radius * outer);
      ctx.lineTo(0, -radius * inner);
      ctx.lineTo(-radius * width, -radius * outer);
    }
    ctx.stroke();
  }
};

const dots = (share: number): PieceKind => ({
  share,
  size: [1.8, 6],
  fall: [20, 75],
  sway: 14,
  drift: 6,
  opacity: [0.35, 0.8],
});

const flakes = (share: number): PieceKind => ({
  share,
  size: [14, 24],
  fall: [26, 52],
  sway: 14,
  drift: 6,
  opacity: [0.6, 0.85],
  sprite: drawFlake,
});

const SNOW = {
  soft: [dots(1)],
  mixed: [dots(0.82), flakes(0.18)],
  flakes: [flakes(1)],
};

// Only flakes looks fuller than dots do, so it takes fewer for the same amount.
const FLAKES_ONLY_DENSITY = 0.5;

export interface EffectLook {
  kinds: PieceKind[];
  color: string;
  density: number;
}

export const lookFor = (effect: CollectionEffect): EffectLook => ({
  kinds: SNOW[effect.style],
  color: SNOW_COLOR,
  density: effect.style === 'flakes' ? FLAKES_ONLY_DENSITY : 1,
});
