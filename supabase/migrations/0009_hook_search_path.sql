-- Pin the invite hook's search path (Supabase security advisor, lint 0011).
-- The function already names public.invites in full, so an empty path is safe.
alter function public.hook_invite_only(jsonb) set search_path = '';

-- The daily question allowance counts a reader's questions since midnight.
create index if not exists messages_user_created_idx on public.messages (user_id, created_at);
