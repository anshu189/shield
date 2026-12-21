-- Shield: one row per trading day per user.
-- Run in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run again.

create table if not exists public.days (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  date       date        not null,
  data       jsonb       not null default '{}'::jsonb,  -- pair, ticks, weekly, prev, profile, adr, notes
  logged_at  timestamptz,                               -- set when "Save log" is pressed
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.days enable row level security;

-- each signed-in user sees and changes only their own days
drop policy if exists "days: read own"   on public.days;
drop policy if exists "days: add own"    on public.days;
drop policy if exists "days: change own" on public.days;
drop policy if exists "days: delete own" on public.days;

create policy "days: read own"   on public.days for select to authenticated using ((select auth.uid()) = user_id);
create policy "days: add own"    on public.days for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "days: change own" on public.days for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "days: delete own" on public.days for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.days to authenticated;

-- ── usernames ─────────────────────────────────────────────────────────────
-- Sign-up sends a username; this trigger stores it. Sign-in accepts the email
-- or the username (the username is looked up to its email, then the password is checked).

create table if not exists public.profiles (
  user_id    uuid        primary key references auth.users (id) on delete cascade,
  username   text        not null unique,
  created_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-z0-9_.]{3,20}$')
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.profiles to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  if u is not null and u <> '' then
    insert into public.profiles (user_id, username) values (new.id, u);  -- fails the sign-up if the name is taken
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- before sign-up: is the name free?
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;

-- sign-in with a username: the email that belongs to it (null if none)
create or replace function public.email_for_username(p_username text)
returns text language sql stable security definer set search_path = '' as $$
  select u.email from auth.users u
  join public.profiles p on p.user_id = u.id
  where p.username = lower(trim(p_username))
  limit 1;
$$;

revoke all on function public.username_available(text)  from public;
revoke all on function public.email_for_username(text)  from public;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- ── settings ──────────────────────────────────────────────────────────────
-- Preferences live on the profile. The username changes only through
-- change_username() (once every 15 days); the account is deleted through
-- delete_my_account() (its days and profile go with it).

alter table public.profiles add column if not exists username_changed_at timestamptz;
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;

-- the app may change its own preferences, nothing else on the row
drop policy if exists "profiles: change own prefs" on public.profiles;
create policy "profiles: change own prefs" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (prefs) on public.profiles to authenticated;

create or replace function public.change_username(p_username text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := auth.uid();
  u    text := lower(trim(p_username));
  cur  text;
  last timestamptz;
begin
  if me is null then raise exception 'Not signed in.'; end if;
  if u !~ '^[a-z0-9_.]{3,20}$' then
    raise exception 'Username: 3 to 20 characters, lowercase letters, numbers, _ or .';
  end if;
  select username, username_changed_at into cur, last from public.profiles where user_id = me;
  if exists (select 1 from public.profiles where username = u and user_id <> me) then
    raise exception 'That username is taken.';
  end if;
  if cur is null then  -- account made before usernames existed
    insert into public.profiles (user_id, username, username_changed_at) values (me, u, now());
    return now() + interval '15 days';
  end if;
  if cur = u then raise exception 'That is already your username.'; end if;
  if last is not null and last > now() - interval '15 days' then
    raise exception 'You can change your username again on %.', to_char(last + interval '15 days', 'FMDD Mon YYYY');
  end if;
  update public.profiles set username = u, username_changed_at = now() where user_id = me;
  return now() + interval '15 days';
end $$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  delete from auth.users where id = auth.uid();  -- days and profile go with it (on delete cascade)
end $$;

revoke all on function public.change_username(text)  from public;
revoke all on function public.delete_my_account()    from public;
grant execute on function public.change_username(text) to authenticated;
grant execute on function public.delete_my_account()   to authenticated;

-- ── chart images ──────────────────────────────────────────────────────────
-- Private bucket. Each user's files live under "<user id>/<date>/<file>.webp"
-- and only that user can read, add or delete them. The app converts every
-- image to WebP (or JPEG where the browser can't make WebP) before upload.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('charts', 'charts', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "charts: read own"   on storage.objects;
drop policy if exists "charts: add own"    on storage.objects;
drop policy if exists "charts: change own" on storage.objects;
drop policy if exists "charts: delete own" on storage.objects;

create policy "charts: read own" on storage.objects for select to authenticated
  using (bucket_id = 'charts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "charts: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'charts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "charts: change own" on storage.objects for update to authenticated
  using (bucket_id = 'charts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "charts: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'charts' and (storage.foldername(name))[1] = (select auth.uid()::text));
