begin;

alter table public.class_chat_messages add column edited_at timestamptz;

create table public.class_chat_settings (
  id boolean primary key default true check (id),
  student_access boolean not null default true,
  student_posting boolean not null default true,
  push_enabled boolean not null default true,
  announcement text not null default '' check (char_length(announcement) <= 200),
  revision bigint not null default 0
);
insert into public.class_chat_settings (id) values (true);

create table public.class_chat_push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_role text not null check (user_role in ('student', 'teacher')),
  user_id text,
  created_at timestamptz not null default now()
);

-- 編輯或刪除訊息時遞增 revision，讓已開啟的聊天室重新載入
create function public.class_chat_bump_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.class_chat_settings set revision = revision + 1 where id;
  return null;
end;
$$;
create trigger class_chat_messages_changed after update or delete on public.class_chat_messages
  for each statement execute function public.class_chat_bump_revision();

alter table public.class_chat_settings enable row level security;
alter table public.class_chat_push_subscriptions enable row level security;
revoke all on table public.class_chat_settings, public.class_chat_push_subscriptions from public, anon, authenticated, service_role;
revoke all on function public.class_chat_bump_revision() from public, anon, authenticated;
grant update (content, edited_at), delete on table public.class_chat_messages to service_role;
grant select, update on table public.class_chat_settings to service_role;
grant select, insert, update, delete on table public.class_chat_push_subscriptions to service_role;

commit;
