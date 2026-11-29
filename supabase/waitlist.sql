create table if not exists public.waitlist (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  feature text not null default 'general' check (char_length(feature) <= 40)
);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
grant insert, select on public.waitlist to authenticated;

drop policy if exists "Read own waitlist entry" on public.waitlist;
create policy "Read own waitlist entry" on public.waitlist for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Insert own waitlist entry" on public.waitlist;
create policy "Insert own waitlist entry" on public.waitlist for insert to authenticated
  with check (user_id = (select auth.uid()));
