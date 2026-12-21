import { useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';

// Phone width, where a list's table is drawn as stacked rows (2026-12-18).
export const useIsPhone = (): boolean => useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'));
