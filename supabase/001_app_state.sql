-- Studio accounts: one private row per user per app (Stub, Rep, ...).
create table if not exists public.app_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null check (app ~ '^[a-z0-9-]{2,32}$'),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, app)
);

alter table public.app_state enable row level security;

create policy "read own" on public.app_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own" on public.app_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own" on public.app_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own" on public.app_state for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.touch_app_state() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists app_state_touch on public.app_state;
create trigger app_state_touch before insert or update on public.app_state
for each row execute function public.touch_app_state();

-- In-app "Delete account" (required by Apple): removes the user and, by cascade, all their app data.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
