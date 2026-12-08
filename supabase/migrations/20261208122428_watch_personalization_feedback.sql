-- Personnalisation de la veille : apprentissage à partir des choix éditoriaux.
create table if not exists public.watch_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  watch_item_id uuid references public.watch_items(id) on delete cascade,
  watch_source_id uuid references public.watch_sources(id) on delete cascade,
  action text not null check (action in ('ignored','kept','source_added')),
  item_title text,
  publisher text,
  topic text,
  tokens text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint watch_feedback_target_check check (watch_item_id is not null or watch_source_id is not null)
);
create index if not exists watch_feedback_user_created_idx on public.watch_feedback(user_id, created_at desc);
create index if not exists watch_feedback_user_action_idx on public.watch_feedback(user_id, action);
alter table public.watch_feedback enable row level security;
drop policy if exists "editors read watch feedback" on public.watch_feedback;
create policy "editors read watch feedback" on public.watch_feedback
 for select to authenticated using (public.can_edit_content());
drop policy if exists "editors insert watch feedback" on public.watch_feedback;
create policy "editors insert watch feedback" on public.watch_feedback
 for insert to authenticated with check (public.can_edit_content() and user_id = auth.uid());
grant select, insert on public.watch_feedback to authenticated;
