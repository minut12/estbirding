// src/features/finds/NicknameSheet.tsx
// P219: the name others see in the chat, asked before the first message. P219c: offers the first name from Elurikkus.
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { setBoardNickname } from '@/features/board/boardApi';
import { cn } from '@/lib/utils';
import { loadElurikkusObserver } from '@/lib/elurikkusObserver';
import { errorText, firstName } from './findText';
import { setNickname } from './findsApi';
import { useVisibleArea } from './useVisibleArea';

type NicknameSheetProps = {
  current: string | null;
  /** The name is needed for a mark, not for a message. */
  forMark?: boolean;
  /** P226: asked on Ideed ja vead. The same name, but in the app's own colours and open to Tase 1. */
  forBoard?: boolean;
  onClose: () => void;
  onSaved: (name: string) => void;
};

export function NicknameSheet({ current, forMark = false, forBoard = false, onClose, onSaved }: NicknameSheetProps) {
  const [suggested] = useState(() => (current ? '' : firstName(loadElurikkusObserver())));
  const [name, setName] = useState(current ?? suggested);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const sheet = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // The sheet stands on the keyboard, and the field stays in view when the rest has to scroll.
  useVisibleArea(({ height, covered }) => {
    if (!sheet.current) return;
    sheet.current.style.bottom = `${covered}px`;
    sheet.current.style.maxHeight = `${height}px`;
    if (covered > 0 && document.activeElement === input.current) input.current?.scrollIntoView({ block: 'center' });
  });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setProblem('');
    try {
      onSaved(await (forBoard ? setBoardNickname : setNickname)(name));
    } catch (err) {
      const taken = (err as { code?: string }).code === 'nickname_taken';
      setProblem(errorText(err) + (taken ? ` N\u00e4iteks ${name.trim().slice(0, 18)}2.` : ''));
      setSaving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <SheetContent ref={sheet} side="bottom" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()} className={cn('mx-auto max-w-2xl overflow-y-auto overscroll-contain rounded-t-[20px] px-5 pb-[calc(24px+env(safe-area-inset-bottom))]', !forBoard && 'finds-look')}>
        <form onSubmit={(e) => { void save(e); }} className="flex flex-col gap-3.5">
          <div>
            <SheetTitle className="text-left text-[21px] font-bold">{forBoard ? 'Sinu nimi' : 'Sinu nimi vestluses'}</SheetTitle>
            <SheetDescription className="mt-1.5 text-left text-[15px] leading-normal text-foreground/80">
              {forBoard
                ? <>Teised n&auml;evad seda nime sinu ideede, vigade ja kommentaaride juures. Sama nimi on ka harulduste leidude vestluses.</>
                : <>Teised n&auml;evad seda nime sinu s&otilde;numite ja m&auml;rgete juures.</>}{' '}
              {suggested
                ? <>V&otilde;tsime su eesnime Elurikkusest, soovi korral muuda seda. Sinu e&#8209;posti ja perekonnanime ei n&auml;e keegi.</>
                : <>Sinu e&#8209;posti ei n&auml;e keegi.</>}
            </SheetDescription>
          </div>
          <input
            ref={input}
            aria-label={forBoard ? 'Sinu nimi' : 'Nimi vestluses'}
            aria-invalid={!!problem}
            aria-describedby="nickname-problem"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            autoComplete="off"
            className="h-[50px] rounded-xl border border-input bg-card px-3.5 text-[17px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <p id="nickname-problem" role="alert" className="text-sm text-destructive empty:hidden">{problem}</p>
          <p className="text-sm leading-normal text-foreground/75">
            Ole viisakas. &Auml;ra avalda pesakohti ega kaitsealuste liikide asukohti. Sobimatust s&otilde;numist saab teatada.
            {!forBoard && <>S&otilde;numid ja pildid kustuvad, kui vestlus suletakse.</>}
          </p>
          <Button type="submit" className="h-[50px] rounded-xl text-[17px]" disabled={saving || name.trim().length < 2}>
            {current || forMark || forBoard ? 'Salvesta' : 'Salvesta ja kirjuta'}
          </Button>
          <Button type="button" variant="ghost" className="h-11 text-base" disabled={saving} onClick={onClose}>Loobu</Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
