// src/features/board/NewItemForm.tsx
// P226e: sends an idea or a bug. What is written stays until it is sent, also when the user looks at a similar item.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthContext';
import { preparePhoto } from '@/features/finds/photo';
import { cn } from '@/lib/utils';
import { appInfo, lastPage } from './appInfo';
import { addItem, uploadPhoto, type BoardItem, type BoardKind, type BoardTopic } from './boardApi';
import { errorText, FORM, similarItems, T, tierText, TOPICS, voteLabel } from './boardText';
import { useBoard, useName, useRefresh } from './useBoard';

type Draft = { id: string; title: string; body: string; expected: string; topic: BoardTopic; photos: readonly Blob[] };
const drafts = new Map<string, Draft>(); // by user and kind, until sent or the app is closed
const uploaded = new WeakMap<Blob, string>(); // a second try does not upload a picture again

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
const FIELD = cn('w-full rounded-xl border border-foreground/35 bg-card px-3.5 text-base font-normal placeholder:text-foreground/70', FOCUS);

type NewItemFormProps = {
  kind: BoardKind;
  onBack: () => void;
  onSent: (id: string) => void;
  onOpen: (id: string) => void;
  onVote: (item: BoardItem) => void;
};

export function NewItemForm({ kind, onBack, onSent, onOpen, onVote }: NewItemFormProps) {
  const { user, role } = useAuth();
  const draftKey = `${user?.id}:${kind}`;
  const [draft, setDraft] = useState<Draft>(() => drafts.get(draftKey) ?? { id: crypto.randomUUID(), title: '', body: '', expected: '', topic: lastPage().topic, photos: [] });
  // Another text is another item, so it gets another id.
  const change = (part: Partial<Draft>) => { const next = { ...draft, ...part, id: crypto.randomUUID() }; drafts.set(draftKey, next); setDraft(next); };
  const [problem, setProblem] = useState<{ field: 'title' | 'body'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false); // pictures are being prepared
  const { data: board, refetch } = useBoard();
  const { askName, sheet } = useName();
  const refresh = useRefresh();
  const title = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const bug = kind === 'bug';
  const words = FORM[kind];
  const [info] = useState(appInfo);
  const similar = board ? similarItems(board.items, kind, draft.title) : [];

  const shown = useRef(true);
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);

  const send = async () => {
    setBusy(true);
    drafts.delete(draftKey); // so that a form opened again meanwhile cannot send the same thing twice
    try {
      const photos: string[] = [];
      for (const photo of bug ? draft.photos : []) {
        const path = uploaded.get(photo) ?? await uploadPhoto(photo);
        uploaded.set(photo, path);
        photos.push(path);
      }
      const id = await addItem({ id: draft.id, kind, title: draft.title.trim(), body: draft.body.trim(), expected: bug ? draft.expected.trim() : '', topic: draft.topic, info: bug ? info : {}, photos });
      toast.success(words.sent, { position: 'top-center' });
      void refresh(id);
      if (shown.current) onSent(id); // the user may have gone back meanwhile
    } catch (e) {
      if (!drafts.has(draftKey)) drafts.set(draftKey, draft);
      const code = (e as { code?: string }).code;
      if (code === 'bad photo') draft.photos.forEach((p) => uploaded.delete(p));
      if (code === 'network') void refetch(); // it may have arrived: then it shows up under the similar ones
      if (code === 'nickname_missing' && shown.current) askName(() => { void send(); });
      else toast.error(errorText(e), { position: 'top-center' });
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || reading) return;
    if (draft.title.trim().length < 3) { setProblem({ field: 'title', text: T.titleShort }); title.current?.focus(); return; }
    if (bug && !draft.body.trim()) { setProblem({ field: 'body', text: T.bodyMissing }); body.current?.focus(); return; }
    setProblem(null);
    // Pictures can only be uploaded with a name, so it is asked before them.
    const now = board ?? (await refetch()).data;
    if (!now) toast.error(errorText({ code: 'network' }), { position: 'top-center' });
    else if (!now.nickname && !now.blocked) askName(() => { void send(); });
    else void send();
  };

  return (
    <section aria-labelledby="new-item" className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-0.5 pl-1 pr-4 pt-2">
        <button type="button" aria-label={T.back} onClick={onBack} className={cn('grid h-11 w-11 place-items-center rounded-full hover:bg-accent', FOCUS)}><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
        <h1 id="new-item" className="text-xl font-bold">{words.open}</h1>
      </div>
      <form noValidate onSubmit={(e) => { void submit(e); }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2">
        <fieldset disabled={busy} className="mx-auto flex min-w-0 max-w-[620px] flex-col gap-4">
          <Field label={T.heading} problem={problem?.field === 'title' ? problem.text : ''} id="new-title">
            <input
              ref={title} id="new-title" value={draft.title} onChange={(e) => change({ title: e.target.value })} placeholder={words.titleHint} maxLength={100} autoComplete="off"
              aria-invalid={problem?.field === 'title'} aria-describedby="new-title-problem" className={cn(FIELD, 'h-[50px]')}
            />
          </Field>
          {similar.length > 0 && (
            <section className="-mt-1 rounded-[14px] bg-[#e4efe7] px-3.5 pb-1.5 pt-3 text-[#1d3f2b] dark:bg-[#1c3828] dark:text-[#d5eadc]">
              <h2 className="font-bold">{words.similar}</h2>
              <p className="text-sm">{T.similarText}</p>
              <ul>
                {similar.map((i) => (
                  <li key={i.id} className="flex min-h-[52px] items-center gap-2.5">
                    <button type="button" onClick={() => onOpen(i.id)} className={cn('min-h-11 min-w-0 flex-1 rounded text-left font-semibold underline underline-offset-[3px] [overflow-wrap:anywhere]', FOCUS)}>{i.title}</button>
                    <button
                      type="button" aria-pressed={i.voted} aria-label={voteLabel(i)} onClick={() => onVote(i)}
                      className={cn('flex h-11 min-w-[62px] shrink-0 items-center justify-center gap-1 rounded-[10px] border font-bold tabular-nums', FOCUS, i.voted ? 'border-primary bg-primary text-primary-foreground' : 'border-[#1d3f2b]/50 dark:border-[#d5eadc]/50')}
                    >
                      <ChevronUp className="h-[17px] w-[17px] stroke-[2.6]" aria-hidden="true" />{i.votes}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Field label={words.body} problem={problem?.field === 'body' ? problem.text : ''} id="new-body">
            <textarea
              ref={body} id="new-body" value={draft.body} onChange={(e) => change({ body: e.target.value })} placeholder={words.bodyHint} maxLength={2000}
              aria-invalid={problem?.field === 'body'} aria-describedby="new-body-problem" className={cn(FIELD, 'min-h-[110px] resize-y py-3')}
            />
          </Field>
          {bug && (
            <Field label={T.expectedAsk} id="new-expected">
              <textarea id="new-expected" value={draft.expected} onChange={(e) => change({ expected: e.target.value })} maxLength={1000} className={cn(FIELD, 'min-h-[76px] resize-y py-3')} />
            </Field>
          )}
          <Field label={T.topic} id="new-topic">
            <select id="new-topic" value={draft.topic} onChange={(e) => change({ topic: e.target.value as BoardTopic })} className={cn(FIELD, 'h-[50px]')}>
              {Object.entries(TOPICS).map(([t, label]) => <option key={t} value={t}>{label}</option>)}
            </select>
          </Field>
          {bug && <Photos photos={draft.photos} onChange={(photos) => change({ photos })} reading={reading} setReading={setReading} />}
          {bug && (
            <div className="rounded-[14px] bg-muted px-3.5 py-3">
              <p className="font-semibold">{T.auto}</p>
              <dl className="mb-1.5 mt-1 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-0.5 text-[14.5px]">
                {[[T.version, info.version], [T.lastPage, info.page], [T.device, info.device], [T.tier, tierText(role ?? '')]].map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-foreground/75">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
              <p className="text-sm text-foreground/75">{T.autoText}</p>
            </div>
          )}
          <p className="text-sm text-foreground/75">{T.publicText}</p>
          {board?.blocked ? <p role="status" className="py-2 text-center">{errorText({ code: 'blocked' })}</p>
            : <Button type="submit" aria-busy={busy} disabled={busy || reading} className="h-[50px] rounded-xl text-[17px]">{busy ? T.sending : words.send}</Button>}
        </fieldset>
      </form>
      {sheet}
    </section>
  );
}

function Field({ label, id, problem = '', children }: { label: string; id: string; problem?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children}
      <p id={`${id}-problem`} role="alert" className="text-sm font-medium text-[#b3261e] empty:hidden dark:text-[#ff9d94]">{problem}</p>
    </div>
  );
}

type PhotosProps = { photos: readonly Blob[]; onChange: (photos: readonly Blob[]) => void; reading: boolean; setReading: (on: boolean) => void };

function Photos({ photos, onChange, reading, setReading }: PhotosProps) {
  const file = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const pick = async (files: readonly File[]) => {
    setReading(true);
    const ready: Blob[] = [];
    try {
      for (const f of files.slice(0, 3 - photos.length)) ready.push(await preparePhoto(f)); // drawn again, so its location stays behind
    } catch (e) {
      toast.error(errorText(e), { position: 'top-center' });
    } finally {
      if (ready.length > 0) onChange([...photos, ...ready]);
      setReading(false);
    }
  };

  return (
    <div>
      <p className="font-semibold">{T.photos} <span className="font-normal text-foreground/75">{T.upTo}</span></p>
      <div className="mt-1.5 flex gap-2">
        {urls.map((url, i) => (
          <button key={url} type="button" disabled={reading} aria-label={`${T.removePhoto} ${i + 1}`} onClick={() => onChange(photos.filter((_, n) => n !== i))} className={cn('relative h-[78px] w-[78px] overflow-hidden rounded-xl bg-muted', FOCUS)}>
            <img src={url} alt="" className="h-full w-full object-cover" />
            <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-[#14231b] text-white"><X className="h-4 w-4" aria-hidden="true" /></span>
          </button>
        ))}
        {photos.length < 3 && (
          <button type="button" disabled={reading} onClick={() => file.current?.click()} className={cn('h-[78px] w-[78px] rounded-xl border border-dashed border-foreground/35 text-[13.5px] font-semibold text-primary disabled:opacity-50', FOCUS)}>{T.addPhoto}</button>
        )}
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { void pick([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>
      <p className="mt-2 text-sm text-foreground/75">{T.photosText}</p>
    </div>
  );
}
