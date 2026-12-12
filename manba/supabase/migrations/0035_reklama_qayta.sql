-- 0035: Rad etilgan reklama o'chib ketmaydi — "qayta" (qayta ishlash) navbatiga tushadi
-- ❌ bosilganda bot "Nimani o'zgartirish kerak?" deb so'raydi, javob feedback ustuniga yoziladi.
-- Reklama tayyorlovchi: status='qayta' larni o'qib, yangisini redo_of=<eski id> bilan qo'shadi;
-- shunda eskisi avtomatik 'almashtirildi' bo'ladi.

alter table ad_drafts add column if not exists feedback text;
alter table ad_drafts add column if not exists redo_of bigint references ad_drafts(id) on delete set null;
alter table ad_drafts drop constraint if exists ad_drafts_status_check;
alter table ad_drafts add constraint ad_drafts_status_check
  check (status in ('kutilmoqda', 'yuborildi', 'tasdiqlandi', 'rad', 'qayta', 'almashtirildi', 'xato'));

create or replace function ad_drafts_redo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.redo_of is not null then
    update ad_drafts set status = 'almashtirildi' where id = new.redo_of and status in ('qayta', 'rad', 'xato');
  end if;
  return new;
end $$;
drop trigger if exists ad_drafts_redo_trg on ad_drafts;
create trigger ad_drafts_redo_trg after insert on ad_drafts for each row execute function ad_drafts_redo();
revoke execute on function ad_drafts_redo() from anon, public;

-- Reklama tasdiqlovchi: faqat shu Telegram ID ga yuboriladi va faqat u tasdiqlay oladi (rahbar so'rovi, 2026-12-12).
-- Dasturda: Sozlamalar → Telegram → "Reklama tasdiqlovchi".
update settings set tg = coalesce(tg, '{}'::jsonb) || jsonb_build_object('adApprover', '726304835')
where id = 1 and coalesce(tg->>'adApprover', '') = '';
