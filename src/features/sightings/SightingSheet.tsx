// src/features/sightings/SightingSheet.tsx
// P227e: "Lisa vaatlus lingist" on Linnuliigid, admins only: link, reading, form, list.
// A post that can not be read goes on with a screenshot, with pasted text or by hand.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, ImageIcon, Info, Link2, Loader2, Pencil, Text } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { preparePhoto } from '@/features/finds/photo';
import { useAvatars } from '@/features/finds/useBirdPictures';
import { cn } from '@/lib/utils';
import { emptyForm, formFromReading, formFromSighting, mergeForms, type FormState } from './sightingFormState';
import { checkLink, listSightings, readPost, SightingError, type Sighting } from './sightingsApi';
import { lineOf, T } from './sightingText';
import { BERRY, BIG, Bird, Field, FIELD, FOCUS } from './parts';
import { SightingForm } from './SightingForm';
import { SightingList } from './SightingList';

type Step =
  | { at: 'link' } | { at: 'text' } | { at: 'list' }
  | { at: 'reading'; from: 'link' | 'text' | 'screenshot' }
  | { at: 'refused'; login: boolean }
  | { at: 'existing'; id: string }
  | { at: 'form'; form: FormState; back: 'link' | 'list' };

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Tallinn' }).format(new Date());
/** Long screenshots must stay readable; the function takes 3.5 MB. */
const SHOT_SIZES = [[2400, 0.85], [2000, 0.7], [1600, 0.6]] as const;
const SHOT_BYTES = 3_000_000;
const STAGE_MS = 1_800;
const LOGIN = ['login', 'gone', 'empty'];

const dataAddress = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export default function SightingSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [step, setStep] = useState<Step>({ at: 'link' });
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const avatars = useAvatars();
  const list = useQuery({ queryKey: ['app-sightings'], queryFn: listSightings, enabled: open, staleTime: 60_000, placeholderData: keepPreviousData });
  const file = useRef<HTMLInputElement>(null);
  // An answer that comes after the sheet was closed or another way was chosen is not wanted any more.
  const run = useRef(0);
  const saving = useRef(false);
  /** The form that a screenshot is added to: as it was read, and as the admin has it now. */
  const shotFor = useRef<{ first: FormState; current: FormState } | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { if (sheet.current) sheet.current.scrollTop = 0; }, [step.at]);
  const go = (next: Step) => { run.current += 1; setProblem(''); setStep(next); };
  const setOpen = (next: boolean) => {
    if (!next && saving.current) return;
    if (!next) { go({ at: 'link' }); setLink(''); setText(''); }
    onOpenChange(next);
  };

  const fail = (e: unknown, form?: FormState) => {
    const code = e instanceof SightingError ? e.code : 'failed';
    const words = code === 'unknown_link' ? T.linkUnknown : code === 'forbidden' ? T.noAccess : code === 'bad_image' ? T.badShot : T.failed;
    if (form) { setStep({ at: 'form', form, back: 'link' }); toast.error(words); return; }
    setStep({ at: 'link' });
    setProblem(words);
  };
  const read = async (from: 'link' | 'text' | 'screenshot', shot?: File) => {
    const old = shot ? shotFor.current : null;
    go({ at: 'reading', from });
    const mine = run.current;
    try {
      let image: string | undefined;
      if (shot) {
        try { image = await dataAddress(await preparePhoto(shot, SHOT_SIZES, SHOT_BYTES)); } catch { throw new SightingError('bad_image'); }
      }
      const answer = await readPost({ url: link.trim(), text: from === 'text' ? text.trim() : undefined, image });
      if (run.current !== mine) return;
      if (answer.kind === 'form') {
        const form = formFromReading(answer.reading);
        setStep({ at: 'form', form: old ? mergeForms(old.first, old.current, form) : form, back: 'link' });
      }
      else if (answer.kind === 'existing') { void list.refetch(); setStep({ at: 'existing', id: answer.id }); }
      else setStep({ at: 'refused', login: LOGIN.includes(answer.reason) });
    } catch (e) {
      if (run.current === mine) fail(e, old?.current);
    }
  };
  /** Every sighting needs its link, also one that is read from a screenshot or typed by hand. */
  const withLink = (then: () => void) => { if (link.trim()) then(); else setProblem(T.linkFirst); };
  const byHand = async () => {
    const mine = run.current;
    try {
      const found = await checkLink(link.trim());
      if (run.current !== mine) return;
      if (found.id) { void list.refetch(); go({ at: 'existing', id: found.id }); } else go({ at: 'form', form: emptyForm(found.url), back: 'link' });
    } catch (e) {
      if (run.current === mine) fail(e);
    }
  };

  const edit = (s: Sighting, back: 'link' | 'list') => go({ at: 'form', form: formFromSighting(s), back });
  const saved = async (id: string, isNew: boolean) => {
    const back = step.at === 'form' ? step.back : 'link';
    void list.refetch().then(({ data }) => {
      const s = data?.find((x) => x.id === id);
      if (isNew && s) toast.success(T.saved, { action: { label: T.change, onClick: () => { edit(s, 'link'); onOpenChange(true); } } });
      else toast.success(isNew ? T.saved : T.savedEdit);
    });
    if (back === 'list') go({ at: 'list' }); else setOpen(false);
  };

  const onMap = list.data?.filter((s) => s.status === 'map').length ?? 0;
  const existing = step.at === 'existing' ? list.data?.find((s) => s.id === step.id) : undefined;
  const title = {
    link: T.title, text: T.textTitle, list: T.added, reading: step.at === 'reading' && step.from !== 'link' ? T.readingPlain : T.reading, refused: T.refused, existing: T.exists,
    form: step.at === 'form' && step.form.id ? T.edit : T.check,
  }[step.at];
  const hint = step.at === 'link' ? T.intro : step.at === 'text' ? T.textHint : step.at === 'refused' ? (step.login ? T.refusedLogin : T.refusedOther) : null;
  const pickShot = (form?: { first: FormState; current: FormState }) => withLink(() => { shotFor.current = form ?? null; file.current?.click(); });

  const keepOpen = (e: Event) => { if (step.at === 'form' || step.at === 'text') e.preventDefault(); };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        // The sheet itself gets the focus: a field would open the phone's keyboard, and the map would keep it otherwise.
        ref={sheet} side="bottom" onOpenAutoFocus={(e) => { e.preventDefault(); sheet.current?.focus(); }}
        // A tap beside the sheet must not throw away a form that is half filled in.
        onInteractOutside={keepOpen} onEscapeKeyDown={keepOpen}
        {...(hint ? {} : { 'aria-describedby': undefined })}
        className={cn(
          'mx-auto flex focus:outline-none max-h-[95dvh] w-full max-w-lg flex-col gap-0 overflow-y-auto overscroll-contain rounded-t-[20px] p-0',
          'min-[901px]:inset-0 min-[901px]:m-auto min-[901px]:h-fit min-[901px]:max-h-[90dvh] min-[901px]:rounded-2xl min-[901px]:border',
          step.at === 'form' && step.form.text && 'min-[901px]:max-w-[900px]',
        )}
      >
        <div className="px-5 pt-5">
          <SheetTitle className="pr-9 text-left text-[20px] font-bold leading-tight">{title}</SheetTitle>
          {hint && <SheetDescription className="mt-1.5 text-left text-[14px] text-foreground/75">{hint}</SheetDescription>}
        </div>
        <input ref={file} type="file" accept="image/*" aria-label={T.addShot} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read('screenshot', f); }} />

        {step.at === 'form' ? (
          <SightingForm
            key={step.form.id ?? step.form.link} initial={step.form} today={today()} avatars={avatars} onBusy={(busy) => { saving.current = busy; }} onSaved={(id, isNew) => { void saved(id, isNew); }}
            onExisting={(id) => { void list.refetch(); go({ at: 'existing', id }); }} onShot={step.form.id ? undefined : (current) => pickShot({ first: step.form, current })} onCancel={() => (step.back === 'list' ? go({ at: 'list' }) : setOpen(false))}
          />
        ) : (
          <div className="flex flex-col gap-4 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4">
            {step.at === 'link' && (
              <>
                <form onSubmit={(e) => { e.preventDefault(); withLink(() => { void read('link'); }); }} className="flex flex-col gap-4">
                  <Field id="sighting-link" label={T.link}>
                    <input id="sighting-link" type="url" inputMode="url" value={link} onChange={(e) => { setLink(e.target.value); setProblem(''); }} placeholder="https://www.facebook.com/..." autoComplete="off" className={cn(FIELD, FOCUS)} />
                  </Field>
                  <p role="alert" className="-mt-2 text-[14px] font-medium text-destructive empty:hidden">{problem}</p>
                  <Button type="submit" className={BIG}>{T.read}</Button>
                </form>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button type="button" variant="outline" onClick={() => pickShot()} className={cn(BIG, 'px-2 text-[14px]')}><ImageIcon aria-hidden="true" />{T.addShot}</Button>
                  <Button type="button" variant="outline" onClick={() => withLink(() => go({ at: 'text' }))} className={cn(BIG, 'px-2 text-[14px]')}><Text aria-hidden="true" />{T.pasteText}</Button>
                </div>
                <button type="button" onClick={() => go({ at: 'list' })} className={cn('mt-2 flex min-h-14 items-center justify-between border-t border-border text-[15px] font-semibold', FOCUS)}>
                  {T.added}
                  <span className="flex items-center gap-2 font-medium text-foreground/75">{list.data ? `${onMap} kaardil` : ''}<ChevronRight className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                </button>
              </>
            )}
            {step.at === 'text' && (
              <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void read('text'); }} className="flex flex-col gap-4">
                <Textarea aria-label={T.textLabel} value={text} onChange={(e) => setText(e.target.value)} rows={7} maxLength={10_000} className="bg-card text-[16px]" />
                <div className="flex gap-2.5">
                  <Button type="button" variant="outline" onClick={() => go({ at: 'link' })} className={BIG}>{T.back}</Button>
                  <Button type="submit" disabled={!text.trim()} className={cn(BIG, 'flex-1')}>{T.readText}</Button>
                </div>
              </form>
            )}
            {step.at === 'reading' && <Progress from={step.from} />}
            {step.at === 'refused' && (
              <div className="flex flex-col gap-3">
                <Way icon={<ImageIcon />} title={T.addShot} text={T.shotHint} first onClick={() => pickShot()} />
                <Way icon={<Text />} title={T.textTitle} text={T.textHint} onClick={() => go({ at: 'text' })} />
                <Way icon={<Pencil />} title={T.manual} text={T.manualHint} onClick={() => { void byHand(); }} />
              </div>
            )}
            {step.at === 'existing' && (
              <>
                {existing && (
                  <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3">
                    <span className="shrink-0 rounded-full border-2" style={{ borderColor: BERRY }}><Bird src={avatars[existing.name]} size={44} /></span>
                    <div><div className="text-[15px] font-semibold">{existing.name}</div><div className="text-[13px] text-foreground/75">{lineOf(existing)}</div></div>
                  </div>
                )}
                <Button type="button" onClick={() => (existing ? edit(existing, 'link') : go({ at: 'list' }))} className={BIG}>{T.openIt}</Button>
                <Button type="button" variant="outline" onClick={() => { setLink(''); go({ at: 'link' }); }} className={BIG}>{T.another}</Button>
              </>
            )}
            {step.at === 'list' && (
              <>
                {list.data
                  ? <SightingList sightings={list.data} avatars={avatars} onEdit={(s) => edit(s, 'list')} onChanged={() => list.refetch({ throwOnError: true })} />
                  : list.isError
                    ? <Button type="button" variant="outline" onClick={() => { void list.refetch(); }} className={BIG}>{T.retry}</Button>
                    : <p role="status" className="text-[15px]">{T.loading}</p>}
                <Button type="button" onClick={() => go({ at: 'link' })} className={BIG}><Link2 aria-hidden="true" />{T.title}</Button>
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Way({ icon, title, text, first = false, onClick }: { icon: ReactNode; title: string; text: string; first?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex min-h-[72px] w-full items-center gap-3.5 rounded-2xl border bg-card px-3.5 py-3 text-left', first ? 'border-2 border-primary' : 'border-input', FOCUS)}>
      <span aria-hidden="true" className="text-primary [&_svg]:h-6 [&_svg]:w-6">{icon}</span>
      <span className="min-w-0"><span className="block text-[15px] font-semibold">{title}</span><span className="mt-0.5 block text-[13px] leading-snug text-foreground/75">{text}</span></span>
    </button>
  );
}

function Progress({ from }: { from: 'link' | 'text' | 'screenshot' }) {
  const [stage, setStage] = useState(0);
  const steps = from === 'link' ? [T.stepOpen, T.stepRead, T.stepPlace] : from === 'text' ? [T.stepText, T.stepPlace] : [T.stepShot, T.stepRead, T.stepPlace];
  useEffect(() => {
    const timer = window.setInterval(() => setStage((s) => Math.min(s + 1, steps.length - 1)), STAGE_MS);
    return () => window.clearInterval(timer);
  }, [steps.length]);
  return (
    <>
      <ul aria-live="polite" className="flex flex-col gap-[18px] py-1">
        {steps.map((line, i) => (
          <li key={line} className={cn('flex items-center gap-3 text-[15px]', i === stage && 'font-semibold', i > stage && 'text-foreground/70')}>
            <span aria-hidden="true" className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full', i < stage ? 'bg-primary text-primary-foreground' : i > stage && 'border-2 border-input')}>
              {i < stage ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i === stage && <Loader2 className="h-6 w-6 animate-spin text-primary motion-reduce:animate-none" />}
            </span>
            {line}
          </li>
        ))}
      </ul>
      <p className="flex gap-2 pb-2 text-[13px] text-foreground/75"><Info className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{T.privacy}</p>
    </>
  );
}
