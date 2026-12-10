// P196c: push alerts are sent only for the species the user switched the bell on
// for (bm_notify_species + speciesMeta notify:true). There is no automatic rare
// list any more. Reconcile never writes an empty list: species null = keep the
// stored one.
import { normalizeSpeciesName } from '@/lib/textNormalize';

const NOTIFY_SPECIES_KEY = 'bm_notify_species';
const SPECIES_META_KEY = 'estbirding.speciesMeta.v1';

/**
 * Repair mojibake (the iframe's bell keys have arrived as `V\u00c3\u00a4rbr\u00c3\u00bcdi` before)
 * and put the result in canonical NFC, so the same species from two sources
 * dedupes to one entry. NOT slugifySpeciesKey: that is lossy (`varbrudi`) and
 * the EF matches subscribed_species against real snapshot names.
 */
function normalizeSpecies(name: string): string {
  return normalizeSpeciesName(name).normalize('NFC');
}

/** The bell list the linnuliigid map maintains. Tolerates missing/garbage JSON. */
function readBellSpecies(): string[] {
  const out: string[] = [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(NOTIFY_SPECIES_KEY) || '[]');
    if (!Array.isArray(parsed)) return out;
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const name = normalizeSpecies(item);
      if (name) out.push(name);
    }
  } catch {
    // Garbage in localStorage is not an error here - the other sources cover us.
  }
  return out;
}

/** Species carrying notify === true in the shared speciesMeta blob. */
function readMetaNotifySpecies(): string[] {
  const out: string[] = [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SPECIES_META_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    for (const [name, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      if ((entry as { notify?: unknown }).notify !== true) continue;
      const normalized = normalizeSpecies(name);
      if (normalized) out.push(normalized);
    }
  } catch {
    // Same as above.
  }
  return out;
}

/** Bell species from both local sources, NFC-normalized and deduped. */
export function buildBellSpecies(): string[] {
  return Array.from(new Set<string>([...readBellSpecies(), ...readMetaNotifySpecies()]));
}

/** "<iOS|Android|Desktop> - <host>", same format as public/sw.js and the linnuliigid iframe. */
export function formatDeviceLabel(ua: string, host: string): string {
  const platform = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Desktop';
  return `${platform} - ${host}`;
}

export type ReconcileUpsertArgs = {
  endpoint: string;
  p256dh: string;
  auth: string;
  species: string[] | null;
  deviceLabel: string;
};

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) if (!b.has(item)) return false;
  return true;
}

/**
 * Keys and label are always re-saved. The species list is sent only when the
 * bell set is non-empty and differs from the stored one; otherwise null.
 */
export function planReconcileUpsert(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  bell: readonly string[];
  stored: readonly string[] | null;
  deviceLabel: string;
}): ReconcileUpsertArgs {
  const bellSet = new Set(input.bell);
  const storedSet = new Set((input.stored ?? []).map(normalizeSpecies).filter((s) => s !== ''));
  const species = bellSet.size > 0 && !sameSet(bellSet, storedSet) ? [...input.bell] : null;
  return {
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    species,
    deviceLabel: input.deviceLabel,
  };
}
