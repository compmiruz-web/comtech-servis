-- 0031: Amallarni bekor qilish (sotuv, vazvrat, kirim, rasxod, nasiya to'lovi) + bekor qilinganlar tarixi
-- Bekor qilingan yozuvning to'liq nusxasi, kim / qachon / nima sababdan bekor qilgani cancel_log jadvalida qoladi.

alter table profiles add column if not exists can_cancel boolean not null default false;

create or replace function can_cancel() returns boolean
language sql stable security definer set search_path = public as $$
  select is_owner() or exists (select 1 from profiles where id = auth.uid() and can_cancel and active)
$$;

create table if not exists cancel_log (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  kind        text not null,          -- sotuv | vazvrat | kirim | rasxod | nasiya_tolov | nasiya | qarz | tovar | kpi
  ref         text,                   -- sotuv raqami, tovar nomi va h.k.
  summary     text not null default '',
  amount_uzs  numeric,
  data        jsonb not null default '{}'::jsonb,   -- o'chirilgan yozuvning to'liq nusxasi
  reason      text,
  user_id     uuid references profiles on delete set null default auth.uid()
);
create index if not exists cancel_log_created_idx on cancel_log (created_at desc);
alter table cancel_log enable row level security;
grant select on cancel_log to authenticated;
grant all on cancel_log to service_role;
grant usage on sequence cancel_log_id_seq to service_role;
drop policy if exists clog_read on cancel_log;
create policy clog_read on cancel_log for select to authenticated using (is_owner() or user_id = auth.uid());
do $$ begin alter publication supabase_realtime add table cancel_log; exception when others then null; end $$;

create or replace function cancel_log_add(p_kind text, p_ref text, p_summary text, p_amount numeric, p_data jsonb, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  insert into cancel_log (kind, ref, summary, amount_uzs, data, reason, user_id)
  values (p_kind, p_ref, coalesce(p_summary,''), p_amount, coalesce(p_data,'{}'::jsonb), nullif(trim(coalesce(p_reason,'')),''), auth.uid());
  -- xodim bekor qilsa rahbarga bildirishnoma
  if auth.uid() is not null and not is_owner() then
    select name into v_name from profiles where id = auth.uid();
    insert into notifications (kind, level, title, body)
    values ('info', 'bad', '↩️ Bekor qilindi: ' || p_kind || coalesce(' ' || p_ref, ''),
      coalesce(v_name,'Xodim') || ' · ' || coalesce(p_summary,'') || coalesce(' · sabab: ' || nullif(trim(coalesce(p_reason,'')),''), ''));
  end if;
end $$;
revoke execute on function cancel_log_add(text,text,text,numeric,jsonb,text) from anon, public, authenticated;

-- Bekor qilish huquqi bor xodim boshqalarning sotuvlarini ham ko'radi
drop policy if exists sales_read on sales;
create policy sales_read on sales for select to authenticated using (is_owner() or user_id = auth.uid() or can_return() or can_cancel());
drop policy if exists sale_items_read on sale_items;
create policy sale_items_read on sale_items for select to authenticated using (
  exists (select 1 from sales s where s.id = sale_id and (is_owner() or s.user_id = auth.uid() or can_return() or can_cancel())));
drop policy if exists returns_read on sale_returns;
create policy returns_read on sale_returns for select to authenticated using (is_owner() or user_id = auth.uid() or can_return() or can_cancel()
  or exists (select 1 from sales s where s.id = sale_id and s.user_id = auth.uid()));

drop policy if exists moves_cancel on stock_moves;
create policy moves_cancel on stock_moves for select to authenticated using (can_cancel());

-------------------------------------------------------------------------------
-- 1) Sotuvni bekor qilish ("sotilmadi"): qaytarilmagan tovarlar omborga qaytadi,
--    nasiya qarzi va shu sotuvga qo'lda qo'yilgan KPI o'chadi; kassa, hisobot, KPI o'zi to'g'rilanadi
-------------------------------------------------------------------------------
create or replace function sale_cancel(p_sale uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sales; r record; v_snap jsonb; v_names text;
begin
  if not can_cancel() then raise exception 'Bekor qilishga ruxsat yo''q. Rahbardan ruxsat so''rang.'; end if;
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Sotuv topilmadi (balki allaqachon bekor qilingan)'; end if;
  if exists (select 1 from customer_debts d where d.sale_id = p_sale and exists (select 1 from customer_payments cp where cp.debt_id = d.id)) then
    raise exception 'Bu nasiya bo''yicha to''lovlar bor — avval Nasiya bo''limida to''lovlarni bekor qiling';
  end if;
  v_snap := jsonb_build_object(
    'sale', to_jsonb(s),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('cost', to_jsonb(c))), '[]') from sale_items i left join sale_item_costs c on c.item_id = i.id where i.sale_id = p_sale),
    'returns', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from sale_returns x where x.sale_id = p_sale),
    'debt', (select to_jsonb(d) from customer_debts d where d.sale_id = p_sale limit 1),
    'kpi', (select coalesce(jsonb_agg(to_jsonb(k)), '[]') from kpi_bonus k where k.sale_id = p_sale));
  select string_agg(name || ' ×' || qty, ', ') into v_names from sale_items where sale_id = p_sale;
  for r in select i.product_id, i.qty - coalesce((select sum(qty) from sale_returns x where x.item_id = i.id),0) as q
           from sale_items i where i.sale_id = p_sale loop
    if r.product_id is not null and r.q > 0 then
      update products set qty = qty + r.q where id = r.product_id;
      insert into stock_moves (product_id, delta, reason, user_id, ref) values (r.product_id, r.q, 'tuzatish', auth.uid(), 'bekor sotuv ' || s.no);
    end if;
  end loop;
  perform set_config('comtech.nolog', '1', true);
  delete from customer_debts where sale_id = p_sale;
  delete from kpi_bonus where sale_id = p_sale;
  perform set_config('comtech.nolog', '0', true);
  delete from sales where id = p_sale;
  perform cancel_log_add('sotuv', '№' || s.no, coalesce(v_names,'') || ' · ' || s.pay, s.total_uzs, v_snap, p_reason);
  return jsonb_build_object('no', s.no, 'total_uzs', s.total_uzs);
end $$;

-- eski tugma ham endi tarixga yozadi
create or replace function owner_sale_delete(p_sale uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Faqat rahbar'; end if;
  perform sale_cancel(p_sale, null);
end $$;

-------------------------------------------------------------------------------
-- 2) Vazvratni bekor qilish: tovar ombordan yana chiqadi, nasiya bo'lsa qarz qayta tiklanadi
-------------------------------------------------------------------------------
create or replace function return_cancel(p_id uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x sale_returns; i sale_items; s sales; v_have int; d customer_debts;
begin
  if not can_cancel() then raise exception 'Bekor qilishga ruxsat yo''q. Rahbardan ruxsat so''rang.'; end if;
  select * into x from sale_returns where id = p_id for update;
  if not found then raise exception 'Vazvrat topilmadi (balki allaqachon bekor qilingan)'; end if;
  select * into i from sale_items where id = x.item_id;
  select * into s from sales where id = x.sale_id;
  if i.product_id is not null then
    select qty into v_have from products where id = i.product_id for update;
    if v_have is not null and v_have < x.qty then
      raise exception 'Omborda bu tovardan % dona qolgan, vazvratda % dona qaytgan — bekor qilib bo''lmaydi', v_have, x.qty;
    end if;
    if v_have is not null then
      update products set qty = qty - x.qty where id = i.product_id;
      insert into stock_moves (product_id, delta, reason, user_id, ref) values (i.product_id, -x.qty, 'tuzatish', auth.uid(), 'bekor vazvrat ' || s.no);
    end if;
  end if;
  if x.to_debt then
    select * into d from customer_debts where sale_id = x.sale_id for update;
    if found then
      perform set_config('comtech.recalc', '1', true);
      update customer_debts set amount_uzs = amount_uzs + x.refund_uzs where id = d.id;
      perform set_config('comtech.recalc', '0', true);
    end if;
  end if;
  delete from sale_returns where id = p_id;
  perform cancel_log_add('vazvrat', 'sotuv №' || s.no, i.name || ' ×' || x.qty, x.refund_uzs,
    jsonb_build_object('return', to_jsonb(x), 'item', to_jsonb(i)), p_reason);
  return jsonb_build_object('ok', true);
end $$;

-------------------------------------------------------------------------------
-- 3) Ombor kirimi / tuzatishni bekor qilish: tovar soni shu qadar kamayadi (yoki ko'payadi)
-------------------------------------------------------------------------------
create or replace function move_cancel(p_id bigint, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m stock_moves; v_have int; v_name text;
begin
  if not can_cancel() then raise exception 'Bekor qilishga ruxsat yo''q. Rahbardan ruxsat so''rang.'; end if;
  select * into m from stock_moves where id = p_id for update;
  if not found then raise exception 'Yozuv topilmadi'; end if;
  if m.reason in ('sotuv','vazvrat') then raise exception 'Sotuv va vazvratni "Sotuv" bo''limida bekor qiling'; end if;
  select qty, name into v_have, v_name from products where id = m.product_id for update;
  if v_have is not null and v_have - m.delta < 0 then
    raise exception 'Omborda % dona qolgan — bu kirimni (% dona) to''liq bekor qilib bo''lmaydi', v_have, m.delta;
  end if;
  update products set qty = qty - m.delta where id = m.product_id;
  delete from stock_moves where id = p_id;
  perform cancel_log_add('kirim', v_name, m.reason || ' ' || (case when m.delta > 0 then '+' else '' end) || m.delta || ' dona', null,
    jsonb_build_object('move', to_jsonb(m)), p_reason);
  return jsonb_build_object('ok', true);
end $$;

-------------------------------------------------------------------------------
-- 4) Rasxod (oylik ham) va 5) nasiya to'lovini bekor qilish
-------------------------------------------------------------------------------
create or replace function expense_cancel(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare e expenses;
begin
  if not can_cancel() then raise exception 'Bekor qilishga ruxsat yo''q. Rahbardan ruxsat so''rang.'; end if;
  select * into e from expenses where id = p_id for update;
  if not found then raise exception 'Rasxod topilmadi'; end if;
  perform set_config('comtech.nolog', '1', true);
  delete from expenses where id = p_id;
  perform set_config('comtech.nolog', '0', true);
  perform cancel_log_add('rasxod', e.cat, coalesce(nullif(e.note,''), e.cat), e.amount_uzs, to_jsonb(e), p_reason);
end $$;

create or replace function cpay_cancel(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare p customer_payments; d customer_debts;
begin
  if not can_cancel() then raise exception 'Bekor qilishga ruxsat yo''q. Rahbardan ruxsat so''rang.'; end if;
  select * into p from customer_payments where id = p_id for update;
  if not found then raise exception 'To''lov topilmadi'; end if;
  select * into d from customer_debts where id = p.debt_id;
  perform set_config('comtech.nolog', '1', true);
  delete from customer_payments where id = p_id;
  perform set_config('comtech.nolog', '0', true);
  perform cancel_log_add('nasiya_tolov', d.client_name, d.client_name || ' · ' || p.pay, p.amount_uzs,
    jsonb_build_object('payment', to_jsonb(p), 'debt', to_jsonb(d)), p_reason);
end $$;

-------------------------------------------------------------------------------
-- 6) Rahbar to'g'ridan-to'g'ri o'chirgan yozuvlar ham tarixga tushsin
-------------------------------------------------------------------------------
create or replace function cancel_log_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_kind text := tg_argv[0]; v_ref text; v_sum text; v_amt numeric;
begin
  if current_setting('comtech.nolog', true) = '1' then return old; end if;
  if v_kind = 'rasxod' then v_ref := old.cat; v_sum := coalesce(nullif(old.note,''), old.cat); v_amt := old.amount_uzs;
  elsif v_kind = 'nasiya_tolov' then v_ref := null; v_sum := 'to''lov · ' || old.pay; v_amt := old.amount_uzs;
  elsif v_kind = 'nasiya' then v_ref := old.client_name; v_sum := old.client_name; v_amt := old.amount_uzs;
  elsif v_kind = 'qarz' then v_ref := old.supplier; v_sum := coalesce(old.supplier,'') || ' · ' || coalesce(old.item_name,''); v_amt := null;
  elsif v_kind = 'tovar' then v_ref := old.name; v_sum := old.name || ' · ' || old.qty || ' dona'; v_amt := null;
  elsif v_kind = 'kpi' then v_ref := old.month; v_sum := coalesce(old.reason,'KPI'); v_amt := old.amount;
  end if;
  perform cancel_log_add(v_kind, v_ref, v_sum, v_amt, to_jsonb(old), null);
  return old;
end $$;

drop trigger if exists clog_ad on expenses;
create trigger clog_ad after delete on expenses for each row execute function cancel_log_trg('rasxod');
drop trigger if exists clog_ad on customer_payments;
create trigger clog_ad after delete on customer_payments for each row execute function cancel_log_trg('nasiya_tolov');
drop trigger if exists clog_ad on customer_debts;
create trigger clog_ad after delete on customer_debts for each row execute function cancel_log_trg('nasiya');
drop trigger if exists clog_ad on supplier_debts;
create trigger clog_ad after delete on supplier_debts for each row execute function cancel_log_trg('qarz');
drop trigger if exists clog_ad on products;
create trigger clog_ad after delete on products for each row execute function cancel_log_trg('tovar');
drop trigger if exists clog_ad on kpi_bonus;
create trigger clog_ad after delete on kpi_bonus for each row execute function cancel_log_trg('kpi');

revoke execute on function sale_cancel(uuid,text), return_cancel(uuid,text), move_cancel(bigint,text), expense_cancel(uuid,text), cpay_cancel(uuid,text), can_cancel() from anon, public;
grant execute on function sale_cancel(uuid,text), return_cancel(uuid,text), move_cancel(bigint,text), expense_cancel(uuid,text), cpay_cancel(uuid,text), can_cancel() to authenticated;
