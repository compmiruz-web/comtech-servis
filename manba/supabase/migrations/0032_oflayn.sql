-- 2026-12-12: Oflayn rejim — internetsiz qilingan amallar navbatdan bazaga bir marta yoziladi
-- 1) offline_ops: har amalning o'z kaliti (op_id). Shu kalit bilan ikkinchi marta kelsa — oldingi natija qaytadi (ikki marta yozilmaydi)
-- 2) offline_apply: sotuv / kirim / talon / rasxod ni bitta joydan bajaradi, haqiqiy vaqtini (internetsiz qilingan vaqt) saqlaydi
-- 3) Talon raqamlari oldindan band qilinadi (talon_reserve): internetsiz ham talonga haqiqiy raqam chiqadi, raqamlar to'qnashmaydi

create table if not exists offline_ops (
  op_id      text primary key,
  user_id    uuid not null default auth.uid(),
  kind       text not null,
  made_at    timestamptz,
  result     jsonb,
  created_at timestamptz not null default now()
);
alter table offline_ops enable row level security;
drop policy if exists offline_ops_read on offline_ops;
create policy offline_ops_read on offline_ops for select to authenticated using (is_owner() or user_id = auth.uid());

create table if not exists talon_reserve (
  talon      int primary key,
  user_id    uuid not null,
  device     text not null default '',
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
alter table talon_reserve enable row level security;
drop policy if exists talon_reserve_read on talon_reserve;
create policy talon_reserve_read on talon_reserve for select to authenticated using (is_owner() or user_id = auth.uid());

-- Keyingi bo'sh talon raqami (band qilingan yoki ishlatilgan raqamlar o'tkazib yuboriladi)
create or replace function next_free_talon()
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  loop
    update settings set next_talon = next_talon + 1 where id = 1 returning next_talon - 1 into v;
    exit when not exists (select 1 from repairs where talon = v) and not exists (select 1 from talon_reserve where talon = v);
  end loop;
  return v;
end $$;
revoke execute on function next_free_talon() from anon, public, authenticated;

-- Shu xodim + shu qurilma uchun talon raqamlarini oldindan band qilish (internetsiz ham haqiqiy raqam chiqishi uchun)
create or replace function reserve_talons(p_n int default 3, p_device text default '')
returns int[] language plpgsql security definer set search_path = public as $$
declare v_have int;
begin
  if not is_staff() then raise exception 'Ruxsat yo''q'; end if;
  p_n := least(greatest(coalesce(p_n, 3), 0), 10); p_device := left(coalesce(p_device, ''), 80);
  select count(*) into v_have from talon_reserve where user_id = auth.uid() and device = p_device and used_at is null;
  for i in 1 .. greatest(p_n - v_have, 0) loop
    insert into talon_reserve (talon, user_id, device) values (next_free_talon(), auth.uid(), p_device);
  end loop;
  return array(select talon from talon_reserve where user_id = auth.uid() and device = p_device and used_at is null order by talon);
end $$;

-- Talon qabul: endi band qilingan raqam (p.talon) va haqiqiy vaqt (p.made_at) ham qabul qilinadi
create or replace function public.intake_repair(p jsonb)
 returns repairs language plpgsql security definer set search_path to 'public' as $function$
declare v_talon int; r repairs; v_at timestamptz := now();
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
  if nullif(p->>'made_at', '') is not null then
    v_at := least(now(), greatest((p->>'made_at')::timestamptz, now() - interval '30 days'));
  end if;
  if nullif(p->>'talon', '') is not null then
    update talon_reserve set used_at = now()
     where talon = (p->>'talon')::int and user_id = auth.uid() and used_at is null
       and not exists (select 1 from repairs where talon = (p->>'talon')::int)
    returning talon into v_talon;
  end if;
  if v_talon is null then v_talon := next_free_talon(); end if;
  insert into clients (phone, name) values (p->>'phone', p->>'name')
  on conflict (phone) do update set name = excluded.name;
  insert into repairs (talon, client_phone, client_name, device, model, serial, problem, accessories, fee_uzs, master_id, accepted_by, client_phone2, client_key, created_at)
  values (v_talon, p->>'phone', p->>'name', p->>'device', p->>'model', p->>'serial', p->>'problem', p->>'accessories',
          coalesce((p->>'fee_uzs')::numeric, 0), nullif(p->>'master_id','')::uuid, auth.uid(),
          nullif(regexp_replace(coalesce(p->>'phone2',''), '[\s-]', '', 'g'), ''), nullif(p->>'client_key', ''), v_at)
  returning * into r;
  return r;
end $function$;

-- Navbatdagi amalni bajarish (onlayn ham shu orqali — so'rov qayta ketsa ham ikki marta yozilmaydi)
create or replace function offline_apply(p_op text, p_kind text, p_args jsonb, p_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_res jsonb; v_at timestamptz; v_late boolean; v_items jsonb := '[]'::jsonb; it jsonb; v_pid text; v_ref jsonb;
  v_id uuid; v_new boolean; v_date date; r repairs; v_mods jsonb;
begin
  if not is_staff() then raise exception 'Ruxsat yo''q'; end if;
  if coalesce(p_op, '') = '' or length(p_op) > 80 then raise exception 'Amal kaliti noto''g''ri'; end if;
  perform pg_advisory_xact_lock(hashtextextended('offline_op:' || p_op, 0));
  select result into v_res from offline_ops where op_id = p_op;
  if found then return v_res; end if;

  -- Haqiqiy vaqt: kelajak emas, 30 kundan eski emas. 2 daqiqadan ko'p kechiksa — internetsiz qilingan deb hisoblanadi
  v_at := least(now(), greatest(coalesce(p_at, now()), now() - interval '30 days'));
  v_late := v_at < now() - interval '2 minutes';

  if p_kind = 'sale' then
    -- Internetsiz kirim qilingan yangi tovar: product_id = 'off:<kirim kaliti>'
    for it in select * from jsonb_array_elements(coalesce(p_args->'p_items', '[]')) loop
      v_pid := it->>'product_id';
      if v_pid like 'off:%' then
        select result into v_ref from offline_ops where op_id = substr(v_pid, 5) and user_id = auth.uid();
        if v_ref is null or v_ref->>'id' is null then raise exception 'Bu tovarning kirimi hali bazaga yozilmagan'; end if;
        it := jsonb_set(it, '{product_id}', to_jsonb(v_ref->>'id'));
      end if;
      v_items := v_items || jsonb_build_array(it);
    end loop;
    v_date := nullif(p_args->>'p_date', '')::date;
    if v_date is null and v_late and tz_day(v_at) < tz_day(now()) then v_date := tz_day(v_at); end if;
    v_res := make_sale(v_items, p_args->>'p_pay', nullif(p_args->>'p_client', ''), v_date,
                       nullif(p_args->>'p_client_name', ''), nullif(p_args->>'p_due', '')::date,
                       coalesce(nullif(p_args->>'p_prepaid', '')::numeric, 0), nullif(p_args->>'p_note', ''));
    if v_late and nullif(p_args->>'p_date', '') is null then
      update sales set created_at = v_at where id = (v_res->>'id')::uuid;
      update customer_debts set created_at = v_at where sale_id = (v_res->>'id')::uuid;
      update customer_payments set created_at = v_at where debt_id = nullif(v_res->>'debt_id', '')::uuid;
    end if;

  elsif p_kind = 'stock_in' then
    v_new := not exists (select 1 from products where barcode = p_args->>'p_barcode');
    v_id := stock_in(p_args->>'p_barcode', p_args->>'p_name', p_args->>'p_line', (p_args->>'p_qty')::int,
                     nullif(p_args->>'p_cost', '')::numeric, nullif(p_args->>'p_sell', '')::numeric, nullif(p_args->>'p_sell_uzs', '')::numeric);
    if v_new and p_args->>'cond' = 'bu' then perform product_set_extra(v_id, jsonb_build_object('cond', 'bu')); end if;
    v_res := jsonb_build_object('id', v_id);

  elsif p_kind = 'repair' then
    r := intake_repair(p_args || jsonb_build_object('client_key', coalesce(nullif(p_args->>'client_key', ''), p_op), 'made_at', v_at));
    v_res := to_jsonb(r);

  elsif p_kind = 'expense' then
    -- Rasxod: oddiy kiritishdagi ruxsat qoidasi bilan bir xil
    select mods into v_mods from settings where id = 1;
    if not (is_owner() or (
        coalesce(p_args->>'cat', '') <> 'oylik' and nullif(p_args->>'to_user', '') is null
        and exists (select 1 from profiles where id = auth.uid() and can_expense and active)
        and coalesce((v_mods->>'expenses')::boolean, false))) then
      raise exception 'Rasxod kiritishga ruxsat yo''q';
    end if;
    if coalesce(nullif(p_args->>'amount_uzs', '')::numeric, 0) <= 0 then raise exception 'Summani kiriting'; end if;
    insert into expenses (created_at, user_id, cat, amount_uzs, note, to_user)
    values (v_at, auth.uid(), p_args->>'cat', (p_args->>'amount_uzs')::numeric, nullif(p_args->>'note', ''), nullif(p_args->>'to_user', '')::uuid)
    returning jsonb_build_object('id', id) into v_res;

  else
    raise exception 'Noma''lum amal: %', p_kind;
  end if;

  insert into offline_ops (op_id, user_id, kind, made_at, result) values (p_op, auth.uid(), p_kind, v_at, v_res);
  return v_res;
end $$;

revoke execute on function offline_apply(text, text, jsonb, timestamptz), reserve_talons(int, text) from anon, public;
grant execute on function offline_apply(text, text, jsonb, timestamptz), reserve_talons(int, text) to authenticated;
