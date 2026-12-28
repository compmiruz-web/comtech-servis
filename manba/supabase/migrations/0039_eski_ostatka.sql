-- Berilgan oylik avval eng eski oyning qoldig'idan ("eski ostatka") ayiriladi, ortgani keyingi oylarga o'tadi.
-- Rasxod yozuvlari va kassa sanasi o'zgarmaydi: faqat qaysi oy yopilgani hisoblanadi.
-- payroll_base   — eski hisob (oy ichida hisoblangan summa), faqat ichki
-- payroll_ledger — hamma oylar bo'yicha yopilish hisobi, faqat ichki
-- payroll        — ilova chaqiradigan funksiya, ustunlari avvalgidek
do $m$ begin
  if to_regprocedure('public.payroll_base(text)') is null then
    alter function public.payroll(text) rename to payroll_base;
  end if;
end $m$;
revoke all on function public.payroll_base(text) from public, anon, authenticated;

create or replace function public.payroll_ledger()
returns table(month text, user_id uuid, name text, role text, oklad numeric, kpi numeric, kpi_base text, base numeric,
  kpi_sum numeric, total numeric, paid numeric, left_to_pay numeric, bonus numeric, fixed numeric)
language sql stable security definer set search_path to 'public' as $f$
  with cur as (select to_char(tz_day(now()), 'YYYY-MM') m),
  ms as (
    select to_char(d, 'YYYY-MM') m
      from generate_series(date_trunc('month', (select min(tz_day(created_at)) from profiles)::timestamp),
                           date_trunc('month', tz_day(now())::timestamp), interval '1 month') d
  ), r as (
    select ms.m, b.* from ms cross join lateral payroll_base(ms.m) b
  ), pool as (  -- hamma berilgan pul + minusga chiqqan oylar (jarima)
    select x.user_id, sum(greatest(-x.total, 0))
           + coalesce((select sum(e.amount_uzs) from expenses e where e.cat = 'oylik' and e.to_user = x.user_id
                         and to_char(tz_day(e.created_at), 'YYYY-MM') <= (select m from cur)), 0) p
      from r x group by x.user_id
  ), c as (
    select r.*, pool.p, sum(greatest(r.total, 0)) over (partition by r.user_id order by r.m) cum
      from r join pool on pool.user_id = r.user_id
  ), l as (
    select c.*, least(greatest(c.total, 0), greatest(c.cum - c.p, 0))
                -- ortiqcha berilgan pul shu oyda avans (minus) bo'lib turadi
                - case when c.m = (select m from cur) then greatest(c.p - c.cum, 0) else 0 end lft
      from c
  )
  select l.m, l.user_id, l.name, l.role, l.oklad, l.kpi, l.kpi_base, l.base, l.kpi_sum, l.total, l.total - l.lft, l.lft, l.bonus, l.fixed from l
$f$;
revoke all on function public.payroll_ledger() from public, anon, authenticated;

create or replace function public.payroll(p_month text)
returns table(user_id uuid, name text, role text, oklad numeric, kpi numeric, kpi_base text, base numeric,
  kpi_sum numeric, total numeric, paid numeric, left_to_pay numeric, bonus numeric, fixed numeric)
language sql stable security definer set search_path to 'public' as $f$
  select l.user_id, l.name, l.role, l.oklad, l.kpi, l.kpi_base, l.base, l.kpi_sum, l.total, l.paid, l.left_to_pay, l.bonus, l.fixed
    from payroll_ledger() l where l.month = p_month order by l.name
$f$;
revoke all on function public.payroll(text) from public, anon;
grant execute on function public.payroll(text) to authenticated, service_role;

-- Oylik cheki: shu oyda qo'lga berilgan pul va avvalgi oylardan qolgan eski ostatka
do $m$ declare d text := pg_get_functiondef('public.payroll_detail(uuid,text)'::regprocedure); n text; begin
  if d like '%old_left%' then return; end if;
  n := replace(d, $$'left', pr.left_to_pay,$$, $$'left', pr.left_to_pay,
    'old_left', (select coalesce(sum(l.left_to_pay), 0) from payroll_ledger() l where l.user_id = p_user and l.month < p_month),
    'paid_month', (select coalesce(sum(e.amount_uzs), 0) from expenses e where e.cat = 'oylik' and e.to_user = p_user
        and to_char(tz_day(e.created_at),'YYYY-MM') = p_month),$$);
  if n = d then raise exception 'payroll_detail kutilgan ko''rinishda emas'; end if;
  execute n;
end $m$;
