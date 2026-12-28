// src/features/settings/EbirdNameRow.tsx
// P222d: the user's eBird name, saved to the account by the button or Enter. Looks like the Elurikkus name row above it.
import { useCallback, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getAutoCrossoutSnapshot, subscribeAutoCrossoutStatus } from '@/lib/autoCrossout';
import { getEbirdObserver, saveEbirdObserver, subscribeEbirdObserver } from '@/lib/ebirdObserver';

const TITLE = 'eBirdi nimi';
const TEXT = 'Sinu nimi t\u00e4pselt nii, nagu eBird seda n\u00e4itab. Loetakse ainult Eestis tehtud avalikke vaatlusnimekirju.';
const NOT_FOUND = 'Sel aastal ei leitud eBirdist selle nimega avalikke Eesti vaatlusnimekirju. Kontrolli nime.';
const LOAD_PROBLEM = 'Valikuid ei \u00f5nnestunud laadida. Proovi hiljem uuesti.';
const SAVE_PROBLEM = 'Salvestamine eba\u00f5nnestus. Proovi uuesti.';

type Note = 'saving' | 'account' | 'cleared' | 'failed' | null;
export type EbirdNameRowProps = { userId: string | null; icon: ReactNode };

/** true when eBird has been read and has no list of this year under the saved name. */
function useNotFound(userId: string | null): boolean {
  const snapshot = useSyncExternalStore(
    subscribeAutoCrossoutStatus, useCallback(() => (userId ? getAutoCrossoutSnapshot(userId) : null), [userId]),
  );
  return snapshot?.sources?.ebird === 'not_found' && (snapshot.ebirdDays?.total ?? 0) > 0;
}

function NameRow({ userId, icon }: EbirdNameRowProps) {
  const observer = useSyncExternalStore(subscribeEbirdObserver, useCallback(() => getEbirdObserver(userId), [userId]));
  const notFound = useNotFound(userId);
  const [draft, setDraft] = useState<string | null>(null); // null = not edited: the field shows the saved name
  const [note, setNote] = useState<Note>(null);
  const ready = observer.status === 'ready';
  const saved = ready ? observer.name : '';
  const value = draft ?? saved;
  const changed = ready && value.trim().normalize('NFC') !== saved;

  const save = async () => {
    if (!userId || !changed || note === 'saving') return;
    setNote('saving');
    if (!(await saveEbirdObserver(value, userId))) {
      setNote('failed');
      return;
    }
    setDraft(null);
    setNote(value.trim() ? 'account' : 'cleared');
  };

  const problem = observer.status === 'failed' ? LOAD_PROBLEM : note === 'failed' ? SAVE_PROBLEM : null;
  return (
    <div className="px-3.5 py-2.5 flex items-start gap-3 w-full">
      {icon}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="flex-1 min-w-0">
          <div className="font-medium">{TITLE}</div>
          <div className="text-[13px] text-muted-foreground">{TEXT}</div>
        </div>
        <div className="flex gap-2">
          <Input
            value={value}
            onChange={(e) => { setDraft(e.target.value); setNote(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') void save(); }}
            readOnly={note === 'saving'}
            disabled={!ready}
            placeholder="Eesnimi Perenimi"
            aria-label={TITLE}
            autoComplete="name"
            maxLength={120}
          />
          <Button className="shrink-0" onClick={() => void save()} disabled={!changed || note === 'saving'}>
            {note === 'saving' ? 'Salvestan...' : 'Salvesta'}
          </Button>
        </div>
        <p role="status" className="text-[13px] empty:hidden text-primary">
          {note === 'account' && 'Salvestatud sinu kontole.'}
          {note === 'cleared' && 'Nimi eemaldatud.'}
        </p>
        {problem && <p role="alert" className="text-[13px] text-destructive">{problem}</p>}
        {saved && notFound && <p className="text-[13px] text-amber-700 dark:text-amber-400">{NOT_FOUND}</p>}
      </div>
    </div>
  );
}

export function EbirdNameRow({ userId, icon }: EbirdNameRowProps) {
  return <NameRow key={userId} userId={userId} icon={icon} />;
}
