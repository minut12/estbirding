// src/features/settings/AutoCrossoutRow.tsx
// P221: cross out the user's own Elurikkus species automatically. Premium; Tase 1 sees the row with a lock.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import { supabase } from '@/integrations/supabase/client';
import {
  AUTO_CROSSOUT_STATUS_EVENT, clearAutoCrossout, getAutoCrossoutSnapshot, refreshAutoCrossout,
  refreshAutoCrossoutIfStale, watchAutoCrossout, type AutoCrossoutSnapshot,
} from '@/lib/autoCrossout';
import {
  ELURIKKUS_OBSERVER_EVENT, ELURIKKUS_OBSERVER_SAVED_EVENT, loadElurikkusObserver,
} from '@/lib/elurikkusObserver';

const TITLE = 'Kriipsuta n\u00e4htud liigid automaatselt l\u00e4bi';
const TEXT = 'Kui lisad vaatluse Elurikkusesse, kriipsutab rakendus liigi Linnuliigid ja Euroopa kaardil ise l\u00e4bi. '
  + 'Selleks v\u00f5ib kuluda kuni 6 tundi. K\u00e4sitsi tagasi toodud liike ei muudeta.';
const LOCK_TEXT = 'Premiumiga kriipsutab rakendus sinu t\u00e4navu n\u00e4htud liigid Linnuliigid ja Euroopa kaardil ise l\u00e4bi. '
  + 'Tellimine tuleb peagi.';
const NO_NAME = 'Lisa enne oma Elurikkuse vaatleja nimi.';
const NOT_FOUND = 'Elurikkusest ei leitud selle nimega vaatlusi. Kontrolli nime, ka suurt\u00e4hti.';
const FAILED = 'Vaatluste laadimine eba\u00f5nnestus.';
const LOAD_PROBLEM = 'Valikuid ei \u00f5nnestunud laadida. Proovi hiljem uuesti.';
const SAVE_PROBLEM = 'Salvestamine eba\u00f5nnestus. Proovi uuesti.';

function statusText({ state, count, problem }: AutoCrossoutSnapshot): string | null {
  if (problem !== null || state === 'failed' || state === 'busy') return FAILED;
  if (state === 'loading') return 'Loen sinu vaatlusi';
  if (state === 'not_found' || state === 'invalid_name') return NOT_FOUND;
  if (state === 'ok' && count !== null) return `T\u00e4navu n\u00e4htud: ${count} ${count === 1 ? 'liik' : 'liiki'}`;
  return null;
}

async function loadSetting(userId: string): Promise<boolean | null> {
  try {
    const { data, error } = await supabase.from('profiles').select('auto_crossout').eq('id', userId).maybeSingle();
    return error || !data ? null : data.auto_crossout;
  } catch {
    return null;
  }
}

async function saveSetting(userId: string, on: boolean): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('profiles').update({ auto_crossout: on }).eq('id', userId).select('id');
    return !error && !!data && data.length > 0;
  } catch {
    return false;
  }
}

function subscribeStatus(onChange: () => void): () => void {
  window.addEventListener(AUTO_CROSSOUT_STATUS_EVENT, onChange);
  return () => window.removeEventListener(AUTO_CROSSOUT_STATUS_EVENT, onChange);
}

function subscribeObserver(onChange: () => void): () => void {
  window.addEventListener(ELURIKKUS_OBSERVER_EVENT, onChange);
  window.addEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onChange);
  return () => {
    window.removeEventListener(ELURIKKUS_OBSERVER_EVENT, onChange);
    window.removeEventListener(ELURIKKUS_OBSERVER_SAVED_EVENT, onChange);
  };
}

type RowFrameProps = { icon: ReactNode; pill?: ReactNode; control: ReactNode; children?: ReactNode };

function RowFrame({ icon, pill, control, children }: RowFrameProps) {
  return (
    <div className="min-h-[58px] px-3.5 py-2.5 flex items-start gap-3 w-full">
      {icon}
      <div className="flex-1 min-w-0">
        <div className="font-medium">{TITLE}{pill}</div>
        <p className="text-[13px] text-muted-foreground">{TEXT}</p>
        {children}
      </div>
      {control}
    </div>
  );
}

function LockedRow({ icon }: { icon: ReactNode }) {
  const [lockOpen, setLockOpen] = useState(false);
  return (
    <>
      <RowFrame
        icon={icon}
        pill={<span className="ml-2 inline-block rounded-full bg-amber-100 text-amber-800 text-xs font-semibold px-2 py-0.5">Premium</span>}
        control={(
          <button
            type="button"
            className="w-11 h-11 -mr-2 grid place-items-center shrink-0 rounded-[10px] text-amber-800 dark:text-amber-400"
            aria-label={`${TITLE}: ainult Premium`}
            onClick={() => setLockOpen(true)}
          >
            <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        )}
      />
      <PremiumLockSheet open={lockOpen} onOpenChange={setLockOpen} title={TITLE} body={LOCK_TEXT} />
    </>
  );
}

function SwitchRow({ icon, userId }: { icon: ReactNode; userId: string }) {
  const [on, setOn] = useState<boolean | null>(null); // null = not loaded
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<'load' | 'save' | null>(null);
  const mounted = useRef(true);
  const observer = useSyncExternalStore(subscribeObserver, loadElurikkusObserver);
  const snapshot = useSyncExternalStore(subscribeStatus, useCallback(() => getAutoCrossoutSnapshot(userId), [userId]));

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const stopWatching = watchAutoCrossout(userId);
    void loadSetting(userId).then((saved) => {
      if (cancelled) return;
      setOn(saved);
      setProblem(saved === null ? 'load' : null);
      if (!saved) return;
      // 'off' is an answer from before the setting was switched on, perhaps on another device.
      if (getAutoCrossoutSnapshot(userId).state === 'off') void refreshAutoCrossout(userId);
      else void refreshAutoCrossoutIfStale(userId);
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      stopWatching();
    };
  }, [userId]);

  const toggle = async (next: boolean) => {
    if (on === null || saving) return;
    const before = on;
    setOn(next);
    setSaving(true);
    setProblem(null);
    const saved = await saveSetting(userId, next);
    if (saved && next) void refreshAutoCrossout(userId);
    if (saved && !next) clearAutoCrossout(userId);
    if (!mounted.current) return;
    setSaving(false);
    if (saved) return;
    setOn(before);
    setProblem('save');
  };

  const noName = !observer.trim() || snapshot.state === 'no_name';
  const status = on && !noName ? statusText(snapshot) : null;
  return (
    <RowFrame
      icon={icon}
      control={(
        <Switch
          checked={on === true}
          onCheckedChange={(next) => { void toggle(next); }}
          disabled={on === null || noName}
          aria-busy={saving}
          aria-label={TITLE}
        />
      )}
    >
      {noName && <p className="text-[13px] text-amber-700 dark:text-amber-400 mt-1">{NO_NAME}</p>}
      <p role="status" className="text-[13px] text-primary mt-1 empty:hidden">{status}</p>
      {problem && (
        <p role="alert" className="text-[13px] text-destructive mt-1">{problem === 'load' ? LOAD_PROBLEM : SAVE_PROBLEM}</p>
      )}
    </RowFrame>
  );
}

export type AutoCrossoutRowProps = {
  /** Tase 1: the row is shown, the switch is replaced by a lock and nothing is read. */
  locked: boolean;
  userId: string | null;
  icon: ReactNode;
};

export function AutoCrossoutRow({ locked, userId, icon }: AutoCrossoutRowProps) {
  if (locked) return <LockedRow icon={icon} />;
  return userId ? <SwitchRow key={userId} icon={icon} userId={userId} /> : null;
}
