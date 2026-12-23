-- 0038: Telegram botdagi "Mijozlar" bo'limi — mijozlarning Telegram profillari (rahbar yig'adi, faqat bot orqali ko'rinadi)
create table if not exists tg_contacts (
  id         bigserial primary key,
  tg_id      bigint unique,             -- Telegram foydalanuvchi ID'si (kontaktda bo'lmasligi mumkin)
  username   text,                      -- @ belgisiz
  name       text not null,
  phone      text,                      -- +998901234567
  note       text,
  added_by   uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists tg_contacts_username_idx on tg_contacts (lower(username)) where username is not null;
create index if not exists tg_contacts_phone_idx on tg_contacts (right(phone, 9));
alter table tg_contacts enable row level security;
revoke all on tg_contacts from anon, authenticated;
revoke all on sequence tg_contacts_id_seq from anon, authenticated;
grant all on tg_contacts to service_role;
grant usage on sequence tg_contacts_id_seq to service_role;

-- Botga raqamini ulab bo'lgan mijozlar darrov ro'yxatda bo'lsin
insert into tg_contacts (tg_id, name, phone, created_at)
select distinct on (c.tg_chat_id) c.tg_chat_id, c.name,
    case when length(regexp_replace(c.phone, '\D', '', 'g')) >= 9 then '+998' || right(regexp_replace(c.phone, '\D', '', 'g'), 9) end, c.created_at
  from clients c where c.tg_chat_id is not null and not exists (select 1 from profiles p where p.tg_id = c.tg_chat_id)
  order by c.tg_chat_id, c.created_at desc
on conflict do nothing;

-- Bu ro'yxatdagi ismlar ham Google'ga (AI) ketmasin
create or replace function ai_name_words() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'names', (select coalesce(jsonb_agg(distinct n), '[]') from (select name n from clients union all select client_name from repairs union all select client_name from customer_debts
      union all select name from tg_contacts union all select username from tg_contacts) x where n is not null),
    'other', (select coalesce(jsonb_agg(distinct n), '[]') from (select name n from products union all select name from profiles union all select device from repairs union all select model from repairs) x where n is not null)) $$;
