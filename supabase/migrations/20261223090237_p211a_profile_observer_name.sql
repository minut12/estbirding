-- P211a: the user's Elurikkus observer name moves from localStorage to their own profile row.
-- Users may no longer write their own status; the profile email always follows the login email.
-- Login upserts id, email, display_name (AuthContext ensureProfileAndRole), so those stay writable.

alter table public.profiles
  add column elurikkus_observer text
  constraint profiles_elurikkus_observer_len check (char_length(elurikkus_observer) <= 120);

revoke insert, update on public.profiles from authenticated;
grant insert (id, email, display_name, elurikkus_observer),
      update (id, email, display_name, elurikkus_observer)
  on public.profiles to authenticated;

create function public.profiles_force_login_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    new.email := coalesce(auth.jwt() ->> 'email', case when tg_op = 'UPDATE' then old.email end);
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_force_login_email() from public, anon, authenticated;

create trigger profiles_force_login_email_trigger
  before insert or update on public.profiles
  for each row execute function public.profiles_force_login_email();