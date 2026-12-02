-- Run this entire script in Supabase Dashboard > SQL Editor.
create table if not exists public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "Users can read their own StudyFlow data" on public.user_data;
create policy "Users can read their own StudyFlow data"
  on public.user_data for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own StudyFlow data" on public.user_data;
create policy "Users can insert their own StudyFlow data"
  on public.user_data for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own StudyFlow data" on public.user_data;
create policy "Users can update their own StudyFlow data"
  on public.user_data for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Private file bucket. The app stores file contents in this bucket, under
-- <authenticated-user-id>/<generated-file-id>/<original-file-name>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('studyflow-files', 'studyflow-files', false, 8388608)
on conflict (id) do update set public = false, file_size_limit = 8388608;

drop policy if exists "Users can view their own StudyFlow files" on storage.objects;
create policy "Users can view their own StudyFlow files"
  on storage.objects for select to authenticated
  using (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can upload their own StudyFlow files" on storage.objects;
create policy "Users can upload their own StudyFlow files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete their own StudyFlow files" on storage.objects;
create policy "Users can delete their own StudyFlow files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'studyflow-files' and (storage.foldername(name))[1] = auth.uid()::text);
