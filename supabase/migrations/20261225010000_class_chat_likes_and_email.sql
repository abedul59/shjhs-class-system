begin;

-- 愛心：每人每則一次，不開放刪除或修改
create table if not exists public.class_chat_likes (
  message_id bigint not null references public.class_chat_messages (id) on delete cascade,
  user_key text not null check (char_length(user_key) between 1 and 100),
  created_at timestamptz not null default now(),
  primary key (message_id, user_key)
);
alter table public.class_chat_likes enable row level security;
revoke all on table public.class_chat_likes from public, anon, authenticated, service_role;
grant select, insert on table public.class_chat_likes to service_role;

-- 新留言寄信給導師：email_last_id 之前的留言都已寄出（既有留言不補寄）
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'class_chat_settings' and column_name = 'email_last_id') then
    alter table public.class_chat_settings
      add column email_enabled boolean not null default true,
      add column email_claim_until timestamptz not null default '-infinity',
      add column email_last_id bigint not null default 0;
    update public.class_chat_settings
      set email_last_id = coalesce((select max(id) from public.class_chat_messages), 0);
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';

select to_regclass('public.class_chat_likes') is not null as likes_ready,
  exists (select 1 from information_schema.columns where table_schema = 'public'
    and table_name = 'class_chat_settings' and column_name = 'email_last_id') as email_ready;
