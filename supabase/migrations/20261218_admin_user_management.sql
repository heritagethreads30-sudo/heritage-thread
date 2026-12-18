-- Heritage Thread admin user directory and account restriction controls.
-- Run once in Supabase SQL Editor after reviewing. Does not alter auth credentials.
begin;

create table if not exists public.user_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_blocked boolean not null default false,
  blocked_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_access enable row level security;
revoke all on public.user_access from anon, authenticated;

create or replace function public.is_blocked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select ua.is_blocked
    from public.user_access ua
    where ua.user_id = auth.uid()
  ), false);
$$;

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  full_name text,
  is_blocked boolean,
  blocked_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  return query
  select u.id,
         u.email::text,
         u.created_at,
         u.last_sign_in_at,
         coalesce(p.full_name, u.raw_user_meta_data ->> 'full_name') as full_name,
         coalesce(ua.is_blocked, false) as is_blocked,
         ua.blocked_at
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.user_access ua on ua.user_id = u.id
  order by u.created_at desc;
end;
$$;

create or replace function public.admin_set_user_blocked(p_user_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'A user ID is required.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot block your own administrator account.';
  end if;
  if exists (select 1 from public.admins a where a.user_id = p_user_id) then
    raise exception 'Administrator accounts cannot be blocked here.';
  end if;

  insert into public.user_access(user_id, is_blocked, blocked_at, updated_at)
  values (p_user_id, p_blocked, case when p_blocked then pg_catalog.now() else null end, pg_catalog.now())
  on conflict (user_id) do update
    set is_blocked = excluded.is_blocked,
        blocked_at = excluded.blocked_at,
        updated_at = pg_catalog.now();
end;
$$;

revoke all on function public.is_blocked() from public, anon;
grant execute on function public.is_blocked() to authenticated;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
revoke all on function public.admin_set_user_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_blocked(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
