'use client';

import { useEffect, useRef } from 'react';
import type { CollectionEffect } from '@/features/effects/effects';

// The engine is only downloaded once something is about to be drawn.
export const EffectCanvas = ({ effect, still = false, style, testId }: EffectCanvasProps) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { id, style: look, amount, layer } = effect;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let isGone = false;
    import('@/features/effects/engine')
      .then(({ startEffect }) => {
        if (isGone || !ref.current) return;
        stop = startEffect(ref.current, { id, style: look, amount, layer }, { still });
      })
      // A decoration that did not download is not worth an error.
      .catch(() => {});
    return () => {
      isGone = true;
      stop?.();
    };
    // The layer is only where the canvas sits, so changing it does not start the snow over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, look, amount, still]);

  // A new canvas for each look, so the old one's last frame never shows.
  return (
    <canvas
      key={`${id}-${look}-${amount}`}
      ref={ref}
      aria-hidden="true"
      data-testid={testId}
      style={{ display: 'block', width: '100%', height: '100%', pointerEvents: 'none', ...style }}
    />
  );
};

interface EffectCanvasProps {
  effect: CollectionEffect;
  still?: boolean;
  style?: React.CSSProperties;
  testId?: string;
}
