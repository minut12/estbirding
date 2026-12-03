-- P190a: per-species summary for the Toenaosus list popup, written by compute-ennustus (listSummary.ts).
alter table public.ennustus_cache add column if not exists list_summary jsonb;
comment on column public.ennustus_cache.list_summary is 'P190 Toenaosus list: v1 {m, cs, top, at, yrs, mo, rc, n30, fresh}; null when the species has no rate meta';