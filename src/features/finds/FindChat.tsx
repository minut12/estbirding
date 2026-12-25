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
import { Face } from './Face';
import { NicknameSheet } from './NicknameSheet';
import { faceColor } from './faceColor';
import { PANEL, SPLIT } from './panel';
import { errorText, messageTime, openUntil } from './findText';
import {
  blockAuthor, deleteMessage, getMessages, markRead, photoLinks, reportMessage, sendMessage, uploadPhoto,
  type Find, type FindDetail, type FindMessage,
} from './findsApi';
import { preparePhoto } from './photo';
import { useVisibleArea } from './useVisibleArea';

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
    <li className={cn('flex items-end', m.mine && 'flex-row-reverse')}>
      {!m.mine && (
        <Face name={m.name} className="mr-2.5 h-[34px] w-[34px] text-[15px]" />
      )}
      <div className="min-w-0 max-w-[252px]">
        <div className={cn('rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug', m.mine ? 'rounded-br-[4px] bg-[#28503c]' : 'rounded-bl-[4px] bg-card', m.hidden && 'opacity-60')}>
          <div className="mb-[3px] text-[13px] text-muted-foreground">
            <b className="font-bold" style={m.mine ? undefined : { color: faceColor(m.name) }}>{m.mine ? 'Sina' : m.name}</b> {messageTime(m.at)}
          </div>
          {m.photo && (
            <button type="button" onClick={onOpenPhoto} disabled={!link} aria-label="Ava pilt suurelt" className={cn('block overflow-hidden rounded-lg', FOCUS, m.body && 'mb-2')}>
              {link
                ? <img src={link} alt={`Pilt, ${m.name}`} className="h-[132px] w-[208px] max-w-full object-cover" />
                : <span className="block h-[132px] w-[208px] max-w-full bg-accent" />}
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
        <DropdownMenuTrigger aria-label={m.mine ? 'S\u00f5numi valikud' : `S\u00f5numi valikud, ${m.name}`} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground', FOCUS)}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="finds-look">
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

type FindChatProps = {
  find: FindDetail;
  info: ReactNode;
  /** A new object starts a message to this person. */
  writeTo: { readonly name: string } | null;
};

export function FindChat({ find, info, writeTo }: FindChatProps) {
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
    const watch = new IntersectionObserver((entries) => { atEnd.current = entries[entries.length - 1].isIntersecting; });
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
  // Read means: the end of the chat was on the screen, not only that the page was opened. Every new message gets a
  // new observer, because it reports where the end is after the message was drawn.
  const readTo = useRef(0);
  const photoOpen = !!openPhoto; // it covers the chat
  useEffect(() => {
    if (lastId === undefined || photoOpen || !end.current) return;
    const watch = new IntersectionObserver((entries) => {
      if (!entries[entries.length - 1].isIntersecting || lastId <= readTo.current) return;
      const before = readTo.current;
      readTo.current = lastId;
      markRead(find.id, lastId).then(() => {
        client.setQueryData<Find[]>(['finds'], (old) => old?.map((f) => (f.id === find.id ? { ...f, newTexts: 0, newPhotos: 0 } : f)));
        void client.invalidateQueries({ queryKey: ['finds'] });
      }).catch(() => { readTo.current = before; }); // tried again when the end comes into view again
    });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [lastId, photoOpen, find.id, client]);
  useEffect(() => {
    if (!find.nickname || naming || !focusInput.current) return;
    focusInput.current = false;
    input.current?.focus();
  }, [find.nickname, naming]);
  const started = useRef(''); // the last "Name, " put in the field
  const nickname = useRef(find.nickname);
  nickname.current = find.nickname;
  useEffect(() => {
    if (!writeTo) return;
    const start = `${writeTo.name}, `;
    const untouched = started.current;
    started.current = start;
    setText((old) => (!old.trim() || old === untouched ? start : old));
    end.current?.scrollIntoView({ block: 'end' });
    if (nickname.current) input.current?.focus();
    else { focusInput.current = true; setNaming(true); }
  }, [writeTo]);
  // The keyboard has come up for a message: show the end of the chat, not the bird.
  const covered = useRef(0);
  useVisibleArea((area) => {
    const opened = area.covered > covered.current + 100;
    covered.current = area.covered;
    if (opened && document.activeElement === input.current) requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  });

  const reload = () => Promise.all([
    client.invalidateQueries({ queryKey: ['find-messages', find.id] }),
    client.invalidateQueries({ queryKey: ['find', find.id] }),
    client.invalidateQueries({ queryKey: ['find-marks', find.id] }),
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
    <div className={cn('flex h-full flex-col', SPLIT)}>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain min-[901px]:contents">
        {info}
        <section aria-labelledby="find-chat" className={cn('flex flex-col gap-3 border-t border-border px-[18px] py-3.5 min-[901px]:overflow-y-auto min-[901px]:rounded-t-[28px] min-[901px]:border-t-0 min-[901px]:p-5 min-[901px]:pb-3', PANEL)}>
          <div>
            <h2 id="find-chat" className="text-lg font-extrabold">Vestlus <span className="text-[13px] font-medium text-muted-foreground">{openUntil(find)}</span></h2>
            {find.nickname && !find.blocked && (
              <p className="text-[13px] text-muted-foreground">
                Sinu nimi vestluses on {find.nickname}.{' '}
                <button type="button" className={cn('min-h-8 font-semibold text-primary underline underline-offset-2', FOCUS)} onClick={() => setNaming(true)}>Muuda</button>
              </p>
            )}
          </div>
          {messages.length > 0 ? (
            <ul role="log" aria-label="S&otilde;numid" className="flex flex-col gap-3 min-[901px]:mt-auto">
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
            <p role="status" className="py-6 text-center text-[15px] text-muted-foreground">
              {isPending ? <>Laadin&hellip;</> : error ? errorText(error) : <>Kirjuta esimesena, kus lind praegu on.</>}
            </p>
          )}
          <div ref={end} className="h-px shrink-0" />
        </section>
      </div>

      <div className={cn('bg-background px-3.5 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2.5 min-[901px]:rounded-b-[28px] min-[901px]:px-5 min-[901px]:pb-5', PANEL)}>
        {find.blocked ? (
          <p className="py-2 text-center text-[15px]">{errorText({ code: 'blocked' })}</p>
        ) : !find.nickname ? (
          <button type="button" onClick={() => setNaming(true)} className={cn('h-[50px] w-full rounded-full bg-card px-[18px] text-left text-base text-muted-foreground', FOCUS)}>Kirjuta s&otilde;num</button>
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
            <div className="flex items-center gap-2">
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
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
                className={cn('h-[50px] min-w-0 flex-1 rounded-full bg-card px-[18px] text-base placeholder:text-muted-foreground', FOCUS)}
              />
              <button type="button" aria-label="Lisa pilt" disabled={busy} onClick={() => file.current?.click()} className={cn('grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-card disabled:opacity-50', FOCUS)}>
                <Camera className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
              <button type="submit" aria-label="Saada" aria-busy={busy} disabled={busy || (!text.trim() && !photo)} className={cn('grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50', FOCUS)}>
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
        <AlertDialogContent className="finds-look max-w-[340px] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{ask?.kind === 'block' ? <>Kas blokeerida {ask.message.name}?</> : <>Kas kustutada s&otilde;num?</>}</AlertDialogTitle>
            <AlertDialogDescription>
              {ask?.kind === 'block' ? <>Ta ei saa enam &uuml;heski vestluses kirjutada. Blokki saab hiljem eemaldada.</> : <>Seda ei saa tagasi v&otilde;tta.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11 bg-transparent">Loobu</AlertDialogCancel>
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
