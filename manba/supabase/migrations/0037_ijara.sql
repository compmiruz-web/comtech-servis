-- Ijara bo'limi: oylik ijara to'lovlari (bino, arendator va h.k.)
-- * rents        — ijaralar ro'yxati va oylik summasi
-- * rent_charges — har oy uchun hisoblangan summa (oy boshida o'zi qo'shiladi)
-- * To'lovning o'zi — oddiy rasxod (expenses, cat = 'ijara'), rent_id orqali bog'lanadi: hisobotda ikki marta chiqmaydi

create table if not exists rents (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null check (trim(name) <> ''),
  monthly_uzs numeric not null check (monthly_uzs > 0),
  start_month date not null default date_trunc('month', now() at time zone 'Asia/Tashkent')::date
              check (extract(day from start_month) = 1),
  note        text,
  active      boolean not null default true
);
create table if not exists rent_charges (
  rent_id     uuid not null references rents on delete cascade,
  month       date not null check (extract(day from month) = 1),
  amount_uzs  numeric not null check (amount_uzs >= 0),
  paid_before numeric not null default 0 check (paid_before >= 0),   -- bo'lim ochilguncha to'langani (rasxodga bog'lanmagan)
  primary key (rent_id, month)
);
alter table expenses add column if not exists rent_id uuid references rents on delete set null;
create index if not exists expenses_rent_idx on expenses (rent_id) where rent_id is not null;

alter table rents        enable row level security;
alter table rent_charges enable row level security;
grant select, insert, update, delete on rents, rent_charges to authenticated;
grant all on rents, rent_charges to service_role;
-- Rahbar boshqaradi; rasxod kiritadigan xodim faqat ro'yxatni ko'radi (qaysi ijara ekanini tanlashi uchun)
drop policy if exists rents_owner on rents;
create policy rents_owner on rents for all to authenticated using (is_owner()) with check (is_owner());
drop policy if exists rents_read on rents;
create policy rents_read on rents for select to authenticated using (
  exists (select 1 from profiles where id = auth.uid() and can_expense and active));
drop policy if exists rent_charges_owner on rent_charges;
create policy rent_charges_owner on rent_charges for all to authenticated using (is_owner()) with check (is_owner());

-- Boshqa turdagi rasxod ijaraga bog'lanib qolmasin
create or replace function expenses_rent_fix() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.cat <> 'ijara' then new.rent_id := null; end if;
  return new;
end $$;
drop trigger if exists expenses_rent_biu on expenses;
create trigger expenses_rent_biu before insert or update on expenses for each row execute function expenses_rent_fix();

-- Joriy oygacha yetishmayotgan oylarni qo'shadi (qayta chaqirilsa ham takrorlanmaydi)
create or replace function rent_accrue() returns void
language sql security definer set search_path = public as $$
  insert into rent_charges (rent_id, month, amount_uzs)
  select r.id, g::date, r.monthly_uzs
    from rents r
    cross join lateral generate_series(
      greatest(r.start_month, coalesce((select (max(c.month) + interval '1 month')::date from rent_charges c where c.rent_id = r.id), r.start_month))::timestamp,
      date_trunc('month', now() at time zone 'Asia/Tashkent'), interval '1 month') g
   where r.active
  on conflict do nothing
$$;
revoke execute on function rent_accrue() from public, anon, authenticated;

create or replace function rents_accrue_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- To'xtatib qayta yoqilganda to'xtab turgan oylar uchun qarz yozilmasin
  if tg_op = 'UPDATE' then
    if new.active and not old.active then
      insert into rent_charges (rent_id, month, amount_uzs)
      values (new.id, date_trunc('month', now() at time zone 'Asia/Tashkent')::date, new.monthly_uzs) on conflict do nothing;
    end if;
  else perform rent_accrue();
  end if;
  return null;
end $$;
drop trigger if exists rents_accrue_ai on rents;
create trigger rents_accrue_ai after insert or update of active on rents for each row execute function rents_accrue_trg();

-- Har kuni 00:05 da (Toshkent): yangi oy boshlangan bo'lsa ijara o'zi hisoblanadi
select cron.unschedule('compmir-ijara') where exists (select 1 from cron.job where jobname = 'compmir-ijara');
select cron.schedule('compmir-ijara', '5 19 * * *', 'select public.rent_accrue()');

do $$ begin alter publication supabase_realtime add table rents, rent_charges; exception when others then null; end $$;

-- offline_apply: rasxodga rent_id qo'shildi, qolgani 0032 dagidek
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
    insert into expenses (created_at, user_id, cat, amount_uzs, note, to_user, rent_id)
    values (v_at, auth.uid(), p_args->>'cat', (p_args->>'amount_uzs')::numeric, nullif(p_args->>'note', ''), nullif(p_args->>'to_user', '')::uuid,
            nullif(p_args->>'rent_id', '')::uuid)
    returning jsonb_build_object('id', id) into v_res;

  else
    raise exception 'Noma''lum amal: %', p_kind;
  end if;

  insert into offline_ops (op_id, user_id, kind, made_at, result) values (p_op, auth.uid(), p_kind, v_at, v_res);
  return v_res;
end $$;

revoke execute on function offline_apply(text, text, jsonb, timestamptz), reserve_talons(int, text) from anon, public;
grant execute on function offline_apply(text, text, jsonb, timestamptz), reserve_talons(int, text) to authenticated;
