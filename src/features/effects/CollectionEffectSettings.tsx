'use client';

import { Box, FormControl, InputLabel, MenuItem, Select, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useSnackbar } from 'notistack';
import { useRef, useState } from 'react';
import { useUpdateUserMutation } from '@/api/user/userApi';
import { EffectCanvas } from '@/features/effects/EffectCanvas';
import {
  CollectionEffect,
  DEFAULT_SNOW,
  EFFECT_AMOUNTS,
  EFFECT_LAYERS,
  EffectAmount,
  EffectLayer,
  SNOW_STYLES,
  SnowStyle,
} from '@/features/effects/effects';
import { useEffectsOn } from '@/features/effects/effectsSwitch';

const STYLE_LABEL: Record<SnowStyle, string> = { soft: 'Soft', mixed: 'Mixed', flakes: 'Flakes' };
const AMOUNT_LABEL: Record<EffectAmount, string> = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };
const LAYER_LABEL: Record<EffectLayer, string> = { above: 'Above cards', under: 'Below cards' };

// A patron's pick. It saves as it is changed: the page shows the pick at once and the saves go
// one after another, so the last one made is the one kept.
export const CollectionEffectSettings = ({ saved }: CollectionEffectSettingsProps) => {
  const [updateUser] = useUpdateUserMutation();
  const { enqueueSnackbar } = useSnackbar();
  const isOn = useEffectsOn();
  const [effect, setEffect] = useState(saved);
  const lastSaved = useRef(saved);
  const lastPick = useRef(saved);
  const saves = useRef<Promise<void>>(Promise.resolve());

  const pick = (next: CollectionEffect | null) => {
    setEffect(next);
    lastPick.current = next;
    saves.current = saves.current.then(async () => {
      if (lastPick.current !== next) return;
      try {
        await updateUser({ collectionEffect: next }).unwrap();
        lastSaved.current = next;
      } catch {
        if (lastPick.current === next) setEffect(lastSaved.current);
        enqueueSnackbar('Could not save your collection effect. Please try again later.', { variant: 'error' });
      }
    });
  };

  return (
    <Box
      sx={{ mt: 3, mb: 2, p: 2, backgroundColor: 'action.hover', borderRadius: 1 }}
      data-testid="collection-effect-settings"
    >
      <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 2 }}>
        Collection Effect
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Exclusive to anyone who&apos;s ever supported the site -- feel free to pick an effect for your collection.
        It&apos;s visible to all visitors if your collection is shared or public and they can turn it off if it annoys
        them.
      </Typography>

      <FormControl fullWidth>
        <InputLabel id="collection-effect-label">Effect</InputLabel>
        <Select
          labelId="collection-effect-label"
          label="Effect"
          value={effect?.id ?? 'none'}
          onChange={(event) => pick(event.target.value === 'snow' ? DEFAULT_SNOW : null)}
        >
          <MenuItem value="none">None</MenuItem>
          <MenuItem value="snow">Snow</MenuItem>
        </Select>
      </FormControl>

      {effect && (
        <>
          <Choice
            label="Style"
            value={effect.style}
            options={SNOW_STYLES}
            optionLabels={STYLE_LABEL}
            onPick={(style) => pick({ ...effect, style })}
          />
          <Choice
            label="Intensity"
            value={effect.amount}
            options={EFFECT_AMOUNTS}
            optionLabels={AMOUNT_LABEL}
            onPick={(amount) => pick({ ...effect, amount })}
          />
          <Choice
            label="Position"
            value={effect.layer}
            options={EFFECT_LAYERS}
            optionLabels={LAYER_LABEL}
            onPick={(layer) => pick({ ...effect, layer })}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>
            Preview
          </Typography>
          <PreviewBox>
            {PREVIEW_CARDS.map((card) => (
              <PreviewCard key={card} />
            ))}
            <EffectCanvas
              effect={effect}
              still={!isOn}
              style={{ position: 'absolute', inset: 0, zIndex: effect.layer === 'above' ? 2 : 0 }}
              testId="collection-effect-preview"
            />
          </PreviewBox>
        </>
      )}
    </Box>
  );
};

// Blank cards, so the preview shows what above and below mean.
const PREVIEW_CARDS = [1, 2, 3];

const PreviewBox = styled(Box)(({ theme }) => ({
  position: 'relative',
  isolation: 'isolate',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-evenly',
  height: 220,
  overflow: 'hidden',
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.palette.background.default,
}));

const PreviewCard = styled(Box)(({ theme }) => ({
  zIndex: 1,
  height: 140,
  aspectRatio: '5 / 7',
  borderRadius: 6,
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.grey[800],
}));

interface CollectionEffectSettingsProps {
  saved: CollectionEffect | null;
}

const Choice = <T extends string>({ label, value, options, optionLabels, onPick }: ChoiceProps<T>) => (
  <Box sx={{ mt: 2 }}>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
      {label}
    </Typography>
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      aria-label={label}
      value={value}
      // Clicking the one already on gives null, which is not a pick.
      onChange={(_, next: T | null) => next && onPick(next)}
    >
      {options.map((option) => (
        <ToggleButton key={option} value={option} sx={{ px: 2, textTransform: 'none' }}>
          {optionLabels[option]}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  </Box>
);

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  optionLabels: Record<T, string>;
  onPick: (option: T) => void;
}
