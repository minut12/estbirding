// src/features/board/StatusChip.tsx
import { cn } from '@/lib/utils';
import type { BoardItem, BoardStatus } from './boardApi';
import { statusText } from './boardText';

const GREY = 'border-transparent bg-[#e6ebe7] text-[#47544d] dark:bg-[#2f3934] dark:text-[#c3cdc7]';
const COLORS: Readonly<Record<BoardStatus, string>> = {
  new: 'border-[#a9b7ae] text-[#47544d] dark:border-[#56645c] dark:text-[#c3cdc7]',
  review: 'border-transparent bg-[#fbeecb] text-[#6a4700] dark:bg-[#3f3211] dark:text-[#f5d384]',
  planned: 'border-transparent bg-[#dfeaf8] text-[#1f4f86] dark:bg-[#1a344f] dark:text-[#abd1f7]',
  doing: 'border-transparent bg-[#e9e3f7] text-[#553a91] dark:bg-[#33294e] dark:text-[#d3c4f9]',
  done: 'border-transparent bg-primary text-primary-foreground',
  not_needed: GREY,
  declined: GREY,
};

export function StatusChip({ item, className }: { item: Pick<BoardItem, 'status' | 'kind'>; className?: string }) {
  return (
    <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-px text-[13px] font-semibold leading-5', COLORS[item.status], className)}>
      {statusText(item.status, item.kind)}
    </span>
  );
}
