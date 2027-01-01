-- Notes: one page per book for thoughts that aren't tied to a passage.
-- (Notes on a passage stay with their highlight.)
create table public.book_notes (
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  book_id    uuid not null references public.books on delete cascade,
  body       text not null,
  updated_at timestamptz not null default now(),  -- a save names the version it was written on
  primary key (user_id, book_id)
);

create trigger book_notes_set_updated_at
  before update on public.book_notes
  for each row execute function public.set_updated_at();

alter table public.book_notes enable row level security;

create policy "book_notes_select_own" on public.book_notes
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "book_notes_insert_own" on public.book_notes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );

create policy "book_notes_update_own" on public.book_notes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = (select auth.uid()))
  );
