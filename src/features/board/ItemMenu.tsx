// src/features/board/ItemMenu.tsx
// P226e/P226f: report something written by others, or delete your own. Admins delete anything, and block the author of a comment.
import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { blockAuthor, isAdminView, remove, report, unblockAuthor, type BoardComment, type BoardDetail } from './boardApi';
import { ASK_COMMENT, FORM, T } from './boardText';
import { Confirm, type Question } from './Confirm';
import { useAct } from './useBoard';

type ItemMenuProps = {
  item: BoardDetail;
  comment?: BoardComment;
  /** An item that was merged into this one. Admins only. */
  merged?: BoardDetail['merged'][number];
  onDeleted?: () => void;
  className?: string;
};

export function ItemMenu({ item, comment, merged, onDeleted, className }: ItemMenuProps) {
  const act = useAct(item.id);
  const [question, setQuestion] = useState<Question | null>(null);
  const admin = isAdminView(item);
  const what = comment ?? item;
  const of = comment ? comment.name ?? T.noName : merged?.title;
  const words = FORM[item.kind];

  const askDelete = () => setQuestion({
    title: comment ? ASK_COMMENT : words.ask,
    text: comment ? T.noUndo : merged ? `\u201e${merged.title}\u201c. ${T.noUndo}` : [words.gone, admin && item.merged.length > 0 && T.comesBack, T.noUndo].filter(Boolean).join(' '),
    button: T.delete,
    run: () => { void act(() => remove(merged?.id ?? item.id, comment?.id ?? null), T.deleted, onDeleted); },
  });
  const askBlock = (id: number) => setQuestion({ title: T.blockAsk, text: `${of}. ${T.blockLine}.`, button: T.blockDo, run: () => { void act(() => blockAuthor(item.id, id), T.blockDone); } });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={of ? `${T.options}, ${of}` : T.options} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/75 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', className)}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {what.mine || admin
            ? <DropdownMenuItem className="min-h-11" onSelect={askDelete}>{T.delete}</DropdownMenuItem>
            : <DropdownMenuItem className="min-h-11" disabled={what.reported} onSelect={() => { void act(() => report(item.id, comment?.id ?? null), T.reportDone); }}>{what.reported ? T.reported : T.report}</DropdownMenuItem>}
          {admin && comment?.name && !comment.mine && !comment.admin && (comment.blocked
            ? <DropdownMenuItem className="min-h-11" onSelect={() => { void act(() => unblockAuthor(comment.name ?? ''), T.unblockDone); }}>{T.unblock}</DropdownMenuItem>
            : <DropdownMenuItem className="min-h-11" onSelect={() => askBlock(comment.id)}>{T.block}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      <Confirm question={question} onClose={() => setQuestion(null)} />
    </>
  );
}
