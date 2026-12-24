// src/lib/protectedExact.ts
// P209c: exact places of protected species for admins. Public tables, functions and RPCs return only the
// ~11 km square; the originals come from admin-checked RPCs and from POST calls with the admin's own session.
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

const FUNCTIONS = ['get-elurikkus-recent-obs', 'get-elurikkus-history'] as const;
const RPCS = ['get_kevadranne_v2', 'get_observer_latest_obs_v2', 'get_species_rarity_records_v2'] as const;
type FunctionName = (typeof FUNCTIONS)[number];
type RpcName = (typeof RPCS)[number];
type ReportTable = 'vaatluste_raport' | 'elurikkus_raport' | 'toenaosus_raport';
type JsonObject = Record<string, unknown>;

export type ProtectedExactRequest =
  | { kind: 'saved'; reqId: number }
  | { kind: 'fn'; reqId: number; name: FunctionName; query: string }
  | { kind: 'rpc'; reqId: number; name: RpcName; args: JsonObject };

const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);
// supabase.rpc is typed per function name; these calls pick the name at run time.
const callRpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: JsonObject,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

/** Null unless the message is a well-formed request from a map iframe. */
export function parseProtectedExactRequest(message: unknown): ProtectedExactRequest | null {
  if (!isObject(message) || message.type !== 'PROTECTED_EXACT_REQUEST') return null;
  const { reqId, kind, name } = message;
  if (typeof reqId !== 'number' || !Number.isInteger(reqId)) return null;
  if (kind === 'saved') return { kind, reqId };
  const fn = FUNCTIONS.find((f) => f === name);
  if (kind === 'fn' && fn && typeof message.query === 'string' && /^(\?.*)?$/.test(message.query)) {
    return { kind, reqId, name: fn, query: message.query };
  }
  const rpc = RPCS.find((r) => r === name);
  if (kind === 'rpc' && rpc && isObject(message.args)) return { kind, reqId, name: rpc, args: message.args };
  return null;
}

const SAVED_TTL_MS = 60_000;
let saved: { at: number; value: Promise<JsonObject | null> } | null = null;

/** The saved originals (get_protected_exact), shared by the calls a map or Ulevaade makes while opening. */
function loadSaved(): Promise<JsonObject | null> {
  if (!saved || Date.now() - saved.at > SAVED_TTL_MS) {
    const value = Promise.resolve(callRpc('get_protected_exact'))
      .then(({ data, error }) => (!error && isObject(data) ? data : null))
      .catch(() => null);
    saved = { at: Date.now(), value };
    void value.then((v) => { if (v === null && saved?.value === value) saved = null; });
  }
  return saved.value;
}

/** Call only for admins; the server checks the role again. Null means: keep the public answer. */
export async function answerProtectedExact(req: ProtectedExactRequest): Promise<Json | null> {
  try {
    if (req.kind === 'saved') return (await loadSaved()) as Json | null;
    const { data, error } = req.kind === 'fn'
      ? await supabase.functions.invoke(req.name + req.query, { method: 'POST', body: {} })
      : await callRpc(req.name, req.args);
    return error || data === undefined ? null : (data as Json | null);
  } catch {
    return null;
  }
}

/** The admin's original of a report row, when the saved one is the same report. */
export async function withExactReport<T extends { id?: unknown } | null>(table: ReportTable, row: T, isAdmin: boolean): Promise<T> {
  if (!isAdmin || !row) return row;
  const exact = (await loadSaved())?.[table];
  return isObject(exact) && exact.id !== undefined && exact.id === row.id ? { ...row, ...exact } : row;
}

/** Sign-out or another account must not reuse the admin's copy. */
export function forgetProtectedExact(): void {
  saved = null;
}
