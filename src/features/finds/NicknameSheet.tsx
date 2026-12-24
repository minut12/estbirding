// src/features/finds/NicknameSheet.tsx
// P219: the name others see in the chat, asked before the first message.
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { errorText } from './findText';
import { setNickname } from './findsApi';

type NicknameSheetProps = {
  current: string | null;
  onClose: () => void;
  onSaved: (name: string) => void;
};

export function NicknameSheet({ current, onClose, onSaved }: NicknameSheetProps) {
  const [name, setName] = useState(current ?? '');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setProblem('');
    try {
      onSaved(await setNickname(name));
    } catch (err) {
      setProblem(errorText(err));
      setSaving(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" className="finds-look mx-auto max-w-2xl rounded-t-[20px] px-5 pb-[calc(24px+env(safe-area-inset-bottom))]">
        <form onSubmit={(e) => { void save(e); }} className="flex flex-col gap-3.5">
          <div>
            <SheetTitle className="text-left text-[21px] font-bold">Vali h&uuml;&uuml;dnimi</SheetTitle>
            <SheetDescription className="mt-1.5 text-left text-[15px] leading-normal text-foreground/80">
              Seda n&auml;evad teised sinu s&otilde;numite juures. Sinu e&#8209;posti ja Elurikkuse nime ei n&auml;e keegi.
            </SheetDescription>
          </div>
          <input
            aria-label={'H\u00fc\u00fcdnimi'}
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
            S&otilde;numid ja pildid kustuvad, kui vestlus suletakse.
          </p>
          <Button type="submit" className="h-[50px] rounded-xl text-[17px]" disabled={saving || name.trim().length < 2}>
            {current ? 'Salvesta' : 'Salvesta ja kirjuta'}
          </Button>
          <Button type="button" variant="ghost" className="h-11 text-base" onClick={onClose}>Loobu</Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
