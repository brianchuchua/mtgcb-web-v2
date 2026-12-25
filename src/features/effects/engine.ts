import { EffectLook, PieceKind, Range, lookFor } from '@/features/effects/effectPieces';
import { CollectionEffect, pieceCount } from '@/features/effects/effects';
import { createPaceWatch } from '@/features/effects/paceWatch';

// Draws an effect on a canvas. What it costs is pixels times frames, measured on 2026-12-24, so
// it draws one pixel per CSS pixel and 30 frames a second. Raising either costs far more than
// any change to the pieces does.
const FRAME_MS = 1000 / 30;
// The wait before asking for a frame, short of a full one so a 60 Hz screen lands on 30.
const REST_MS = FRAME_MS - 5;
// After a pause (a hidden tab, a busy page) the pieces carry on instead of jumping.
const MAX_STEP_SECONDS = 0.05;
const FULL_TURN = Math.PI * 2;
const DOT_SHADES = 3;

interface Piece {
  kind: PieceKind;
  x: number;
  y: number;
  size: number;
  fall: number;
  phase: number;
  opacity: number;
  shade: number;
  sprite: HTMLCanvasElement | null;
}

interface EffectOptions {
  // One frame that does not move.
  still?: boolean;
}

// Starts drawing and returns the function that stops it.
export const startEffect = (
  canvas: HTMLCanvasElement,
  effect: CollectionEffect,
  { still = false }: EffectOptions = {},
): (() => void) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const look = lookFor(effect);
  const sprites = new Map(look.kinds.map((kind) => [kind, drawSprite(kind)]));
  const isSlow = createPaceWatch();
  let pieces: Piece[] = [];
  let width = 0;
  let height = 0;
  let share = 1;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const stop = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    observer.disconnect();
  };

  const fit = () => {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    // A phone's address bar changes the height while scrolling. Shrinking for it would clear the
    // canvas for nothing, so only a new width or more height counts.
    if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight <= height)) return;
    pieces = pieces.filter((piece) => piece.x <= nextWidth && piece.y <= nextHeight);
    width = canvas.width = nextWidth;
    height = canvas.height = nextHeight;
    const wanted = Math.round(pieceCount(effect.amount, width, height) * look.density * share);
    pieces = pieces.slice(0, wanted);
    while (pieces.length < wanted) {
      pieces.push(createPiece(look, sprites, pieces.length / wanted, width, height));
    }
    draw(ctx, look, pieces, width, height);
  };

  const tick = (now: number) => {
    const gap = last ? now - last : FRAME_MS;
    last = now;
    if (isSlow(gap)) {
      // Half as many the first time, and none after that.
      if (share < 1) {
        ctx.clearRect(0, 0, width, height);
        stop();
        return;
      }
      share = 0.5;
      pieces = pieces.filter((_, index) => index % 2 === 0);
    }
    move(pieces, Math.min(gap / 1000, MAX_STEP_SECONDS), width, height);
    draw(ctx, look, pieces, width, height);
    rest();
  };

  // Browsers hold animation frames back in a hidden tab, so nothing is drawn there.
  const rest = () => {
    timer = setTimeout(() => {
      frame = requestAnimationFrame(tick);
    }, REST_MS);
  };

  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  fit();
  if (!still) rest();

  return stop;
};

const between = ([low, high]: Range): number => low + Math.random() * (high - low);

const createPiece = (
  look: EffectLook,
  sprites: Map<PieceKind, HTMLCanvasElement | null>,
  place: number,
  width: number,
  height: number,
): Piece => {
  const kind = kindAt(look.kinds, place);
  const opacity = between(kind.opacity);
  const [low, high] = kind.opacity;
  return {
    kind,
    x: Math.random() * width,
    y: Math.random() * height,
    size: between(kind.size),
    fall: between(kind.fall),
    phase: Math.random() * FULL_TURN,
    opacity,
    shade: Math.min(DOT_SHADES - 1, Math.floor(((opacity - low) / (high - low || 1)) * DOT_SHADES)),
    sprite: sprites.get(kind) ?? null,
  };
};

// Shares are of the whole: the first 82% are dots and the rest flakes, exactly.
const kindAt = (kinds: PieceKind[], place: number): PieceKind => {
  let end = 0;
  for (const kind of kinds) {
    end += kind.share;
    if (place < end) return kind;
  }
  return kinds[kinds.length - 1];
};

const drawSprite = (kind: PieceKind): HTMLCanvasElement | null => {
  if (!kind.sprite) return null;
  const size = Math.ceil(kind.size[1]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.translate(size / 2, size / 2);
  kind.sprite(ctx, size / 2);
  return canvas;
};

const move = (pieces: Piece[], seconds: number, width: number, height: number) => {
  for (const piece of pieces) {
    const { size, kind } = piece;
    piece.phase += seconds * 0.7;
    piece.x += (Math.sin(piece.phase) * kind.sway + kind.drift) * seconds;
    piece.y += piece.fall * seconds;
    if (piece.x > width + size) piece.x = -size;
    if (piece.x < -size) piece.x = width + size;
    if (piece.y > height + size) {
      piece.y = -size;
      piece.x = Math.random() * width;
    }
    if (piece.y < -size) {
      piece.y = height + size;
      piece.x = Math.random() * width;
    }
  }
};

const draw = (ctx: CanvasRenderingContext2D, look: EffectLook, pieces: Piece[], width: number, height: number) => {
  ctx.clearRect(0, 0, width, height);

  // Dots of one shade are filled together: three fills however many dots there are.
  ctx.fillStyle = look.color;
  for (let shade = 0; shade < DOT_SHADES; shade++) {
    ctx.beginPath();
    let opacity = 0;
    for (const piece of pieces) {
      if (piece.sprite || piece.shade !== shade) continue;
      const [low, high] = piece.kind.opacity;
      opacity = low + ((shade + 0.5) / DOT_SHADES) * (high - low);
      ctx.moveTo(piece.x + piece.size / 2, piece.y);
      ctx.arc(piece.x, piece.y, piece.size / 2, 0, FULL_TURN);
    }
    ctx.globalAlpha = opacity;
    ctx.fill();
  }

  for (const piece of pieces) {
    if (!piece.sprite) continue;
    ctx.globalAlpha = piece.opacity;
    ctx.drawImage(piece.sprite, piece.x - piece.size / 2, piece.y - piece.size / 2, piece.size, piece.size);
  }
  ctx.globalAlpha = 1;
};
