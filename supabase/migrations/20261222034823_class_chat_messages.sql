begin;

create table public.class_chat_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  sender_role text not null check (sender_role in ('student', 'teacher')),
  sender_id text,
  sender_name text not null check (char_length(sender_name) between 1 and 120),
  request_id uuid not null unique,
  content text not null check (char_length(content) between 1 and 1000 and btrim(content) <> ''),
  constraint class_chat_sender_identity check (
    (sender_role = 'teacher' and sender_id is null)
    or (sender_role = 'student' and sender_id is not null and char_length(sender_id) between 1 and 80)
  )
);

alter table public.class_chat_messages enable row level security;

revoke all on table public.class_chat_messages from public, anon, authenticated, service_role;
revoke all on sequence public.class_chat_messages_id_seq from public, anon, authenticated, service_role;
grant select, insert on table public.class_chat_messages to service_role;
grant usage on sequence public.class_chat_messages_id_seq to service_role;

commit;
