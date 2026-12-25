'use client';

import AcUnitIcon from '@mui/icons-material/AcUnit';
import { IconButton, Tooltip } from '@mui/material';
import { useGetCollectionEffectQuery } from '@/api/effects/effectsApi';
import { setEffectsOn, useEffectsOn } from '@/features/effects/effectsSwitch';

// Turns effects off, or back on, in this browser. Only there on a collection that has one.
export const EffectSwitchButton = ({ userId }: EffectSwitchButtonProps) => {
  const isOn = useEffectsOn();
  const { data } = useGetCollectionEffectQuery(userId);
  if (!data?.data?.effect) return null;

  const label = isOn ? 'Turn off effects' : 'Turn on effects';
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        onClick={() => setEffectsOn(!isOn)}
        data-testid="effect-switch"
        // Narrower on a phone: at full width the paging bar was 8px wider than a 360px screen.
        sx={{ px: { xs: 0.25, sm: 0.625 }, mx: { xs: -0.25, sm: 0 } }}
      >
        <AcUnitIcon color={isOn ? 'primary' : 'action'} />
      </IconButton>
    </Tooltip>
  );
};

interface EffectSwitchButtonProps {
  userId: number;
}
