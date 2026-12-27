// src/features/board/ItemMenu.tsx
// P226e: report something written by others, or delete your own; an item, or one of its comments.
import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { remove, report, type BoardDetail } from './boardApi';
import { ASK_COMMENT, errorText, FORM, T } from './boardText';
import { useRefresh } from './useBoard';

const TOP = { position: 'top-center' } as const; // the comment box is at the bottom

type ItemMenuProps = {
  item: BoardDetail;
  comment?: BoardDetail['thread'][number];
  onDeleted?: () => void;
  className?: string;
};

export function ItemMenu({ item, comment, onDeleted, className }: ItemMenuProps) {
  const refresh = useRefresh();
  const [asking, setAsking] = useState(false);
  const what = comment ?? item;

  const act = async (job: () => Promise<unknown>, done: string, then?: () => void) => {
    try {
      if ((await job()) === false) throw new Error('nothing changed');
      toast.success(done, TOP);
      then?.();
      await refresh(item.id);
    } catch (e) {
      toast.error(errorText(e), TOP);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={comment ? `${T.options}, ${comment.name ?? T.noName}` : T.options} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/75 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', className)}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {what.mine
            ? <DropdownMenuItem className="min-h-11" onSelect={() => setAsking(true)}>{T.delete}</DropdownMenuItem>
            : <DropdownMenuItem className="min-h-11" disabled={what.reported} onSelect={() => { void act(() => report(item.id, comment?.id ?? null), T.reportDone); }}>{what.reported ? T.reported : T.report}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent className="max-w-[340px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{comment ? ASK_COMMENT : FORM[item.kind].ask}</AlertDialogTitle>
            <AlertDialogDescription>{comment ? T.noUndo : `${FORM[item.kind].gone} ${T.noUndo}`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">{T.cancel}</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => { void act(() => remove(item.id, comment?.id ?? null), T.deleted, onDeleted); }}>{T.delete}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
