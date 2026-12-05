-- The test group: who Robin has let in, who has asked, how they read, and
-- what they report. Read only by Robin's page (/admin) through the service role.

-- invites: a name to greet them by and the language to write to them in.
alter table public.invites
  add column name text,
  add column lang text check (lang in ('en', 'es', 'ca'));
update public.invites set name = trim(split_part(note, ',', 1)) where name is null and note is not null;

-- People who tried to sign in without an invitation. Robin lets them in or not.
create table public.invite_requests (
  email        text primary key check (email = lower(email)),
  came_through text,          -- who told them about Nancy, in their words
  lang         text,
  created_at   timestamptz not null default now(),
  declined_at  timestamptz    -- Robin said not now
);
alter table public.invite_requests enable row level security;

-- One row per reader, book and London day: how much of the day went to it.
-- Filled by a trigger on reading_positions, so the app does nothing extra.
-- A page move counts its gap from the last one as reading time if the gap is
-- under five minutes; longer gaps are the reader putting the book down.
create table public.reading_days (
  user_id uuid not null references auth.users on delete cascade,
  book_id uuid not null references public.books on delete cascade,
  day     date not null,
  moves   integer not null default 1,
  seconds integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, book_id, day)
);
alter table public.reading_days enable row level security;
create index reading_days_book_idx on public.reading_days (book_id);

create function public.note_reading() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz := now();
begin
  insert into public.reading_days as r (user_id, book_id, day, last_at)
  values (new.user_id, new.book_id, (t at time zone 'Europe/London')::date, t)
  on conflict (user_id, book_id, day) do update set
    moves   = r.moves + 1,
    seconds = r.seconds + case when t - r.last_at < interval '5 minutes'
                               then extract(epoch from t - r.last_at)::integer else 0 end,
    last_at = t;
  return null;
end;
$$;
revoke execute on function public.note_reading() from public, anon, authenticated;

create trigger reading_positions_note_reading
  after insert or update of cfi on public.reading_positions
  for each row execute function public.note_reading();

-- "Report a problem": a reader writes, Robin reads it on /admin.
create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  book_id    uuid references public.books on delete set null,
  body       text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
create index feedback_user_idx on public.feedback (user_id);
create policy "feedback_insert_own" on public.feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- One row per invited reader: everything Robin's page shows. A function
-- rather than a view, so it can read auth.users; only the service role
-- (Robin's page, on the server) may call it.
create function public.reader_report()
returns table (
  email text, name text, invited_by text, note text, lang text,
  invited_at timestamptz, signed_up_at timestamptz, last_sign_in_at timestamptz,
  books bigint, days_read bigint, days_read_7 bigint, seconds_read bigint, seconds_read_7 bigint,
  last_read_at timestamptz, reading_title text, reading_percentage real,
  questions bigint, questions_7 bigint, input_tokens bigint, output_tokens bigint, web_searches bigint,
  highlights bigint, reports bigint
)
language sql stable security definer set search_path = '' as $$
  select
    i.email, i.name, i.invited_by, i.note, i.lang,
    i.created_at as invited_at,
    u.created_at as signed_up_at,
    u.last_sign_in_at,
    (select count(*) from public.books b where b.user_id = u.id) as books,
    (select count(distinct d.day) from public.reading_days d where d.user_id = u.id) as days_read,
    (select count(distinct d.day) from public.reading_days d
       where d.user_id = u.id and d.day > (now() at time zone 'Europe/London')::date - 7) as days_read_7,
    (select coalesce(sum(d.seconds), 0) from public.reading_days d where d.user_id = u.id) as seconds_read,
    (select coalesce(sum(d.seconds), 0) from public.reading_days d
       where d.user_id = u.id and d.day > (now() at time zone 'Europe/London')::date - 7) as seconds_read_7,
    (select max(p.updated_at) from public.reading_positions p where p.user_id = u.id) as last_read_at,
    now_reading.title as reading_title,
    now_reading.percentage as reading_percentage,
    (select count(*) from public.messages m where m.user_id = u.id and m.role = 'user') as questions,
    (select count(*) from public.messages m
       where m.user_id = u.id and m.role = 'user' and m.created_at > now() - interval '7 days') as questions_7,
    (select coalesce(sum(m.input_tokens), 0) from public.messages m where m.user_id = u.id) as input_tokens,
    (select coalesce(sum(m.output_tokens), 0) from public.messages m where m.user_id = u.id) as output_tokens,
    (select coalesce(sum(m.web_searches), 0) from public.messages m where m.user_id = u.id) as web_searches,
    (select count(*) from public.highlights h where h.user_id = u.id) as highlights,
    (select count(*) from public.feedback f where f.user_id = u.id) as reports
  from public.invites i
  left join auth.users u on lower(u.email) = i.email
  left join lateral (
    select b.title, p.percentage
    from public.reading_positions p join public.books b on b.id = p.book_id
    where p.user_id = u.id
    order by p.updated_at desc
    limit 1
  ) now_reading on true
  order by i.created_at;
$$;

revoke execute on function public.reader_report() from public, anon, authenticated;
grant execute on function public.reader_report() to service_role;
