'use client';

import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank';
import { Box, Paper, Radio, Stack, Typography } from '@mui/material';
import type { ListTracking, ListType } from '@/api/lists/types';
import { TRACKING_HELP, TRACKING_LABEL, trackingOptionsFor, trackingQuestion } from '@/features/lists/listText';

interface TrackingCardsProps {
  type: ListType;
  value: ListTracking;
  onChange: (tracking: ListTracking) => void;
  // Each card's test id is this plus the choice: "list-settings-tracking-ticks".
  testIdPrefix: string;
}

// How a card on the list comes to count as finished. One question in the kind's own word, and a
// card per answer with a sample row showing what the list will look like.
export const TrackingCards = ({ type, value, onChange, testIdPrefix }: TrackingCardsProps) => {
  const options = trackingOptionsFor(type);
  const question = trackingQuestion(type);
  // Only a wishlist chooses. A plain list and a trade list have one answer, so nothing is asked
  // and nothing is said: the kind's own card already describes it.
  if (options.length === 0) return null;
  return (
    <>
      <Typography variant="subtitle2" color="text.secondary" data-testid={`${testIdPrefix}-question`}>
        {question}
      </Typography>
      <Box
        role="radiogroup"
        aria-label={question}
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: `repeat(${options.length}, 1fr)` },
          gap: 1.5,
          mt: 1,
          mb: 1,
        }}
      >
        {options.map((option) => (
          <TrackingCard
            key={option}
            option={option}
            selected={value === option}
            onSelect={() => onChange(option)}
            testId={`${testIdPrefix}-${option}`}
          />
        ))}
      </Box>
    </>
  );
};

interface TrackingCardProps {
  option: Exclude<ListTracking, 'off'>;
  selected: boolean;
  onSelect: () => void;
  testId: string;
}

const TrackingCard = ({ option, selected, onSelect, testId }: TrackingCardProps) => (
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
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
      <Typography variant="body2" fontWeight={600}>
        {TRACKING_LABEL[option]}
      </Typography>
      <Radio checked={selected} size="small" sx={{ p: 0 }} tabIndex={-1} />
    </Stack>
    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5, mb: 1, flex: 1 }}>
      {TRACKING_HELP[option]}
    </Typography>
    <SampleRow option={option} testId={`${testId}-sample`} />
  </Paper>
);

// A made-up row, not a card on this list: it only shows the shape each answer gives.
const SampleRow = ({ option, testId }: { option: ListTracking; testId: string }) => (
  <Box
    aria-hidden
    data-testid={testId}
    sx={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 1,
      px: 1,
      minHeight: 32,
      borderRadius: 1,
      bgcolor: 'action.hover',
    }}
  >
    <Typography variant="caption" noWrap>
      Serra Angel
    </Typography>
    {option === 'collection' && (
      <Typography variant="caption" color="text.secondary" noWrap>
        2 of 4
      </Typography>
    )}
    {option === 'ticks' && <CheckBoxOutlineBlankIcon fontSize="small" sx={{ color: 'text.secondary' }} />}
  </Box>
);
