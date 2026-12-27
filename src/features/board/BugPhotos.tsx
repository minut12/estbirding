// src/features/board/BugPhotos.tsx
// P226e: the pictures of a bug report. The database gives them only to its author and admins.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { photoLinks } from './boardApi';
import { T } from './boardText';

export function BugPhotos({ paths }: { paths: readonly string[] }) {
  const { data: links = [], isSuccess, isError, refetch } = useQuery({ queryKey: ['board-photos', paths], queryFn: () => photoLinks(paths), staleTime: 40 * 60_000, refetchInterval: 40 * 60_000 }); // a link lives one hour
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <ul className="mt-2.5 flex gap-2">
        {links.map((url, i) => (
          <li key={url}>
            <button type="button" aria-label={`${T.openPhoto} ${i + 1}`} onClick={() => setOpen(url)} className="block h-[104px] w-[78px] overflow-hidden rounded-lg bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <img src={url} alt="" className="h-full w-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {(isError || (isSuccess && links.length < paths.length)) && (
        <p role="alert" className="mt-1 text-sm">{T.photosFailed} <button type="button" onClick={() => { void refetch(); }} className="min-h-11 rounded px-1 font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{T.retry}</button></p>
      )}
      <Dialog open={!!open} onOpenChange={(on) => { if (!on) setOpen(null); }}>
        <DialogContent aria-describedby={undefined} className="flex h-[100dvh] w-screen max-w-none flex-col gap-0 rounded-none border-0 bg-[#0d1511] p-0 text-white sm:rounded-none [&>button:last-child]:hidden">
          <DialogTitle className="sr-only">{T.photoAlt}</DialogTitle>
          <div className="p-3 pt-[calc(12px+env(safe-area-inset-top))]">
            <DialogClose aria-label={T.closePhoto} className="grid h-11 w-11 place-items-center rounded-full bg-[#26352d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" /></DialogClose>
          </div>
          <div className="min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]">{open && <img src={open} alt={T.photoAlt} className="h-full w-full object-contain" />}</div>
        </DialogContent>
      </Dialog>
    </>
  );
}
