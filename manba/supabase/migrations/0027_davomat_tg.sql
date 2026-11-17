-- 2026-11-17: Xodimning Telegram ID'si (davomat so'rovi har kimga alohida, shaxsiy xabar)
alter table profiles add column if not exists tg_id bigint;
create unique index if not exists profiles_tg_id_uq on profiles(tg_id) where tg_id is not null;
update profiles set tg_id = 5878680106 where login = 'xusanboy';
update profiles set tg_id = 7893908903 where login = 'bilol';
update profiles set tg_id = 6640042969 where login = 'zaylobiddin';
update profiles set tg_id = 726304835  where login = 'muhammadumar';
