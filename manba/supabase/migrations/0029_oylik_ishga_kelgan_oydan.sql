-- Oylik: xodim ishga kelgan (dasturga qo'shilgan) oydan oldingi oylarga oylik hisoblanmaydi.
-- Avval oklad har bir o'tgan oyga yozilib, "Avvalgi oylardan qolgan" noto'g'ri katta chiqardi.
do $m$ begin
  execute replace(pg_get_functiondef('public.payroll'::regproc), $$where pr.role <> 'owner' and pr.active$$, $$where pr.role <> 'owner' and pr.active
      and to_char(tz_day(pr.created_at),'YYYY-MM') <= p_month  -- ishga kelmasdan oldingi oylarga oylik yozilmaydi$$);
end $m$;
