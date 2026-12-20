// src/features/auth/PremiumLockSheet.tsx
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';

type PremiumLockSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  body: ReactNode;
};

export function PremiumLockSheet({ open, onOpenChange, title, body }: PremiumLockSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl max-w-2xl mx-auto">
        <SheetHeader className="text-left">
          <div className="w-10 h-10 rounded-xl grid place-items-center bg-amber-100 text-amber-700 mb-2">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{body}</SheetDescription>
        </SheetHeader>
        <Button className="w-full mt-4 min-h-11" onClick={() => onOpenChange(false)}>Sain aru</Button>
      </SheetContent>
    </Sheet>
  );
}
