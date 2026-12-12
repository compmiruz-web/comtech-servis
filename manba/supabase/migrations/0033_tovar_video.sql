-- 0033: Tovar videolari (mp4, Instagram story 1080x1920 va h.k.)
-- Videolar rasmlar bilan bir xil ochiq "products" papkasida saqlanadi: products/<tovar id>/v<vaqt>.mp4
-- products.videos — ochiq URL lar ro'yxati (ko'pi bilan 3 ta)

alter table products add column if not exists videos jsonb not null default '[]'::jsonb;

create or replace function product_set_extra(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_stock() then raise exception 'Ruxsat yo''q'; end if;
  if p ? 'cond' and coalesce(p->>'cond', '') not in ('yangi', 'bu') then raise exception 'Holat noto''g''ri'; end if;
  if p ? 'videos' and (jsonb_typeof(p->'videos') <> 'array' or jsonb_array_length(p->'videos') > 3) then raise exception 'Videolar soni 3 tadan oshmasin'; end if;
  update products set
    warranty = case when p ? 'warranty' then nullif(p->'warranty', 'null'::jsonb) else warranty end,
    photos   = case when p ? 'photos' then coalesce(p->'photos', '[]'::jsonb) else photos end,
    photo    = case when p ? 'photos' then nullif(p->'photos'->>0, '') when p ? 'photo' then nullif(p->>'photo', '') else photo end,
    videos   = case when p ? 'videos' then coalesce(p->'videos', '[]'::jsonb) else videos end,
    min_qty  = case when p ? 'min_qty' then nullif(p->>'min_qty', '')::int else min_qty end,
    cond     = case when p ? 'cond' then p->>'cond' else cond end
  where id = p_id;
  if not found then raise exception 'Tovar topilmadi'; end if;
end $$;
revoke execute on function product_set_extra(uuid, jsonb) from anon, public;
grant execute on function product_set_extra(uuid, jsonb) to authenticated;

-- Papka: bitta fayl 50 MB gacha; faqat rasm va video. Xodim o'chirilgan rasm/videoni papkadan ham o'chira oladi.
do $$ begin
  update storage.buckets set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']
  where id = 'products';
  begin execute 'drop policy if exists products_photo_delete on storage.objects'; exception when others then null; end;
  begin execute 'drop policy if exists products_photo_select on storage.objects'; exception when others then null; end;
  execute $p$create policy products_photo_select on storage.objects for select to authenticated using (bucket_id = 'products' and public.is_staff())$p$;
  execute $p$create policy products_photo_delete on storage.objects for delete to authenticated using (bucket_id = 'products' and public.is_staff())$p$;
exception when undefined_table or invalid_schema_name then null;
end $$;
