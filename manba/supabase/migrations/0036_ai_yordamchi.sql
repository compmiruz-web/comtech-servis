-- 0036: Telegram botdagi AI yordamchi (faqat rahbar uchun)
--   ai sxemasi — AI ko'ra oladigan yagona ma'lumot. Mijoz ismi, telefoni, nasiya, tovar qarzi, oylik va davomat bu yerda YO'Q:
--                AI (Google Gemini, bepul reja) yuborilgan matnni Google o'z mahsulotlari uchun ishlatadi
--   ai_query   — faqat o'qish: ai_reader roli bilan ai sxemasidan bitta SELECT, tranzaksiya read-only
--   ai_propose — AI taklif qilgan o'zgarishlarni tekshiradi (bazada sinab, qaytarib oladi), matnini bazadagi haqiqiy
--                qiymatlardan tuzadi va "kutilmoqda" holatida saqlaydi. Hech narsa o'zgarmaydi.
--   ai_confirm — rahbar "Ha" tugmasini bosganda bir marta bajaradi (hammasi yoki hech biri)
-- Hammasi faqat service_role (tg-bot) uchun ochiq.

create table if not exists ai_chat (
  id         bigserial primary key,
  chat       bigint not null,
  role       text not null check (role in ('user', 'assistant', 'note')),
  content    text not null,
  usage      jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ai_chat_idx on ai_chat (chat, id desc);
create table if not exists ai_pending (
  id         bigserial primary key,
  chat       bigint not null,
  user_id    uuid not null references profiles on delete cascade,
  actions    jsonb not null,
  preview    text not null,
  status     text not null default 'kutilmoqda' check (status in ('kutilmoqda', 'bajarildi', 'bekor')),
  result     jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table ai_chat enable row level security;
alter table ai_pending enable row level security;
revoke all on ai_chat, ai_pending from anon, authenticated;
grant all on ai_chat, ai_pending to service_role;
grant usage on sequence ai_chat_id_seq, ai_pending_id_seq to service_role;

-- Shu tranzaksiyada rahbar nomidan ishlash (faqat faol rahbar)
create or replace function ai_as_owner(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = p_user and role = 'owner' and active) then raise exception 'Faqat rahbar'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

-- AI ko'radigan sxema
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'ai_reader') then create role ai_reader nologin noinherit; end if;
end $$;
grant ai_reader to authenticator;   -- PostgREST sessiyasi shu rolga o'ta olishi uchun
create schema if not exists ai;
revoke all on schema ai from public;
grant usage on schema ai to ai_reader;

create or replace function ai.tz_day(ts timestamptz) returns date language sql immutable as $$ select (ts at time zone 'Asia/Tashkent')::date $$;
-- Erkin matndagi telefon raqamlarini yashirish
create or replace function ai.hide(t text) returns text language sql immutable as $$ select regexp_replace(t, '\+?\d[\d\s()-]{5,}\d', '***', 'g') $$;

create or replace view ai.products as select p.id, p.name, p.barcode, p.line, p.cond, p.qty,
    coalesce(p.sell_uzs, public.price_uzs(p.sell_usd, s.rate)) as price_uzs, p.sell_uzs, p.sell_usd, c.cost_usd, p.min_qty, p.created_at, p.last_in
  from public.products p cross join public.settings s left join public.product_costs c on c.product_id = p.id where s.id = 1;
create or replace view ai.stock_moves as select m.id, m.created_at, m.product_id, m.delta, m.reason, p.name as user_name
  from public.stock_moves m left join public.profiles p on p.id = m.user_id;
create or replace view ai.sales as select s.id, s.no, s.created_at, s.pay, s.total_uzs, s.rate, p.name as seller
  from public.sales s left join public.profiles p on p.id = s.user_id;
create or replace view ai.sale_items as select i.id, i.sale_id, i.product_id, i.name, i.line, i.cond, i.qty, i.price_uzs, i.list_price_uzs, c.cost_usd, c.rate,
    i.qty * (i.price_uzs - coalesce(c.cost_usd * c.rate, 0)) as profit_uzs
  from public.sale_items i left join public.sale_item_costs c on c.item_id = i.id;
create or replace view ai.sale_returns as select r.id, r.created_at, r.sale_id, r.item_id, r.qty, r.refund_uzs from public.sale_returns r;
create or replace view ai.expenses as select e.id, e.created_at, e.cat, e.amount_uzs, case when e.cat <> 'oylik' then ai.hide(e.note) end as note from public.expenses e;
create or replace view ai.repairs as select r.talon, r.created_at, r.device, r.model, ai.hide(r.problem) as problem, r.status, r.fee_uzs, p.name as master, r.done_at, r.refused_at, r.status_at
  from public.repairs r left join public.profiles p on p.id = r.master_id;
create or replace view ai.settings as select rate, rate_date from public.settings where id = 1;
-- Tayyor jamlanma hisobotlar (faqat umumiy sonlar, ismsiz)
create or replace function ai.day_summary(p_day date) returns jsonb language sql stable security definer set search_path = public as $$ select public.day_summary(p_day) $$;
create or replace function ai.month_summary(p_month text) returns jsonb language sql stable security definer set search_path = public as $$ select public.month_summary(p_month) $$;
create or replace function ai.analytics(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = public as $$ select public.analytics(p_from, p_to) $$;
revoke all on all tables in schema ai from public, anon, authenticated;
revoke execute on all functions in schema ai from public, anon, authenticated;
grant select on all tables in schema ai to ai_reader;
grant execute on all functions in schema ai to ai_reader;

-- Faqat o'qish. security INVOKER: rolni ai_reader ga tushirish uchun shart.
create or replace function ai_query(p_user uuid, p_sql text) returns jsonb
language plpgsql set search_path = ai as $$
declare v jsonb; s text := regexp_replace(trim(p_sql), ';\s*$', '');
begin
  if s !~* '^\s*(select|with)\M' then raise exception 'Faqat SELECT mumkin'; end if;
  if s ~ ';' then raise exception 'Bitta so''rov yozing (nuqta-vergulsiz)'; end if;
  if s ~* '(set_config|current_setting|pg_|dblink|lo_|information_schema|\mpublic\M|\mvault\M|\mnet\M\s*\.|\mauth\M\s*\.|\mcron\M\s*\.|\mstorage\M\s*\.|U&)' then raise exception 'Bu so''rovga ruxsat yo''q'; end if;
  perform public.ai_as_owner(p_user);
  perform set_config('role', 'ai_reader', true);
  perform set_config('transaction_read_only', 'on', true);
  execute 'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from (' || s || E'\n) q limit 201) t' into v;
  return v;
end $$;

-- Bot rahbar yozgan gapdagi mijoz ismini Google'ga yuborishdan oldin yashirishi uchun: ism so'zlari va ism emas so'zlar
create or replace function ai_name_words() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'names', (select coalesce(jsonb_agg(distinct n), '[]') from (select name n from clients union all select client_name from repairs union all select client_name from customer_debts) x where n is not null),
    'other', (select coalesce(jsonb_agg(distinct n), '[]') from (select name n from products union all select name from profiles union all select device from repairs union all select model from repairs) x where n is not null)) $$;

create or replace function ai_money(n numeric) returns text language sql immutable strict as $$
  select replace(to_char(round(n), 'FM999,999,999,999,990'), ',', ' ') || ' so''m' $$;
create or replace function ai_line(p text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(company->'lines'->p->>'title', '') from settings where id = 1),
    case p when 'noutbuk' then 'Noutbuklar' when 'kompyuter' then 'Kompyuter / qismlar' when 'servis' then 'Servis' else p end) $$;

-- Bitta amalning odam o'qiydigan matni: eski qiymat -> yangi qiymat (bazadan olinadi, AI matni emas)
create or replace function ai_describe(a jsonb) returns text
language plpgsql stable security definer set search_path = public as $$
declare k text := a->>'type'; p products; c numeric; r repairs; it jsonb; t text; v_rate numeric; v_sum numeric := 0; v_pr numeric; s sales; si sale_items; e expenses; x sale_returns; m stock_moves;
begin
  select rate into v_rate from settings where id = 1;
  if k in ('product_update', 'stock_add', 'product_delete') then
    select * into p from products where id = (a->>'product_id')::uuid;
    if not found then raise exception 'Tovar topilmadi: %', a->>'product_id'; end if;
    select cost_usd into c from product_costs where product_id = p.id;
  end if;
  if k = 'product_update' then
    t := '✏️ ' || p.name;
    if a->>'name' is not null then t := t || E'\n   nomi: ' || (a->>'name'); end if;
    if a->>'sell_uzs' is not null or a->>'sell_usd' is not null then
      t := t || E'\n   narxi: ' || case when p.sell_uzs is not null then ai_money(p.sell_uzs) else '$' || p.sell_usd end || ' → '
        || case when a->>'sell_uzs' is not null then ai_money((a->>'sell_uzs')::numeric) else '$' || (a->>'sell_usd') end; end if;
    if a->>'cost_usd' is not null then t := t || E'\n   kelish narxi: $' || coalesce(c::text, '?') || ' → $' || (a->>'cost_usd'); end if;
    if a->>'qty' is not null then t := t || E'\n   soni: ' || p.qty || ' → ' || (a->>'qty') || ' dona'; end if;
    if a->>'line' is not null then t := t || E'\n   bo''limi: ' || ai_line(p.line) || ' → ' || ai_line(a->>'line'); end if;
    if a->>'cond' is not null then t := t || E'\n   holati: ' || p.cond || ' → ' || (a->>'cond'); end if;
    if a->>'barcode' is not null then t := t || E'\n   shtrix-kod: ' || p.barcode || ' → ' || (a->>'barcode'); end if;
    if a->>'min_qty' is not null then t := t || E'\n   kam qoldi chegarasi: ' || coalesce(p.min_qty::text, 'yo''q') || ' → ' || (a->>'min_qty'); end if;
  elsif k = 'product_add' then
    t := '🆕 Yangi tovar: ' || (a->>'name') || E'\n   ' || ai_line(coalesce(a->>'line', 'kompyuter')) || ' · ' || coalesce(a->>'qty', '0') || ' dona'
      || case when a->>'cond' = 'bu' then ' · B/U' else '' end || E'\n   kelish $' || coalesce(a->>'cost_usd', '?') || ', sotish '
      || case when a->>'sell_uzs' is not null then ai_money((a->>'sell_uzs')::numeric) else '$' || coalesce(a->>'sell_usd', '?') end;
  elsif k = 'stock_add' then
    t := '📦 Kirim: ' || p.name || E'\n   ' || p.qty || ' + ' || (a->>'qty') || ' = ' || (p.qty + (a->>'qty')::int) || ' dona'
      || coalesce(E'\n   kelish narxi: $' || coalesce(c::text, '?') || ' → $' || (a->>'cost_usd'), '')
      || case when a->>'sell_uzs' is not null then E'\n   sotish narxi: ' || ai_money((a->>'sell_uzs')::numeric) when a->>'sell_usd' is not null then E'\n   sotish narxi: $' || (a->>'sell_usd') else '' end;
  elsif k = 'product_delete' then
    t := '🗑 Tovarni o''chirish: ' || p.name || ' (' || p.qty || ' dona)';
  elsif k = 'sale' then
    t := '🛒 Sotuv (' || (a->>'pay') || ')' || coalesce(' · ' || (a->>'date'), '');
    for it in select * from jsonb_array_elements(coalesce(a->'items', '[]')) loop
      select * into p from products where id = (it->>'product_id')::uuid;
      if not found then raise exception 'Tovar topilmadi: %', it->>'product_id'; end if;
      v_pr := coalesce((it->>'price')::numeric, p.sell_uzs, price_uzs(p.sell_usd, v_rate));
      v_sum := v_sum + v_pr * (it->>'qty')::int;
      t := t || E'\n   ' || p.name || ' × ' || (it->>'qty') || ' = ' || ai_money(v_pr * (it->>'qty')::int);
    end loop;
    t := t || E'\n   Jami: ' || ai_money(v_sum);
  elsif k = 'expense' then
    t := '💸 Rasxod: ' || ai_money((a->>'amount_uzs')::numeric) || ' · ' || (a->>'cat') || coalesce(' · ' || (select name from profiles where id = (a->>'to_user')::uuid), '')
      || coalesce(' · ' || nullif(a->>'note', ''), '') || coalesce(' · ' || (a->>'date'), '');
  elsif k = 'repair_update' then
    select * into r from repairs where talon = (a->>'talon')::int;
    if not found then raise exception '№% talon topilmadi', a->>'talon'; end if;
    t := '🔧 №' || r.talon || ' · ' || concat_ws(' ', r.device, r.model);
    if a->>'status' is not null then t := t || E'\n   holati: ' || r.status || ' → ' || (a->>'status') || case when a->>'status' = 'tayyor' and r.status <> 'tayyor' then ' (mijozga xabar ketadi)' else '' end; end if;
    if a->>'fee_uzs' is not null then t := t || E'\n   narxi: ' || ai_money(r.fee_uzs) || ' → ' || ai_money((a->>'fee_uzs')::numeric); end if;
    if a->>'problem' is not null then t := t || E'\n   muammo: ' || (a->>'problem'); end if;
    if a->>'device' is not null then t := t || E'\n   qurilma: ' || (a->>'device'); end if;
    if a->>'model' is not null then t := t || E'\n   modeli: ' || (a->>'model'); end if;
    if a->>'master_id' is not null then t := t || E'\n   usta: ' || coalesce((select name from profiles where id = (a->>'master_id')::uuid), '?'); end if;
  elsif k = 'rate_set' then
    t := '💱 Dollar kursi: ' || ai_money(v_rate) || ' → ' || ai_money((a->>'rate')::numeric);
  elsif k = 'return' then
    select * into si from sale_items where id = (a->>'item_id')::bigint;
    if not found then raise exception 'Sotuv qatori topilmadi'; end if;
    select * into s from sales where id = si.sale_id;
    t := '↩️ Vazvrat: sotuv №' || s.no || ' · ' || si.name || ' × ' || (a->>'qty') || ' = ' || ai_money(si.price_uzs * (a->>'qty')::int);
  elsif k = 'cancel' then
    t := '🚫 Bekor qilish: ';
    case a->>'what'
      when 'sale' then select * into s from sales where id = (a->>'id')::uuid; if not found then raise exception 'Sotuv topilmadi'; end if;
        t := t || 'sotuv №' || s.no || ' · ' || ai_money(s.total_uzs) || ' · ' || coalesce((select string_agg(name || ' × ' || qty, ', ') from sale_items where sale_id = s.id), '');
      when 'expense' then select * into e from expenses where id = (a->>'id')::uuid; if not found then raise exception 'Rasxod topilmadi'; end if;
        t := t || 'rasxod · ' || ai_money(e.amount_uzs) || ' · ' || e.cat || coalesce(' · ' || nullif(e.note, ''), '');
      when 'return' then select * into x from sale_returns where id = (a->>'id')::uuid; if not found then raise exception 'Vazvrat topilmadi'; end if;
        t := t || 'vazvrat · ' || ai_money(x.refund_uzs) || ' · ' || coalesce((select name from sale_items where id = x.item_id), '');
      when 'stock_move' then select * into m from stock_moves where id = (a->>'id')::bigint; if not found then raise exception 'Kirim topilmadi'; end if;
        t := t || m.reason || ' ' || m.delta || ' dona · ' || coalesce((select name from products where id = m.product_id), '');
      else raise exception 'Nimani bekor qilish noma''lum: %', a->>'what';
    end case;
  else raise exception 'Noma''lum amal: %', k;
  end if;
  return t;
end $$;

-- Bitta amalni bajarish (ai_as_owner chaqirilgan bo'lishi shart). p_dry: sinov — sotuv raqami sarflanmasin
create or replace function ai_exec(a jsonb, p_dry boolean) returns text
language plpgsql security definer set search_path = public as $$
declare k text := a->>'type'; p products; v_id uuid; v_bar text; j jsonb; it jsonb; r repairs; v_rate numeric; v_list numeric; v_need int;
begin
  if not is_owner() then raise exception 'Faqat rahbar'; end if;
  select rate into v_rate from settings where id = 1;
  if a->>'line' is not null and not exists (select 1 from settings where id = 1 and company->'lines' ? (a->>'line')) then raise exception 'Bunday bo''lim yo''q: %', a->>'line'; end if;
  if coalesce((a->>'sell_uzs')::numeric, 0) < 0 or coalesce((a->>'sell_usd')::numeric, 0) < 0 or coalesce((a->>'cost_usd')::numeric, 0) < 0 or coalesce((a->>'fee_uzs')::numeric, 0) < 0 then raise exception 'Narx manfiy bo''lmaydi'; end if;

  if k = 'product_update' then
    select * into p from products where id = (a->>'product_id')::uuid for update;
    if not found then raise exception 'Tovar topilmadi'; end if;
    if a->>'qty' is not null and a->>'was_qty' is not null and p.qty <> (a->>'was_qty')::int then
      raise exception '%: soni shu orada o''zgargan (hozir % dona). Qaytadan so''rang', p.name, p.qty; end if;
    j := jsonb_build_object('id', p.id, 'name', coalesce(nullif(trim(a->>'name'), ''), p.name), 'barcode', coalesce(nullif(trim(a->>'barcode'), ''), p.barcode),
      'line', coalesce(a->>'line', p.line), 'qty', coalesce((a->>'qty')::int, p.qty));
    if a->>'sell_uzs' is not null then j := j || jsonb_build_object('sell_uzs', a->>'sell_uzs');
    elsif a->>'sell_usd' is not null then j := j || jsonb_build_object('sell_usd', a->>'sell_usd', 'sell_uzs', null); end if;
    if a->>'cost_usd' is not null then j := j || jsonb_build_object('cost_usd', a->>'cost_usd'); end if;
    perform owner_product_save(j);
    j := '{}';
    if a->>'cond' is not null then j := j || jsonb_build_object('cond', a->>'cond'); end if;
    if a->>'min_qty' is not null then j := j || jsonb_build_object('min_qty', a->>'min_qty'); end if;
    if j <> '{}' then perform product_set_extra(p.id, j); end if;
  elsif k = 'product_add' then
    if a->>'cost_usd' is null or (a->>'sell_uzs' is null and a->>'sell_usd' is null) then raise exception 'Yangi tovar uchun kelish va sotish narxi kerak'; end if;
    v_bar := nullif(trim(a->>'barcode'), '');
    while v_bar is null or (a->>'barcode' is null and exists (select 1 from products where barcode = v_bar)) loop
      v_bar := '20' || lpad((floor(random() * 1e10))::bigint::text, 10, '0');
    end loop;
    v_id := owner_product_save(jsonb_build_object('name', a->>'name', 'barcode', v_bar, 'line', coalesce(a->>'line', 'kompyuter'), 'qty', coalesce(a->>'qty', '0'),
      'cost_usd', a->>'cost_usd', 'sell_usd', a->>'sell_usd', 'sell_uzs', a->>'sell_uzs'));
    if a->>'cond' is not null then perform product_set_extra(v_id, jsonb_build_object('cond', a->>'cond')); end if;
  elsif k = 'stock_add' then
    select * into p from products where id = (a->>'product_id')::uuid;
    if not found then raise exception 'Tovar topilmadi'; end if;
    perform stock_in(p.barcode, p.name, p.line, (a->>'qty')::int, (a->>'cost_usd')::numeric, (a->>'sell_usd')::numeric, (a->>'sell_uzs')::numeric);
  elsif k = 'product_delete' then
    perform owner_product_delete((a->>'product_id')::uuid);
  elsif k = 'sale' then
    if coalesce(a->>'pay', '') not in ('naqd', 'karta', 'otkazma') then raise exception 'To''lov turi kerak: naqd, karta yoki otkazma (nasiya dasturda)'; end if;
    if jsonb_array_length(coalesce(a->'items', '[]')) = 0 then raise exception 'Sotuvda tovar yo''q'; end if;
    if p_dry then
      -- make_sale chek raqamini sarflaydi, shuning uchun sinovda faqat tekshiramiz
      for it in select * from jsonb_array_elements(a->'items') loop
        select * into p from products where id = (it->>'product_id')::uuid;
        if not found then raise exception 'Tovar topilmadi'; end if;
        select sum((q->>'qty')::int) into v_need from jsonb_array_elements(a->'items') q where q->>'product_id' = it->>'product_id';
        if (it->>'qty')::int < 1 or p.qty < v_need then raise exception '%: omborda faqat % dona bor', p.name, p.qty; end if;
        v_list := coalesce(p.sell_uzs, price_uzs(p.sell_usd, v_rate));
        if (it->>'price')::numeric > v_list then raise exception '%: narx asl narxdan (%) yuqori bo''lmasin — avval tovar narxini o''zgartiring', p.name, ai_money(v_list); end if;
      end loop;
      perform day_ts((a->>'date')::date);
      return null;
    end if;
    j := make_sale(a->'items', a->>'pay', null, (a->>'date')::date);
    return 'Sotuv №' || (j->>'no') || ' · ' || ai_money((j->>'total_uzs')::numeric);
  elsif k = 'expense' then
    if coalesce((a->>'amount_uzs')::numeric, 0) <= 0 then raise exception 'Rasxod summasi kerak'; end if;
    if a->>'cat' = 'oylik' and a->>'to_user' is null then raise exception 'Oylik kimga berilganini ko''rsating (to_user)'; end if;
    insert into expenses (created_at, user_id, cat, amount_uzs, note, to_user)
    values (day_ts((a->>'date')::date), auth.uid(), a->>'cat', (a->>'amount_uzs')::numeric, nullif(a->>'note', ''), (a->>'to_user')::uuid);
  elsif k = 'repair_update' then
    select * into r from repairs where talon = (a->>'talon')::int for update;
    if not found then raise exception '№% talon topilmadi', a->>'talon'; end if;
    if a->>'status' = 'tayyor' and r.status <> 'tayyor' and coalesce((a->>'fee_uzs')::numeric, r.fee_uzs) = 0 and coalesce((a->>'free')::boolean, false) is false then
      raise exception '№%: ta''mir narxi yozilmagan. Narxini so''rang; bepul bo''lsa free=true bering', r.talon; end if;
    update repairs set status = coalesce(a->>'status', status), fee_uzs = coalesce((a->>'fee_uzs')::numeric, fee_uzs), problem = coalesce(a->>'problem', problem),
      device = coalesce(a->>'device', device), model = coalesce(a->>'model', model), master_id = coalesce((a->>'master_id')::uuid, master_id),
      ask_msg_id = case when a->>'status' is not null then null else ask_msg_id end,
      notified_at = case when a->>'status' = 'tayyor' and status <> 'tayyor' then null else notified_at end
    where talon = r.talon;
  elsif k = 'rate_set' then
    if (a->>'rate')::numeric not between 1000 and 100000 then raise exception 'Kurs noto''g''ri: %', a->>'rate'; end if;
    update settings set rate = (a->>'rate')::numeric, rate_date = tz_day(now()) where id = 1;
  elsif k = 'return' then
    perform make_return((a->>'item_id')::bigint, (a->>'qty')::int, a->>'reason', (a->>'date')::date);
  elsif k = 'cancel' then
    case a->>'what'
      when 'sale' then perform sale_cancel((a->>'id')::uuid, a->>'reason');
      when 'expense' then perform expense_cancel((a->>'id')::uuid, a->>'reason');
      when 'return' then perform return_cancel((a->>'id')::uuid, a->>'reason');
      when 'stock_move' then perform move_cancel((a->>'id')::bigint, a->>'reason');
      else raise exception 'Nimani bekor qilish noma''lum';
    end case;
  else raise exception 'Noma''lum amal: %', k;
  end if;
  return null;
end $$;

create or replace function ai_propose(p_user uuid, p_chat bigint, p_actions jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a jsonb; v_all jsonb := '[]'; v_text text := ''; v_id bigint; p products; v_k numeric; n int := 0; v_err text;
begin
  perform ai_as_owner(p_user);
  if jsonb_typeof(p_actions) <> 'array' or jsonb_array_length(p_actions) = 0 then raise exception 'Amal yo''q'; end if;
  for a in select jsonb_strip_nulls(x) from jsonb_array_elements(p_actions) x loop
    if a->>'type' = 'bulk_price' then
      -- ko'p tovar narxini foizga o'zgartirish: har bir tovar alohida amalga aylanadi
      v_k := 1 + (a->>'percent')::numeric / 100;
      if v_k is null or v_k <= 0 or v_k > 10 then raise exception 'Foiz noto''g''ri'; end if;
      if a->>'line' is null and a->>'name_like' is null and a->>'cond' is null and coalesce((a->>'all')::boolean, false) is false then raise exception 'Qaysi tovarlar? line, name_like, cond yoki all=true bering'; end if;
      n := 0;
      for p in select * from products where (a->>'line' is null or line = a->>'line') and (a->>'cond' is null or cond = a->>'cond')
          and (a->>'name_like' is null or name ilike '%' || (a->>'name_like') || '%') order by name loop
        n := n + 1;
        v_all := v_all || jsonb_build_array(jsonb_build_object('type', 'product_update', 'product_id', p.id) || case when p.sell_uzs is not null
          then jsonb_build_object('sell_uzs', round(p.sell_uzs * v_k / 1000) * 1000) else jsonb_build_object('sell_usd', round(p.sell_usd * v_k, 2)) end);
      end loop;
      if n = 0 then raise exception 'Bu shartga mos tovar topilmadi'; end if;
    else
      if a->>'type' = 'product_update' and a->>'qty' is not null then
        a := a || jsonb_build_object('was_qty', (select qty from products where id = (a->>'product_id')::uuid));
      end if;
      v_all := v_all || jsonb_build_array(a);
    end if;
  end loop;
  if jsonb_array_length(v_all) > 500 then raise exception 'Bir martada 500 tadan ko''p o''zgarish mumkin emas'; end if;
  -- Sinov: matn tuzamiz, amalni bajarib ko'ramiz va hammasini qaytarib olamiz
  begin
    for a in select * from jsonb_array_elements(v_all) loop
      v_text := v_text || case when v_text = '' then '' else E'\n' end || ai_describe(a);
      perform ai_exec(a, true);
    end loop;
    raise exception 'AI_SINOV_OK';
  exception when others then
    v_err := sqlerrm;
  end;
  if v_err <> 'AI_SINOV_OK' then return jsonb_build_object('ok', false, 'error', v_err); end if;
  insert into ai_pending (chat, user_id, actions, preview) values (p_chat, p_user, v_all, v_text) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'preview', v_text, 'count', jsonb_array_length(v_all));
end $$;

create or replace function ai_confirm(p_id bigint, p_user uuid, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v ai_pending; a jsonb; v_r text; v_res jsonb := '[]';
begin
  perform ai_as_owner(p_user);
  select * into v from ai_pending where id = p_id and user_id = p_user for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'Topilmadi'); end if;
  if v.status <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'why', case v.status when 'bajarildi' then 'Allaqachon bajarilgan' else 'Bekor qilingan' end, 'done', true); end if;
  if not p_ok then
    update ai_pending set status = 'bekor', decided_at = now() where id = p_id;
    return jsonb_build_object('ok', true, 'preview', v.preview, 'result', v_res);
  end if;
  if v.created_at < now() - interval '1 hour' then
    update ai_pending set status = 'bekor', decided_at = now() where id = p_id;
    return jsonb_build_object('ok', false, 'why', 'Taklif eskirgan (1 soatdan oshgan). Qaytadan yozing', 'done', true);
  end if;
  for a in select * from jsonb_array_elements(v.actions) loop
    v_r := ai_exec(a, false);
    if v_r is not null then v_res := v_res || jsonb_build_array(v_r); end if;
  end loop;
  update ai_pending set status = 'bajarildi', decided_at = now(), result = v_res where id = p_id;
  return jsonb_build_object('ok', true, 'preview', v.preview, 'result', v_res);
end $$;

revoke execute on function ai_as_owner(uuid), ai_query(uuid, text), ai_money(numeric), ai_name_words(), ai_line(text), ai_describe(jsonb),
  ai_exec(jsonb, boolean), ai_propose(uuid, bigint, jsonb), ai_confirm(bigint, uuid, boolean) from public, anon, authenticated;
grant execute on function ai_as_owner(uuid), ai_query(uuid, text), ai_name_words(), ai_propose(uuid, bigint, jsonb), ai_confirm(bigint, uuid, boolean) to service_role;
