'use client';

import { createPortal } from 'react-dom';
import { useGetCollectionEffectQuery } from '@/api/effects/effectsApi';
import { EffectCanvas } from '@/features/effects/EffectCanvas';
import type { EffectLayer } from '@/features/effects/effects';
import { useEffectsOn } from '@/features/effects/effectsSwitch';

// Under: behind everything on the page, so cards, filled buttons and panels cover it.
// Above: over the page and its cards, but still under the top bar, the side menu, menus and
// dialogs (1100 and up). It takes no clicks either way.
const LAYER_Z_INDEX: Record<EffectLayer, number> = { under: -1, above: 1000 };

// The effect an owner put on their collection, for everyone who visits it.
export const CollectionEffectLayer = ({ userId }: CollectionEffectLayerProps) => {
  const isOn = useEffectsOn();
  const { data } = useGetCollectionEffectQuery(userId);
  const effect = data?.data?.effect;

  if (!isOn || !effect) return null;
  // On the body: a parent with its own stacking would put it over that parent's background.
  return createPortal(
    <EffectCanvas
      effect={effect}
      style={{ position: 'fixed', inset: 0, zIndex: LAYER_Z_INDEX[effect.layer] }}
      testId="collection-effect"
    />,
    document.body,
  );
};

interface CollectionEffectLayerProps {
  userId: number;
}
