-- Broad strokes only (Robin, 5 Dec 2026): Nancy doesn't keep who read on
-- which day. One row per London day for all readers together: page moves,
-- and reading time (gaps under five minutes between a reader's saves).

drop trigger reading_positions_note_reading on public.reading_positions;
drop function public.note_reading();
drop table public.reading_days;

create table public.reading_totals (
  day     date primary key,
  moves   integer not null default 0,
  seconds integer not null default 0
);
alter table public.reading_totals enable row level security;

-- An AFTER trigger: old.updated_at is the reader's previous save.
create function public.note_reading() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  gap interval := case when tg_op = 'UPDATE' then now() - old.updated_at end;
begin
  insert into public.reading_totals as r (day, moves, seconds)
  values ((now() at time zone 'Europe/London')::date, 1,
          case when gap < interval '5 minutes' then extract(epoch from gap)::integer else 0 end)
  on conflict (day) do update set moves = r.moves + excluded.moves, seconds = r.seconds + excluded.seconds;
  return null;
end;
$$;
revoke execute on function public.note_reading() from public, anon, authenticated;

create trigger reading_positions_note_reading
  after insert or update of cfi on public.reading_positions
  for each row execute function public.note_reading();

-- The per-reader summary keeps only what Nancy already holds to run:
-- invitation, sign-up, books, questions, reports. No reading record.
drop function public.reader_report();
create function public.reader_report()
returns table (
  email text, name text, invited_by text, note text, lang text,
  invited_at timestamptz, signed_up_at timestamptz, last_sign_in_at timestamptz,
  books bigint, questions bigint, reports bigint
)
language sql stable security definer set search_path = '' as $$
  select
    i.email, i.name, i.invited_by, i.note, i.lang,
    i.created_at, u.created_at, u.last_sign_in_at,
    (select count(*) from public.books b where b.user_id = u.id),
    (select count(*) from public.messages m where m.user_id = u.id and m.role = 'user'),
    (select count(*) from public.feedback f where f.user_id = u.id)
  from public.invites i
  left join auth.users u on lower(u.email) = i.email
  order by i.created_at;
$$;
revoke execute on function public.reader_report() from public, anon, authenticated;
grant execute on function public.reader_report() to service_role;
