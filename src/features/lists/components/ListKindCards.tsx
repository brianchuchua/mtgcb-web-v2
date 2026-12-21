'use client';

import { Box, Paper, Radio, Stack, Typography } from '@mui/material';
import type { ListType } from '@/api/lists/types';
import { LIST_TYPES, LIST_TYPE_INFO } from '@/features/lists/listText';

interface ListKindCardsProps {
  value: ListType;
  onChange: (type: ListType) => void;
  // Each card's test id is this plus the kind: "create-list-type" gives "create-list-type-plain".
  testIdPrefix: string;
}

// The three kinds of list as cards, each with its description. Create List and List settings
// both draw this, so a kind is described in the same words wherever it is chosen.
export const ListKindCards = ({ value, onChange, testIdPrefix }: ListKindCardsProps) => (
  <Box
    role="radiogroup"
    aria-label="List Type"
    sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.5, mb: 1 }}
  >
    {LIST_TYPES.map((option) => (
      <KindCard
        key={option}
        type={option}
        selected={value === option}
        onSelect={() => onChange(option)}
        testId={`${testIdPrefix}-${option}`}
      />
    ))}
  </Box>
);

interface KindCardProps {
  type: ListType;
  selected: boolean;
  onSelect: () => void;
  testId: string;
}

const KindCard = ({ type, selected, onSelect, testId }: KindCardProps) => {
  const info = LIST_TYPE_INFO[type];
  return (
    <Paper
      variant="outlined"
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      data-testid={testId}
      sx={{
        p: 1.5,
        cursor: 'pointer',
        borderColor: selected ? 'primary.main' : 'divider',
        borderWidth: 2,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="body1" fontWeight={600}>
          {info.label}
        </Typography>
        <Radio checked={selected} size="small" sx={{ p: 0 }} tabIndex={-1} />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, flex: 1 }}>
        {info.about}
      </Typography>
    </Paper>
  );
};
