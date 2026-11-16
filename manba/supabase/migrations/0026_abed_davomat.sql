-- 2026-11-16: Guruhga kunlik so'rovlar — abed (tushlik) necha kishi, xodimlar davomati (keldi / ketdi)
create table if not exists daily_asks (
  day date not null, kind text not null,            -- kind: abed | keldi | ketdi
  msg_id bigint, next_at timestamptz, cnt int not null default 0,
  answer jsonb, answered_by text, answered_at timestamptz,
  primary key (day, kind)
);
create table if not exists attendance (
  day date not null, user_id uuid not null references profiles(id) on delete cascade,
  came_at timestamptz, left_at timestamptz, off boolean not null default false,
  came_by text, left_by text,
  primary key (day, user_id)
);
alter table daily_asks enable row level security;
alter table attendance enable row level security;
drop policy if exists da_read on daily_asks;
create policy da_read on daily_asks for select to authenticated using (is_staff());
drop policy if exists att_read on attendance;
create policy att_read on attendance for select to authenticated using (is_staff());
drop policy if exists att_owner on attendance;
create policy att_owner on attendance for all to authenticated using (is_owner()) with check (is_owner());
