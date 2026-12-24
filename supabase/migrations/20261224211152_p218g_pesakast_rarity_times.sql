-- P218g: Pesakast, a user's own rarities also say how many times the species was recorded in total.
-- Two small additions in _pesakast_data; everything else stays as it is.

set local lock_timeout = '5s';

do $x$
declare
  d text := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  a1 constant text := 'min(d) as first_d, count(distinct d)::int as days,';
  b1 constant text := 'min(d) as first_d, count(*)::int as times, count(distinct d)::int as days,';
  a2 constant text := '''date'', first_d, ''days'', days,';
  b2 constant text := '''date'', first_d, ''times'', times, ''days'', days,';
begin
  if length(d) - length(replace(d, a1, '')) <> length(a1) then raise exception 'P218g: anchor 1 in _pesakast_data'; end if;
  if length(d) - length(replace(d, a2, '')) <> length(a2) then raise exception 'P218g: anchor 2 in _pesakast_data'; end if;
  execute replace(replace(d, a1, b1), a2, b2);
end $x$;
