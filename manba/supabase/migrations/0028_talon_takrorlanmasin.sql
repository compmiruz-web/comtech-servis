-- 2026-11-21: Talon ikki-uch marta yozilmasin (internet uzilib, so'rov qayta ketganda)
-- 1) Har qabul formasi o'z kalitini (client_key) yuboradi — shu kalit bilan talon bor bo'lsa, o'sha qaytadi
-- 2) Qo'shimcha himoya: shu xodim 3 daqiqa ichida shu telefon + qurilma + model bilan talon yozgan bo'lsa — yangisi ochilmaydi
alter table repairs add column if not exists client_key text;
create unique index if not exists repairs_client_key_uq on repairs(client_key) where client_key is not null;

create or replace function public.intake_repair(p jsonb)
 returns repairs language plpgsql security definer set search_path to 'public' as $function$
declare v_talon int; r repairs;
begin
  if not is_staff() then raise exception 'Ruxsat yo''q'; end if;
  if coalesce(p->>'client_key', '') <> '' then
    select * into r from repairs where client_key = p->>'client_key';
    if found then return r; end if;
  end if;
  select * into r from repairs
   where client_phone = p->>'phone' and device = p->>'device' and coalesce(model, '') = coalesce(p->>'model', '')
     and accepted_by = auth.uid() and created_at > now() - interval '3 minutes'
   order by talon desc limit 1;
  if found then return r; end if;
  update settings set next_talon = next_talon + 1 where id = 1 returning next_talon - 1 into v_talon;
  insert into clients (phone, name) values (p->>'phone', p->>'name')
  on conflict (phone) do update set name = excluded.name;
  insert into repairs (talon, client_phone, client_name, device, model, serial, problem, accessories, fee_uzs, master_id, accepted_by, client_phone2, client_key)
  values (v_talon, p->>'phone', p->>'name', p->>'device', p->>'model', p->>'serial', p->>'problem', p->>'accessories',
          coalesce((p->>'fee_uzs')::numeric, 0), nullif(p->>'master_id','')::uuid, auth.uid(),
          nullif(regexp_replace(coalesce(p->>'phone2',''), '[\s-]', '', 'g'), ''), nullif(p->>'client_key', ''))
  returning * into r;
  return r;
end $function$;
