create table if not exists public.user_data (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;
revoke all on public.user_data from public, anon, authenticated;
grant select, insert, update on public.user_data to authenticated;

drop policy if exists "Read own app data" on public.user_data;
create policy "Read own app data" on public.user_data for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Insert own app data" on public.user_data;
create policy "Insert own app data" on public.user_data for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "Update own app data" on public.user_data;
create policy "Update own app data" on public.user_data for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
