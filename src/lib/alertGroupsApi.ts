// src/lib/alertGroupsApi.ts
// P210b: the user's rarity alert groups. The server checks Premium on every save and every send.
import { supabase } from '@/config/supabaseClient';

export type AlertGroup = 'new' | 'mega' | 'super' | 'near';
type Result = { groups: AlertGroup[]; error: null } | { groups: null; error: string };

const ALL: readonly AlertGroup[] = ['new', 'mega', 'super', 'near'];
const clean = (v: unknown): AlertGroup[] => (Array.isArray(v) ? ALL.filter((g) => v.includes(g)) : []);

export async function getAlertGroups(): Promise<Result> {
  const { data, error } = await supabase.rpc('alert_groups_get');
  return error ? { groups: null, error: error.message } : { groups: clean(data), error: null };
}

export async function setAlertGroups(groups: AlertGroup[]): Promise<Result> {
  const { data, error } = await supabase.rpc('alert_groups_set', { p_groups: groups });
  return error ? { groups: null, error: error.message } : { groups: clean(data), error: null };
}
