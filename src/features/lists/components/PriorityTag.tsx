'use client';

import { Check as CheckIcon } from '@mui/icons-material';
import { ButtonBase, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import type { ListPriority } from '@/api/lists/types';
import { Tag } from '@/components/ui/Tag';
import { LIST_PRIORITIES, PRIORITY_INFO } from '@/features/lists/listOrder';

interface PriorityTagProps {
  priority: ListPriority | null | undefined;
  cardName: string;
  // Owner only: opens the menu to change it.
  onClick?: (anchor: HTMLElement) => void;
}

// How much a card is wanted. Nothing is drawn for a card with no priority.
export const PriorityTag = ({ priority, cardName, onClick }: PriorityTagProps) => {
  if (!priority) return null;
  const info = PRIORITY_INFO[priority];
  const tag = (
    <Tag tone={info.tone} soft data-testid="list-entry-priority" data-priority={priority}>
      {info.tag}
    </Tag>
  );
  if (!onClick) return tag;
  return (
    <ButtonBase
      onClick={(event) => onClick(event.currentTarget)}
      aria-label={`${info.tag} for ${cardName}. Change`}
      sx={{ borderRadius: '6px', verticalAlign: 'middle' }}
      data-testid="list-entry-priority-button"
    >
      {tag}
    </ButtonBase>
  );
};

interface PriorityMenuProps {
  anchorEl: HTMLElement | null;
  current: ListPriority | null | undefined;
  onClose: () => void;
  onPick: (priority: ListPriority | null) => void;
}

export const PriorityMenu = ({ anchorEl, current, onClose, onPick }: PriorityMenuProps) => {
  const options: { value: ListPriority | null; label: string }[] = [
    ...LIST_PRIORITIES.map((value) => ({ value, label: PRIORITY_INFO[value].label })),
    { value: null, label: 'None' },
  ];
  const selected = current ?? null;

  return (
    <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose} data-testid="list-priority-menu">
      {options.map((option) => (
        <MenuItem
          key={option.value ?? 'none'}
          selected={option.value === selected}
          onClick={() => {
            if (option.value !== selected) onPick(option.value);
            onClose();
          }}
          data-testid={`list-priority-${option.value ?? 'none'}`}
        >
          <ListItemIcon>{option.value === selected ? <CheckIcon fontSize="small" /> : null}</ListItemIcon>
          <ListItemText>{option.label}</ListItemText>
        </MenuItem>
      ))}
    </Menu>
  );
};
