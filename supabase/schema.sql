-- Community Connect: run this whole file once in Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('message','livestream','social','media','recap')),
  title text not null check (char_length(title) between 1 and 140),
  body text not null default '',
  url text check (url is null or url ~* '^https?://'),
  media_url text check (media_url is null or media_url ~* '^https?://'),
  status text not null default 'draft' check (status in ('draft','published')),
  stream_status text check (stream_status in ('scheduled','live','ended')),
  starts_at timestamptz,
  event_date date,
  author_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists posts_status_created_idx on public.posts (status, created_at desc);

create table if not exists public.social_links (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 40),
  url text not null check (url ~* '^https?://'),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role) values (new.id, 'member') on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.social_links enable row level security;

-- Profiles: a user can only read their own row. Nobody can change roles from the app.
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());

-- Posts: everyone reads published posts; admins read everything and do all writes.
drop policy if exists "read posts" on public.posts;
create policy "read posts" on public.posts for select to anon, authenticated using (status = 'published' or public.is_admin());
drop policy if exists "admin insert posts" on public.posts;
create policy "admin insert posts" on public.posts for insert to authenticated with check (public.is_admin() and author_id = auth.uid());
drop policy if exists "admin update posts" on public.posts;
create policy "admin update posts" on public.posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete posts" on public.posts;
create policy "admin delete posts" on public.posts for delete to authenticated using (public.is_admin());

-- Social links: public read, admin write.
drop policy if exists "read links" on public.social_links;
create policy "read links" on public.social_links for select to anon, authenticated using (true);
drop policy if exists "admin write links" on public.social_links;
create policy "admin write links" on public.social_links for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Live updates for the feed
do $$ begin
  alter publication supabase_realtime add table public.posts;
exception when duplicate_object then null; end $$;

-- Picture storage (public bucket, 5 MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "public view media" on storage.objects;
create policy "public view media" on storage.objects for select to anon, authenticated using (bucket_id = 'community-media');
drop policy if exists "admin upload media" on storage.objects;
create policy "admin upload media" on storage.objects for insert to authenticated with check (bucket_id = 'community-media' and public.is_admin());
drop policy if exists "admin delete media" on storage.objects;
create policy "admin delete media" on storage.objects for delete to authenticated using (bucket_id = 'community-media' and public.is_admin());

-- AFTER you create your own account (Authentication > Users), make yourself admin:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@EXAMPLE.COM');
