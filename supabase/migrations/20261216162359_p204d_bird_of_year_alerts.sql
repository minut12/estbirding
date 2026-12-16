create table public.bird_of_year_alerts (
  year int primary key,
  species_name text not null,
  obs_date date not null,
  sent_at timestamptz not null default now(),
  push_result text
);
comment on table public.bird_of_year_alerts is 'P204d: one row per year once the "first bird of the year" push was sent (batch-driver, service role only).';
alter table public.bird_of_year_alerts enable row level security;
revoke all on public.bird_of_year_alerts from anon, authenticated;
insert into public.bird_of_year_alerts (year, species_name, obs_date, push_result)
values (2026, 'Piiritaja', '2026-04-30', 'seeded P204d (no push)');