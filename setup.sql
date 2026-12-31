-- Life Dashboard: one private row per signed-in person.
create table if not exists public.dash (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  rev bigint not null default 1,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.dash enable row level security;
revoke all on public.dash from anon, authenticated;
grant select, insert, update on public.dash to authenticated;
create policy "read own" on public.dash for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.dash for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.dash for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
