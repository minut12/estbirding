// src/features/settings/RarityAlertsSection.tsx
// P210b: rarity alert groups. Premium; Tase 1 sees the rows with a lock.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { PremiumLockSheet } from '@/features/auth/PremiumLockSheet';
import { type AlertGroup, getAlertGroups, setAlertGroups } from '@/lib/alertGroupsApi';

type Row = { readonly id: AlertGroup; readonly title: string; readonly sub: string };

const ROWS: readonly Row[] = [
  { id: 'new', title: 'Eestile uus liik', sub: 'Liik, mida pole Eestis varem kohatud' },
  { id: 'mega', title: 'Megaharuldused', sub: 'N\u00e4iteks kaeluskotkas ja tundrar\u00fc\u00fct' },
  { id: 'super', title: 'Superharuldused', sub: 'N\u00e4iteks v\u00f6\u00f6tkakk ja v\u00e4lja-v\u00e4ikel\u00f5oke' },
  { id: 'near', title: 'Haruldused naabermaades', sub: 'Mega- ja superharuldused Eesti l\u00e4hedal' },
];

export type RarityAlertsSectionProps = {
  /** Tase 1: rows are shown, switches are replaced by a lock. */
  locked: boolean;
  /** Notifications are on in this device; without them the switches are off and disabled. */
  deviceOn: boolean;
  /** The browser cannot show notifications at all. */
  unsupported: boolean;
};

export function RarityAlertsSection({ locked, deviceOn, unsupported }: RarityAlertsSectionProps) {
  const [groups, setGroups] = useState<AlertGroup[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<'load' | 'save' | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    if (!locked && deviceOn) {
      void getAlertGroups().then((r) => {
        if (!mounted.current) return;
        setGroups(r.groups);
        setProblem(r.error === null ? null : 'load');
      });
    }
    return () => { mounted.current = false; };
  }, [locked, deviceOn]);

  const toggle = async (id: AlertGroup, on: boolean) => {
    if (!groups || saving) return;
    const before = groups;
    const next = on ? [...before, id] : before.filter((g) => g !== id);
    setGroups(next);
    setSaving(true);
    setProblem(null);
    const r = await setAlertGroups(next);
    if (!mounted.current) return;
    setSaving(false);
    setGroups(r.groups ?? before);
    if (r.error !== null) setProblem('save');
  };

  const note: ReactNode = problem === 'load'
    ? <>Valikuid ei &otilde;nnestunud laadida. Proovi hiljem uuesti.</>
    : problem === 'save'
      ? <>Salvestamine eba&otilde;nnestus. Proovi uuesti.</>
      : null;

  return (
    <section>
      <div className="flex items-center justify-between ml-1 mr-1 mb-2">
        <h3 className="text-[13px] font-semibold text-muted-foreground">Harulduste teated</h3>
        {locked && <span className="rounded-full bg-amber-100 text-amber-800 text-xs font-semibold px-2 py-0.5">Premium</span>}
      </div>
      <div className="rounded-[14px] border border-border bg-card overflow-hidden divide-y divide-border">
        {ROWS.map((r) => {
          const disabled = !deviceOn || groups === null;
          return (
            <div key={r.id} className="min-h-[58px] px-3.5 py-2.5 flex items-center gap-3 w-full">
              <div className="flex-1 min-w-0">
                <div className={`font-medium ${!locked && disabled ? 'text-muted-foreground' : ''}`}>{r.title}</div>
                <p className="text-[13px] text-muted-foreground">{r.sub}</p>
              </div>
              {locked ? (
                <button
                  type="button"
                  className="w-11 h-11 -mr-2 grid place-items-center shrink-0 rounded-[10px] text-amber-800 dark:text-amber-400"
                  aria-label={`${r.title}: ainult Premium`}
                  onClick={() => setLockOpen(true)}
                >
                  <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
                </button>
              ) : (
                <Switch
                  checked={!disabled && groups.includes(r.id)}
                  onCheckedChange={(on) => { void toggle(r.id, on); }}
                  disabled={disabled}
                  aria-busy={saving}
                  aria-label={r.title}
                />
              )}
            </div>
          );
        })}
      </div>
      <p role="status" className="text-[13px] text-destructive mx-1 mt-2 empty:hidden">{note}</p>
      {!locked && unsupported && (
        <p className="text-[13px] text-amber-700 dark:text-amber-400 mx-1 mt-2">
          Selles brauseris teavitused ei t&ouml;&ouml;ta. iPhone&apos;is lisa EstBirds enne avakuvale.
        </p>
      )}
      <p className="text-[13px] text-muted-foreground mx-1 mt-2.5 text-pretty">
        Eestis saad sama liigi kohta samas maakonnas kuni kaks teadet p&auml;evas. Kui liik leitakse uues maakonnas,
        saad teate kohe. Kaitsealuse liigi puhul n&auml;ed ainult maakonda.
      </p>
      <PremiumLockSheet
        open={lockOpen}
        onOpenChange={setLockOpen}
        title={<>Harulduste teated</>}
        body={<>Premiumiga saad teate, kui Eestis on n&auml;htud uut liiki, mega- v&otilde;i superharuldust. Tellimine tuleb peagi.</>}
      />
    </section>
  );
}
