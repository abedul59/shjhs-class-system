-- 可安全重複執行
begin;

-- 導師評語：每學期每位學生一筆，保存自評、觀察、提示詞與評語
create table if not exists public.teacher_comments (
  semester text not null check (semester ~ '^[0-9]{2,3}-[12]$'),
  student_id text not null check (char_length(student_id) between 1 and 80),
  student_text text not null default '' check (char_length(student_text) <= 1000),
  teacher_text text not null default '' check (char_length(teacher_text) <= 1000),
  prompt text not null default '' check (char_length(prompt) <= 8000),
  comment text not null default '' check (char_length(comment) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (semester, student_id)
);

alter table public.teacher_comments enable row level security;
revoke all on table public.teacher_comments from public, anon, authenticated, service_role;
grant select, insert, update on table public.teacher_comments to service_role;

commit;

-- 通知 API 重新讀取資料表結構
notify pgrst, 'reload schema';

-- 應顯示 true
select to_regclass('public.teacher_comments') is not null as teacher_comments_ready;
