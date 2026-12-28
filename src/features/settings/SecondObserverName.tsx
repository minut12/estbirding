// src/features/settings/SecondObserverName.tsx
// P228: a second Elurikkus observer name, for someone whose records are written in two ways. Both names count as one.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import {
  ELURIKKUS_OBSERVER_EVENT, loadElurikkusObserverAlias, sameObserverName, saveElurikkusObserverAlias,
} from '@/lib/elurikkusObserver';

const LABEL = 'Teine nimi Elurikkuses';
const POLL_MS = 3000;
const RECHECK_MS = 11_000; // the server asks Elurikkus again only 10 s after an empty answer
const MAX_POLLS = 40; // about two minutes
const NOT_FOUND = 'Selle nimega vaatlusi ei leidnud. Kontrolli, kas nimi on t\u00e4pselt nii kirjas nagu Elurikkuses.';

type Note =
  | { kind: 'saving' | 'searching' | 'removed' | 'same' | 'save_failed' | 'not_found' | 'later' }
  | { kind: 'found'; records: number }
  | null;

function noteText(note: Note): string {
  switch (note?.kind) {
    case 'searching': return 'Otsin vaatlusi...';
    case 'removed': return 'Teine nimi on eemaldatud.';
    case 'same': return 'See nimi on juba esimesel v\u00e4ljal.';
    case 'save_failed': return 'Salvestamine eba\u00f5nnestus. Proovi uuesti.';
    case 'not_found': return NOT_FOUND;
    case 'later': return 'Nimi on salvestatud, aga Elurikkus ei vastanud. Vaatlused loeme sisse hiljem.';
    case 'found': return `Salvestatud. Leidsime selle nimega ${note.records} ${note.records === 1 ? 'vaatluse' : 'vaatlust'}.`;
    default: return '';
  }
}

const WARNINGS: readonly string[] = ['same', 'save_failed', 'not_found', 'later'];

type Answer = { state: string; records: number };
async function askRecords(retry: boolean): Promise<Answer | null> {
  try {
    const { data, error } = await supabase.rpc('get_my_observer_alias', { p_retry: retry });
    if (error || typeof data !== 'object' || data === null || Array.isArray(data)) return null;
    const { state, records } = data;
    return typeof state === 'string' && typeof records === 'number' ? { state, records } : null;
  } catch {
    return null;
  }
}

export function SecondObserverName({ userId, firstName }: { userId: string; firstName: string }) {
  const [saved, setSaved] = useState(loadElurikkusObserverAlias);
  const [value, setValue] = useState(saved);
  const [open, setOpen] = useState(saved !== '');
  const [note, setNote] = useState<Note>(null);
  const run = useRef(0); // a newer save, or leaving the page, ends the questions of the older one
  const timer = useRef(0);
  const input = useRef<HTMLInputElement | null>(null);

  const stop = useCallback(() => {
    run.current += 1;
    window.clearTimeout(timer.current);
  }, []);
  useEffect(() => stop, [stop]);

  // The account's name can arrive after this page has opened.
  useEffect(() => {
    const onSync = () => {
      const name = loadElurikkusObserverAlias();
      setSaved(name);
      setValue(name);
      setOpen((o) => o || name !== '');
    };
    window.addEventListener(ELURIKKUS_OBSERVER_EVENT, onSync);
    return () => window.removeEventListener(ELURIKKUS_OBSERVER_EVENT, onSync);
  }, []);

  const search = async (mine: number, polls: number) => {
    const answer = await askRecords(polls <= 1);
    if (mine !== run.current) return;
    if (answer?.state === 'ok' && answer.records > 0) setNote({ kind: 'found', records: answer.records });
    else if (answer?.state === 'not_found' && polls === 0) {
      // An empty answer at once is an older one: the name may differ from it only in its capital letters.
      timer.current = window.setTimeout(() => void search(mine, 1), RECHECK_MS);
    } else if (answer?.state === 'ok' || answer?.state === 'not_found') setNote({ kind: 'not_found' });
    else if ((answer === null || answer.state === 'loading') && polls < MAX_POLLS) {
      timer.current = window.setTimeout(() => void search(mine, polls + 1), POLL_MS);
    } else setNote({ kind: 'later' });
  };

  const busy = note?.kind === 'saving';
  const changed = value.trim() !== saved && value.trim() !== '';
  const save = async (name: string) => {
    if (busy) return;
    if (name.trim() && sameObserverName(name, firstName)) { setNote({ kind: 'same' }); return; }
    stop();
    const mine = run.current;
    setNote({ kind: 'saving' });
    const ok = await saveElurikkusObserverAlias(name, userId);
    if (mine !== run.current) return;
    if (!ok) { setNote({ kind: 'save_failed' }); return; }
    const now = loadElurikkusObserverAlias();
    setSaved(now);
    setValue(now);
    if (!now) { setNote({ kind: 'removed' }); setOpen(false); return; }
    setNote({ kind: 'searching' });
    void search(mine, 0);
  };

  const status = (
    <p role="status" className={`text-[13px] empty:hidden ${note && WARNINGS.includes(note.kind) ? 'text-amber-700 dark:text-amber-400' : 'text-primary'}`}>
      {noteText(note)}
    </p>
  );

  if (!open) {
    return (
      <div>
        {status}
        <button
          type="button"
          className="min-h-11 text-sm font-semibold text-primary"
          onClick={() => { setOpen(true); setNote(null); window.setTimeout(() => input.current?.focus(), 0); }}
        >
          + Lisa teine nimi
        </button>
      </div>
    );
  }
  return (
    <div className="mt-1.5 pt-3 border-t flex flex-col gap-2">
      <div>
        <div className="font-medium">{LABEL}</div>
        <p className="text-[13px] text-muted-foreground">
          Kui sind on kirja pandud ka teisel kujul, lisa see siia. Loeme m&otilde;lema nime vaatlused kokku.
        </p>
      </div>
      <div className="flex gap-2">
        <Input
          ref={input}
          value={value}
          onChange={(e) => { stop(); setValue(e.target.value); setNote(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && changed) void save(value); }}
          readOnly={busy}
          placeholder="Eesnimi Perenimi"
          aria-label={LABEL}
          autoComplete="off"
          maxLength={80}
        />
        <Button className="shrink-0" onClick={() => void save(value)} disabled={!changed || busy}>
          {busy ? 'Salvestan...' : 'Salvesta'}
        </Button>
      </div>
      {status}
      {saved !== '' && (
        <button type="button" className="self-start min-h-11 text-sm font-semibold text-destructive" disabled={busy} onClick={() => void save('')}>
          Eemalda teine nimi
        </button>
      )}
    </div>
  );
}
