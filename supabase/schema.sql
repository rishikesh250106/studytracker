-- StudyFlow database setup.
-- Paste this WHOLE file into Supabase Dashboard > SQL Editor > New query, then click Run.
-- It is safe to run more than once (idempotent), so re-run it any time to repair a broken setup.

-- 1. Table: one row per user, all their study data lives in the JSONB column.
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data drop constraint if exists user_data_is_object;
alter table public.user_data add constraint user_data_is_object check (jsonb_typeof(data) = 'object');

-- 2. Keep updated_at correct on the server.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_data_set_updated_at on public.user_data;
create trigger user_data_set_updated_at
  before update on public.user_data
  for each row execute function public.set_updated_at();

-- 3. Row Level Security: a signed-in user can only touch their own row.
alter table public.user_data enable row level security;

-- Explicit grants (newer Supabase projects no longer expose new tables automatically).
revoke all on public.user_data from anon;
grant select, insert, update, delete on public.user_data to authenticated;

drop policy if exists "Users can read their own StudyFlow data" on public.user_data;
create policy "Users can read their own StudyFlow data"
  on public.user_data for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own StudyFlow data" on public.user_data;
create policy "Users can insert their own StudyFlow data"
  on public.user_data for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own StudyFlow data" on public.user_data;
create policy "Users can update their own StudyFlow data"
  on public.user_data for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own StudyFlow data" on public.user_data;
create policy "Users can delete their own StudyFlow data"
  on public.user_data for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Private file bucket. Files are stored as <user-id>/<file-id>/<file-name>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('studyflow-files', 'studyflow-files', false, 8388608)
on conflict (id) do update set public = false, file_size_limit = 8388608;

drop policy if exists "Users can view their own StudyFlow files" on storage.objects;
create policy "Users can view their own StudyFlow files"
  on storage.objects for select to authenticated
  using (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can upload their own StudyFlow files" on storage.objects;
create policy "Users can upload their own StudyFlow files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can delete their own StudyFlow files" on storage.objects;
create policy "Users can delete their own StudyFlow files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 5. Make the Data API pick up the new table immediately.
notify pgrst, 'reload schema';

-- Check: this should return one row named user_data with rowsecurity = true.
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename = 'user_data';
