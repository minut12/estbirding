// src/features/board/Confirm.tsx
// P226f: the question before something that can't be undone or that hits another person.
import { useRef } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { T } from './boardText';

export type Question = { readonly title: string; readonly text: string; readonly button: string; readonly run: () => void };

export function Confirm({ question: asked, onClose }: { question: Question | null; onClose: () => void }) {
  const last = useRef(asked); // the text stays while the dialog fades out
  if (asked) last.current = asked;
  const question = last.current;
  return (
    <AlertDialog open={!!asked} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialogContent className="max-w-[340px] rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{question?.title}</AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">{question?.text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11">{T.cancel}</AlertDialogCancel>
          <AlertDialogAction className="min-h-11" onClick={() => question?.run()}>{question?.button}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
