// src/features/sightings/SightingForm.tsx
// P227e: "Kontrolli ja lisa". The admin checks every field; the post stands next to them.
import { useState } from 'react';
import { ExternalLink, ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { inputFromForm, missing, placeToSave, type FormState } from './sightingFormState';
import { saveSighting, SightingError, type Choice } from './sightingsApi';
import { T } from './sightingText';
import { BIG, Field, FIELD, FOCUS } from './parts';
import { PlaceField } from './PlaceField';
import { SpeciesField } from './SpeciesField';

const noticeOf = (warnings: readonly string[]) =>
  (warnings.includes('ai_unavailable') ? T.noAi : warnings.includes('no_bird') ? T.noBird : warnings.includes('abroad') ? T.abroad : warnings.includes('picture_unread') ? T.noPicture : null);

type SightingFormProps = {
  initial: FormState;
  today: string;
  avatars: Record<string, string>;
  /** While it is being saved the sheet must stay open, or a failure would go unseen. */
  onBusy: (busy: boolean) => void;
  onSaved: (id: string, isNew: boolean) => void;
  /** The same post was added meanwhile. */
  onExisting: (id: string) => void;
  /** Reads the post again from a screenshot, because the comments often say more. */
  onShot?: (current: FormState) => void;
  onCancel: () => void;
};

export function SightingForm({ initial, today, avatars, onBusy, onSaved, onExisting, onShot, onCancel }: SightingFormProps) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const change = (next: Partial<FormState>) => setForm((f) => ({ ...f, ...next }));
  const pick = (c: Choice) => change({ picked: c.name, choices: form.choices.some((o) => o.name === c.name) ? form.choices : [...form.choices, c] });
  const wait = missing(form, today);

  const save = async () => {
    setSaving(true);
    onBusy(true);
    setProblem('');
    try {
      const { id, duplicate } = await saveSighting(inputFromForm(form));
      onBusy(false);
      if (duplicate) onExisting(id);
      else onSaved(id, !form.id);
    } catch (e) {
      onBusy(false);
      setProblem(e instanceof SightingError && e.code === 'forbidden' ? T.noAccess : T.failed);
      setSaving(false);
    }
  };

  const label = form.id ? T.saveEdit : placeToSave(form).kind === 'none' ? T.saveNoPlace : T.save;
  return (
    <>
      <div className={cn('grid gap-4 px-5 pb-5 pt-4', form.text && 'min-[901px]:grid-cols-[300px_minmax(0,1fr)] min-[901px]:items-start min-[901px]:gap-7')}>
        {form.text ? (
          <div className="flex min-w-0 flex-col gap-3.5">
            <section className="rounded-xl bg-muted px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <h3 className="text-[13px] font-semibold">{T.textLabel}</h3>
                <PostLink url={form.link} />
              </div>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-[14.5px] leading-normal [overflow-wrap:anywhere] min-[901px]:max-h-80">{form.text}</p>
            </section>
            {onShot && (
              <div className="hidden min-[901px]:block">
                <Button type="button" variant="outline" disabled={saving} onClick={() => onShot(form)} className={cn(BIG, 'w-full text-[14px]')}><ImageIcon aria-hidden="true" />{T.addShot}</Button>
                <p className="mt-2 text-[13px] leading-snug text-foreground/75">{T.shotHint}</p>
              </div>
            )}
          </div>
        ) : <PostLink url={form.link} />}
        <div className="flex min-w-0 flex-col gap-4">
          <p role="status" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-900 empty:hidden dark:bg-amber-950/40 dark:text-amber-200">{noticeOf(form.warnings)}</p>
          <SpeciesField form={form} day={initial.date || today} avatars={avatars} onPick={pick} onReopen={() => change({ sure: false, hint: T.changePick })} />
          <div className="grid grid-cols-2 gap-3">
            <Field id="sighting-date" label={T.date} hint={form.date === initial.date && !form.id && !form.manual && (form.date ? (form.dateFrom === 'text' ? T.dateText : T.datePost) : T.dateMissing)}>
              <input id="sighting-date" type="date" value={form.date} min="2000-01-01" max={today} onChange={(e) => change({ date: e.target.value })} className={cn(FIELD, FOCUS)} />
            </Field>
            <Field id="sighting-count" label={T.count}>
              <input id="sighting-count" type="text" inputMode="numeric" value={form.count} onChange={(e) => change({ count: e.target.value.replace(/\D/g, '').slice(0, 6) })} autoComplete="off" className={cn(FIELD, FOCUS)} />
            </Field>
          </div>
          <PlaceField form={form} onChange={change} />
          <Field id="sighting-note" label={T.note}>
            <input id="sighting-note" type="text" value={form.note} maxLength={300} placeholder={T.noteHint} onChange={(e) => change({ note: e.target.value })} autoComplete="off" className={cn(FIELD, FOCUS)} />
          </Field>
        </div>
      </div>
      <div className="sticky bottom-0 border-t border-border bg-card px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3 min-[901px]:pb-3.5">
        <p role="alert" className="mb-2 text-[14px] font-medium text-destructive empty:hidden">{problem}</p>
        <div className="flex gap-2.5 min-[901px]:justify-end">
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className={BIG}>{T.cancel}</Button>
          <Button type="button" disabled={saving || wait !== null} onClick={() => { void save(); }} className={cn(BIG, 'flex-1 disabled:bg-muted disabled:text-foreground/75 disabled:opacity-100 min-[901px]:min-w-44 min-[901px]:flex-none')}>
            {saving ? T.saving : wait ?? label}
          </Button>
        </div>
      </div>
    </>
  );
}

function PostLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cn('inline-flex min-h-9 items-center gap-1.5 justify-self-start rounded text-[13px] font-semibold text-primary', FOCUS)}>
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />{T.openPost}
    </a>
  );
}
