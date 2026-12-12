-- 0034: Tayyor reklama rasm/videolarini rahbarga Telegram bot orqali tasdiqlashga yuborish
-- Oqim: reklama fayli (https URL) + tovar -> ad_drafts (kutilmoqda)
--   tick (5 daqiqada) faylni "products" papkasiga ko'chiradi (reklama/<id>.<ext>) va rahbarga
--   "✅ Tasdiqlash / ❌ Rad etish" tugmalari bilan yuboradi (yuborildi)
--   ✅ -> fayl tovarning rasm/videolariga qo'shiladi (tasdiqlandi); ❌ -> fayl o'chiriladi (rad)

create table if not exists ad_drafts (
  id          bigserial primary key,
  product_id  uuid not null references products(id) on delete cascade,
  kind        text not null check (kind in ('photo', 'video')),
  src_url     text not null check (src_url ~ '^https://'),
  caption     text,
  status      text not null default 'kutilmoqda' check (status in ('kutilmoqda', 'yuborildi', 'tasdiqlandi', 'rad', 'xato')),
  file_url    text,
  sent        jsonb not null default '[]'::jsonb,   -- [{chat, msg}] — tugmalarni keyin olib tashlash uchun
  error       text,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text
);
create index if not exists ad_drafts_status on ad_drafts (status, created_at);
alter table ad_drafts enable row level security;
drop policy if exists ad_drafts_owner_read on ad_drafts;
create policy ad_drafts_owner_read on ad_drafts for select to authenticated using (is_owner());
revoke all on ad_drafts from anon;
