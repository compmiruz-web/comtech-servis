-- Ombor: har bir tovarga holat — "yangi" yoki "bu" (B/U, ishlatilgan). Mavjud tovarlar — "yangi".
alter table products add column if not exists cond text not null default 'yangi';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_cond_chk') then
    alter table products add constraint products_cond_chk check (cond in ('yangi', 'bu'));
  end if;
end $$;

-- Sotuv qatori sotilgan paytdagi holatni saqlaydi (chek va tarixda ko'rinadi)
alter table sale_items add column if not exists cond text;
create or replace function sale_items_cond() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.cond is null and new.product_id is not null then
    select cond into new.cond from products where id = new.product_id;
  end if;
  return new;
end $$;
drop trigger if exists sale_items_cond_trg on sale_items;
create trigger sale_items_cond_trg before insert on sale_items for each row execute function sale_items_cond();

-- Holatni o'rnatish: kirim qila oladigan xodim (product_set_extra ga "cond" qo'shildi)
create or replace function product_set_extra(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_stock() then raise exception 'Ruxsat yo''q'; end if;
  if p ? 'cond' and coalesce(p->>'cond', '') not in ('yangi', 'bu') then raise exception 'Holat noto''g''ri'; end if;
  update products set
    warranty = case when p ? 'warranty' then nullif(p->'warranty', 'null'::jsonb) else warranty end,
    photos   = case when p ? 'photos' then coalesce(p->'photos', '[]'::jsonb) else photos end,
    photo    = case when p ? 'photos' then nullif(p->'photos'->>0, '') when p ? 'photo' then nullif(p->>'photo', '') else photo end,
    min_qty  = case when p ? 'min_qty' then nullif(p->>'min_qty', '')::int else min_qty end,
    cond     = case when p ? 'cond' then p->>'cond' else cond end
  where id = p_id;
  if not found then raise exception 'Tovar topilmadi'; end if;
end $$;
revoke execute on function product_set_extra(uuid, jsonb) from anon, public;
grant execute on function product_set_extra(uuid, jsonb) to authenticated;
