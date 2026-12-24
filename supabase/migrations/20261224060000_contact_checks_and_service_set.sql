begin;

-- 愛班服務：允許一次設定為指定次數，並記下設定的數字
alter table public.service_records drop constraint service_records_delta_check;
alter table public.service_records add constraint service_records_delta_check check (delta <> 0 and delta between -999 and 999);
alter table public.service_records add column set_to smallint check (set_to between 0 and 999);

-- 聯絡簿每日檢查
create table public.contact_book_checks (
  student_id text not null check (char_length(student_id) between 1 and 80),
  book_date date not null,
  submitted boolean not null default false,
  not_written boolean not null default false,
  too_short boolean not null default false,
  unsigned boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text not null check (updated_by in ('teacher', 'counseling')),
  primary key (book_date, student_id)
);

alter table public.contact_book_checks enable row level security;
revoke all on table public.contact_book_checks from public, anon, authenticated, service_role;
grant select, insert, update on table public.contact_book_checks to service_role;

commit;
