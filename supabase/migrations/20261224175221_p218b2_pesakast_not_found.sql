-- P218b2: Elurikkus treats capital letters in the observer name as different: "Mari Mets" finds records, "mari mets" none.
-- An answer of 0 records no longer hides the saved history, and the page gets the state 'not_found' (check the name).
-- Two one-line changes to the functions of P218b; everything else in them stays as it is.

set local lock_timeout = '5s';

do $x$
declare
  d text;
  a constant text := 'x.total <= 5000';
  b constant text := 'when f.total is null then ''failed'' else ''ok'' end';
begin
  d := pg_get_functiondef('public._pesakast_data(text)'::regprocedure);
  if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'P218b2: anchor in _pesakast_data'; end if;
  execute replace(d, a, 'x.total between 1 and 5000');

  d := pg_get_functiondef('public.get_my_pesakast()'::regprocedure);
  if length(d) - length(replace(d, b, '')) <> length(b) then raise exception 'P218b2: anchor in get_my_pesakast'; end if;
  execute replace(d, b, 'when f.total is null then ''failed'' when f.total = 0 then ''not_found'' else ''ok'' end');
end $x$;