create table if not exists public.user_clips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_id uuid not null references public.pages(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  start_s numeric not null check (start_s >= 0),
  end_s numeric not null check (end_s > start_s),
  created_at timestamptz not null default now()
);
create index if not exists user_clips_user_idx on public.user_clips(user_id, page_id);
alter table public.user_clips enable row level security;
drop policy if exists user_clips_sel on public.user_clips;
create policy user_clips_sel on public.user_clips for select using (user_id = auth.uid());
drop policy if exists user_clips_ins on public.user_clips;
create policy user_clips_ins on public.user_clips for insert with check (user_id = auth.uid());
drop policy if exists user_clips_upd on public.user_clips;
create policy user_clips_upd on public.user_clips for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists user_clips_del on public.user_clips;
create policy user_clips_del on public.user_clips for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.user_clips to authenticated;
