-- 可安全重複執行
begin;

alter table public.contact_book_checks
  add column if not exists late boolean not null default false,
  add column if not exists incomplete boolean not null default false;

commit;

-- 通知 API 重新讀取資料表結構
notify pgrst, 'reload schema';

-- 應顯示 true
select count(*) = 2 as contact_items_ready from information_schema.columns
  where table_schema = 'public' and table_name = 'contact_book_checks' and column_name in ('late', 'incomplete');
