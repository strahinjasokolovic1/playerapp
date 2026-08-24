create table if not exists public.ibo_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text,
  last_login_at timestamptz default now(),
  created_at timestamptz default now()
);

create table if not exists public.ibo_remote_sessions (
  id text primary key,
  last_command jsonb,
  pending_login jsonb,
  last_login_ack_id text,
  updated_at timestamptz default now()
);

alter table public.ibo_profiles enable row level security;
alter table public.ibo_remote_sessions enable row level security;

drop policy if exists ibo_profiles_own on public.ibo_profiles;
create policy ibo_profiles_own on public.ibo_profiles
  for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists ibo_remote_sessions_by_id on public.ibo_remote_sessions;
create policy ibo_remote_sessions_by_id on public.ibo_remote_sessions
  for all
  using (true)
  with check (true);

revoke all on table public.ibo_profiles from anon;
grant select, insert, update, delete on table public.ibo_profiles to authenticated;
grant select, insert, update, delete on table public.ibo_remote_sessions to anon, authenticated;

alter table public.ibo_remote_sessions replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ibo_remote_sessions'
  ) then
    alter publication supabase_realtime add table public.ibo_remote_sessions;
  end if;
end $$;
