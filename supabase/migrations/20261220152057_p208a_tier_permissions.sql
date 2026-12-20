-- P208a: tier permissions. Tase 2 (user_level_2) and admin get Rariliin, premium Ulevaade tabs and all news sources.
insert into public.role_permissions (role, permission_key)
select r::public.app_role, k
from (values ('user_level_2'), ('admin')) a(r)
cross join (values ('maps.view.rariliin'), ('overview.premium'), ('news.all')) b(k)
on conflict (role, permission_key) do nothing;