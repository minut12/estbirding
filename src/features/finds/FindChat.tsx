// src/features/finds/FindChat.tsx
// P219: the chat of an open find. On a phone the find and the chat scroll together; on a computer they are side by side.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, MoreHorizontal, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { NicknameSheet } from './NicknameSheet';
import { errorText, messageTime } from './findText';
import {
  blockAuthor, deleteMessage, getMessages, photoLinks, reportMessage, sendMessage, uploadPhoto, type FindDetail, type FindMessage,
} from './findsApi';
import { preparePhoto } from './photo';

type AskKind = 'delete' | 'block';
type Ask = { readonly kind: AskKind; readonly message: FindMessage };
const NO_MESSAGES: readonly FindMessage[] = [];
const TOP = { position: 'top-center' } as const; // the message box is at the bottom
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

const HOUR = 3_600_000;

/** Links of the chat's photos. A link lives one hour and is renewed before that; a new message does not reload old photos. */
function usePhotoLinks(id: string, messages: readonly FindMessage[]): Record<string, string> {
  const paths = messages.flatMap((m) => (m.photo ? [m.photo] : []));
  const known = useRef<Record<string, { url: string; since: number }>>({});
  const { data } = useQuery({
    queryKey: ['find-photo-links', id, paths],
    queryFn: async () => {
      const now = Date.now();
      const due = paths.filter((p) => !known.current[p] || now - known.current[p].since > HOUR * 0.7);
      const fresh = due.length > 0 ? await photoLinks(due) : {};
      for (const [path, url] of Object.entries(fresh)) known.current[path] = { url, since: now };
      return Object.fromEntries(paths.flatMap((p) => (known.current[p] ? [[p, known.current[p].url]] : []))) as Record<string, string>;
    },
    enabled: paths.length > 0,
    refetchInterval: HOUR / 12,
    placeholderData: keepPreviousData,
  });
  return data ?? {};
}

type MessageProps = {
  message: FindMessage;
  admin: boolean;
  link: string | undefined;
  onOpenPhoto: () => void;
  onReport: () => void;
  onAsk: (kind: AskKind) => void;
  onUnblock: () => void;
};

function Message({ message: m, admin, link, onOpenPhoto, onReport, onAsk, onUnblock }: MessageProps) {
  return (
    <li className={cn('flex items-end gap-0.5', m.mine && 'flex-row-reverse')}>
      <div className="min-w-0 max-w-[262px]">
        <div className={cn('mb-[3px] text-[13px] text-foreground/75', m.mine && 'text-right')}>
          <b className="font-semibold text-foreground">{m.mine ? 'Sina' : m.name}</b> {messageTime(m.at)}
        </div>
        <div className={cn('rounded-xl border px-3 py-2 text-[15px] leading-snug', m.mine ? 'border-primary/25 bg-primary/15' : 'border-border bg-card', m.hidden && 'opacity-60')}>
          {m.photo && (
            <button type="button" onClick={onOpenPhoto} disabled={!link} aria-label="Ava pilt suurelt" className={cn('block overflow-hidden rounded-lg', FOCUS, m.body && 'mb-2')}>
              {link
                ? <img src={link} alt={`Pilt, ${m.name}`} className="h-[132px] w-[200px] max-w-full object-cover" />
                : <span className="block h-[132px] w-[200px] max-w-full bg-muted" />}
            </button>
          )}
          <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</span>
        </div>
        {admin && (!!m.reports || m.hidden || m.blocked) && (
          <div className="mt-1 text-[13px] font-semibold text-destructive">
            {[m.reports ? `Teatatud: ${m.reports}` : '', m.hidden ? 'Autor kustutas' : '', m.blocked ? 'Blokeeritud' : ''].filter(Boolean).join(', ')}
          </div>
        )}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={m.mine ? 'S\u00f5numi valikud' : `S\u00f5numi valikud, ${m.name}`} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/65', FOCUS)}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!m.mine && <DropdownMenuItem className="min-h-11" disabled={m.reported} onSelect={onReport}>{m.reported ? 'Oled sellest teatanud' : 'Teata sobimatust s\u00f5numist'}</DropdownMenuItem>}
          {(m.mine || admin) && <DropdownMenuItem className="min-h-11" onSelect={() => onAsk('delete')}>Kustuta s&otilde;num</DropdownMenuItem>}
          {admin && !m.mine && (m.blocked
            ? <DropdownMenuItem className="min-h-11" onSelect={onUnblock}>Eemalda blokk</DropdownMenuItem>
            : <DropdownMenuItem className="min-h-11" onSelect={() => onAsk('block')}>Blokeeri kasutaja</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function FindChat({ find, info }: { find: FindDetail; info: ReactNode }) {
  const client = useQueryClient();
  const { data, error, isPending } = useQuery({ queryKey: ['find-messages', find.id], queryFn: () => getMessages(find.id), refetchInterval: 15_000 });
  const messages = data ?? NO_MESSAGES;
  const links = usePhotoLinks(find.id, messages);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [openPhoto, setOpenPhoto] = useState<FindMessage | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const atEnd = useRef(false);
  const focusInput = useRef(false);
  const uploaded = useRef<{ photo: Blob; path: string } | null>(null); // a second try does not upload the photo again

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Follow new messages only while the end of the chat is in view.
  useEffect(() => {
    if (!end.current) return;
    const watch = new IntersectionObserver(([e]) => { atEnd.current = e.isIntersecting; });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, []);
  const lastId = messages[messages.length - 1]?.id;
  const firstLoad = useRef(true);
  useEffect(() => {
    if (lastId === undefined) return;
    const wide = window.matchMedia('(min-width: 901px)').matches;
    // On a phone the page opens at the bird, not at the last message.
    if (firstLoad.current ? wide : atEnd.current) end.current?.scrollIntoView({ block: 'end' });
    firstLoad.current = false;
  }, [lastId]);
  useEffect(() => {
    if (find.nickname && focusInput.current) { focusInput.current = false; input.current?.focus(); }
  }, [find.nickname]);

  const reload = () => Promise.all([
    client.invalidateQueries({ queryKey: ['find-messages', find.id] }),
    client.invalidateQueries({ queryKey: ['find', find.id] }),
  ]);
  const act = async (job: () => Promise<unknown>, done?: string) => {
    try {
      if ((await job()) === false) throw new Error('nothing changed');
      if (done) toast.success(done, TOP);
      await reload();
    } catch (e) {
      toast.error(errorText(e), TOP);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || (!text.trim() && !photo)) return;
    setBusy(true);
    try {
      if (photo && uploaded.current?.photo !== photo) uploaded.current = { photo, path: await uploadPhoto(find.id, photo) };
      await sendMessage(find.id, text.trim(), photo && uploaded.current ? uploaded.current.path : null);
      setText('');
      setPhoto(null);
      atEnd.current = true;
      await reload();
    } catch (err) {
      if ((err as { code?: string }).code === 'bad photo') uploaded.current = null;
      toast.error(errorText(err), TOP);
    } finally {
      setBusy(false);
    }
  };

  const pick = async (chosen: File | undefined) => {
    if (!chosen) return;
    setBusy(true);
    try {
      setPhoto(await preparePhoto(chosen));
    } catch (e) {
      toast.error(errorText(e), TOP);
    } finally {
      setBusy(false);
    }
  };

  const confirmAsk = () => {
    if (!ask) return;
    const { kind, message } = ask;
    if (kind === 'delete') void act(() => deleteMessage(message.id), 'S\u00f5num on kustutatud.');
    else void act(() => blockAuthor(message.id, true), 'Kasutaja on blokeeritud.');
  };

  return (
    <div className="flex h-full flex-col min-[901px]:grid min-[901px]:grid-cols-[minmax(0,1fr)_440px] min-[901px]:grid-rows-[minmax(0,1fr)_auto]">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain min-[901px]:contents">
        {info}
        <section aria-labelledby="find-chat" className="flex flex-col gap-2.5 border-t border-border bg-muted px-4 py-3 min-[901px]:overflow-y-auto min-[901px]:border-l min-[901px]:border-t-0 min-[901px]:p-5">
          <div>
            <h2 id="find-chat" className="text-[17px] font-bold">Vestlus</h2>
            <p className="mt-0.5 text-[13px] leading-snug text-foreground/75">Suletakse 3 p&auml;eva p&auml;rast viimast vaatlust, siis s&otilde;numid kustuvad.</p>
            {find.nickname && !find.blocked && (
              <p className="text-[13px] text-foreground/75">
                Sinu h&uuml;&uuml;dnimi on {find.nickname}.{' '}
                <button type="button" className={cn('min-h-8 font-semibold text-primary underline underline-offset-2', FOCUS)} onClick={() => setNaming(true)}>Muuda</button>
              </p>
            )}
          </div>
          {messages.length > 0 ? (
            <ul role="log" aria-label="S&otilde;numid" className="flex flex-col gap-2.5">
              {messages.map((m) => (
                <Message
                  key={m.id}
                  message={m}
                  admin={find.admin}
                  link={m.photo ? links[m.photo] : undefined}
                  onOpenPhoto={() => setOpenPhoto(m)}
                  onReport={() => { void act(() => reportMessage(m.id), 'Ait\u00e4h, vaatame s\u00f5numi \u00fcle.'); }}
                  onAsk={(kind) => setAsk({ kind, message: m })}
                  onUnblock={() => { void act(() => blockAuthor(m.id, false), 'Blokk on eemaldatud.'); }}
                />
              ))}
            </ul>
          ) : (
            <p role="status" className="py-6 text-center text-[15px] text-foreground/75">
              {isPending ? <>Laadin&hellip;</> : error ? errorText(error) : <>Kirjuta esimesena, kus lind praegu on.</>}
            </p>
          )}
          <div ref={end} className="h-px shrink-0" />
        </section>
      </div>

      <div className="border-t border-border bg-card px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 min-[901px]:border-l">
        {find.blocked ? (
          <p className="py-2 text-center text-[15px]">{errorText({ code: 'blocked' })}</p>
        ) : !find.nickname ? (
          <button type="button" onClick={() => setNaming(true)} className={cn('h-12 w-full rounded-xl border border-input bg-background px-3.5 text-left text-base text-foreground/75', FOCUS)}>Kirjuta s&otilde;num</button>
        ) : (
          <form onSubmit={(e) => { void send(e); }}>
            {preview && (
              <div className="relative mb-2 ml-1 w-fit">
                <img src={preview} alt="Lisatav pilt" className="h-20 w-28 rounded-lg object-cover" />
                <button type="button" aria-label="Eemalda pilt" onClick={() => setPhoto(null)} className={cn('absolute -right-4 -top-2 grid h-11 w-11 place-items-center rounded-full', FOCUS)}>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[#14231b] text-white"><X className="h-4 w-4" aria-hidden="true" /></span>
                </button>
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
              <button type="button" aria-label="Lisa pilt" disabled={busy} onClick={() => file.current?.click()} className={cn('grid h-12 w-11 shrink-0 place-items-center rounded-xl text-primary disabled:opacity-50', FOCUS)}>
                <Camera className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
              <input
                ref={input}
                aria-label="Kirjuta s&otilde;num"
                placeholder="Kirjuta s&otilde;num"
                value={text}
                onChange={(e) => setText(e.target.value)}
                readOnly={busy}
                maxLength={500}
                autoComplete="off"
                enterKeyHint="send"
                className={cn('h-12 min-w-0 flex-1 rounded-xl border border-input bg-background px-3.5 text-base placeholder:text-foreground/70', FOCUS)}
              />
              <button type="submit" aria-label="Saada" aria-busy={busy} disabled={busy || (!text.trim() && !photo)} className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50', FOCUS)}>
                <Send className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </div>

      {naming && (
        <NicknameSheet
          current={find.nickname}
          onClose={() => setNaming(false)}
          onSaved={(nickname) => {
            focusInput.current = !find.nickname;
            client.setQueryData<FindDetail>(['find', find.id], (old) => (old ? { ...old, nickname } : old));
            setNaming(false);
            void reload();
          }}
        />
      )}

      <AlertDialog open={!!ask} onOpenChange={(open) => { if (!open) setAsk(null); }}>
        <AlertDialogContent className="max-w-[340px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{ask?.kind === 'block' ? <>Kas blokeerida {ask.message.name}?</> : <>Kas kustutada s&otilde;num?</>}</AlertDialogTitle>
            <AlertDialogDescription>
              {ask?.kind === 'block' ? <>Ta ei saa enam &uuml;heski vestluses kirjutada. Blokki saab hiljem eemaldada.</> : <>Seda ei saa tagasi v&otilde;tta.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Loobu</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={confirmAsk}>{ask?.kind === 'block' ? 'Blokeeri' : 'Kustuta'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!openPhoto} onOpenChange={(open) => { if (!open) setOpenPhoto(null); }}>
        <DialogContent className="flex h-[100dvh] w-screen max-w-none flex-col gap-0 rounded-none border-0 bg-[#0d1511] p-0 text-white sm:rounded-none [&>button:last-child]:hidden">
          <DialogTitle className="sr-only">Pilt vestlusest</DialogTitle>
          <div className="p-3 pt-[calc(12px+env(safe-area-inset-top))]">
            <DialogClose aria-label="Sulge pilt" className="grid h-11 w-11 place-items-center rounded-full bg-[#26352d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" /></DialogClose>
          </div>
          <div className="min-h-0 flex-1">
            {openPhoto?.photo && links[openPhoto.photo] && <img src={links[openPhoto.photo]} alt={`Pilt, ${openPhoto.name}`} className="h-full w-full object-contain" />}
          </div>
          <DialogDescription className="px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-4 text-[15px] text-white">
            {openPhoto && `${openPhoto.mine ? 'Sina' : openPhoto.name}, ${messageTime(openPhoto.at)}`}
          </DialogDescription>
        </DialogContent>
      </Dialog>
    </div>
  );
}
