begin;

-- 愛班服務：每按一次新增一筆紀錄，次數由紀錄加總
create table public.service_records (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  student_id text not null check (char_length(student_id) between 1 and 80),
  delta smallint not null check (delta in (1, -1))
);
create index service_records_student_idx on public.service_records (student_id, id desc);

create view public.service_record_totals with (security_invoker = true) as
  select student_id, sum(delta)::int as total from public.service_records group by student_id;

alter table public.service_records enable row level security;
revoke all on table public.service_records, public.service_record_totals from public, anon, authenticated, service_role;
revoke all on sequence public.service_records_id_seq from public, anon, authenticated, service_role;
grant select, insert on table public.service_records to service_role;
grant select on table public.service_record_totals to service_role;
grant usage on sequence public.service_records_id_seq to service_role;

commit;
