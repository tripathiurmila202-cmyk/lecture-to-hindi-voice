create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Users read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "Users add own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Users edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, ''), '@', 1), ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  kind text not null default 'video' check (kind in ('video', 'short')),
  source text not null check (source in ('youtube', 'link', 'upload')),
  title text not null default '',
  url text,
  storage_path text,
  video_key text not null,
  target_lang text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, video_key, target_lang)
);
grant select, insert, update, delete on public.library_items to authenticated;
grant all on public.library_items to service_role;
alter table public.library_items enable row level security;
create policy "Users read own library" on public.library_items for select to authenticated using (user_id = auth.uid());
create policy "Users add to own library" on public.library_items for insert to authenticated with check (user_id = auth.uid());
create policy "Users edit own library" on public.library_items for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users delete from own library" on public.library_items for delete to authenticated using (user_id = auth.uid());

create table public.transcripts (
  video_key text primary key,
  source_lang text not null default '',
  timed boolean not null default true,
  pieces jsonb not null,
  created_at timestamptz not null default now()
);
grant all on public.transcripts to service_role;
alter table public.transcripts enable row level security;

create table public.translation_pieces (
  video_key text not null,
  target_lang text not null,
  idx integer not null,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (video_key, target_lang, idx)
);
grant all on public.translation_pieces to service_role;
alter table public.translation_pieces enable row level security;

create table public.dub_audio (
  video_key text not null,
  target_lang text not null,
  voice text not null,
  idx integer not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  primary key (video_key, target_lang, voice, idx)
);
grant all on public.dub_audio to service_role;
alter table public.dub_audio enable row level security;

create policy "Users read own videos" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users upload own videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own videos" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);