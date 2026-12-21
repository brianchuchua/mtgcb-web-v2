'use client';

import GiftIcon from '@mui/icons-material/CardGiftcard';
import LinkIcon from '@mui/icons-material/Link';
import LockIcon from '@mui/icons-material/LockOutlined';
import { Stack } from '@mui/material';
import type { ListSettings, ListType, ListVisibility } from '@/api/lists/types';
import { Tag, TagTone } from '@/components/ui/Tag';
import { LIST_TYPE_INFO, VISIBILITY_LABEL } from '@/features/lists/listText';

const TYPE_TONE: Record<ListType, TagTone> = {
  plain: 'neutral',
  wishlist: 'blue',
  trade: 'amber',
};

// A plain list has no label. Only the kinds that mean something say what they are.
export const ListTypeTag = ({ type }: { type: ListType }) =>
  type === 'plain' ? null : (
    <Tag tone={TYPE_TONE[type]} data-testid="list-type-tag">
      {LIST_TYPE_INFO[type].label}
    </Tag>
  );

// A gift list is always shared by link, so the two are said in one pill. Three pills in a row
// ("Wishlist", "Shared link", "Gift list") read awkwardly (Brian, 2026-12-20).
export const ListVisibilityTag = ({ visibility, isGift = false }: { visibility: ListVisibility; isGift?: boolean }) => {
  const icon = visibility === 'link' ? <LinkIcon /> : <LockIcon />;
  return (
    <Tag quiet icon={icon} data-testid="list-visibility-tag">
      {isGift && visibility === 'link' ? `${VISIBILITY_LABEL.link} as gift list` : VISIBILITY_LABEL[visibility]}
    </Tag>
  );
};

export const GiftListTag = () => (
  <Tag tone="green" icon={<GiftIcon />} data-testid="list-gift-tag">
    Gift list
  </Tag>
);

interface ListTagsProps {
  list: Pick<ListSettings, 'type' | 'visibility' | 'isGift'>;
  showVisibility?: boolean;
}

export const ListTags = ({ list, showVisibility = true }: ListTagsProps) => (
  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
    {/* A visitor's gift list says "Gift list" alone (Brian, 2026-12-20). */}
    {!(list.isGift && !showVisibility) && <ListTypeTag type={list.type} />}
    {showVisibility && <ListVisibilityTag visibility={list.visibility} isGift={list.isGift} />}
    {list.isGift && !(showVisibility && list.visibility === 'link') && <GiftListTag />}
  </Stack>
);
