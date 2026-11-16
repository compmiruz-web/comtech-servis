// Umumiy yordamchilar: Telegram, Supabase (service), vaqt, formatlash
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

export const env = (k: string, def = '') => Deno.env.get(k) ?? def;

/** Server kaliti: eski (SERVICE_ROLE) yoki yangi (SECRET_KEYS) ko'rinishda bo'lishi mumkin */
function serviceKey() {
  const k = env('SUPABASE_SERVICE_ROLE_KEY');
  if (k) return k;
  try { const j = JSON.parse(env('SUPABASE_SECRET_KEYS', '{}')); return j.default || Object.values(j)[0] || ''; } catch { return ''; }
}
export const admin = () =>
  createClient(env('SUPABASE_URL'), serviceKey(), { auth: { persistSession: false } });

export const fmt = (n: unknown) =>
  String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Toshkent vaqti: { day: '2026-11-01', hm: '21:05' } */
export function tashkentNow(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).reduce((a: Record<string, string>, x) => (a[x.type] = x.value, a), {});
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
}
export const dmy = (day: string) => day.split('-').reverse().join('.');

const TG = () => `https://api.telegram.org/bot${env('TG_BOT_TOKEN')}`;

export async function tg(method: string, body: Record<string, unknown>) {
  const r = await fetch(`${TG()}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}

export async function tgForm(method: string, form: FormData) {
  const r = await fetch(`${TG()}/${method}`, { method: 'POST', body: form });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}

/** Telefonni solishtirish uchun: oxirgi 9 raqam (998 kodsiz) */
export const phoneKey = (p: string) => String(p || '').replace(/\D/g, '').slice(-9);

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const CATS: Record<string, string> = {
  qism: 'Ehtiyot qism', transport: 'Transport', ovqat: 'Ovqat', kommunal: 'Kommunal / internet',
  ijara: 'Ijara', oylik: 'Oylik / avans', boshqa: 'Boshqa',
};
export const PAYS: Record<string, string> = { naqd: 'Naqd', karta: 'Karta', otkazma: "O'tkazma" };

// ===== Kunlik so'rovlar: abed va davomat (tick ham, tg-bot ham ishlatadi) =====
export const hhmm = (t: string | null) => t ? new Date(t).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' }) : '';
export const ABED_KB = { inline_keyboard: [
  [1, 2, 3, 4, 5].map((n) => ({ text: String(n), callback_data: `ab:${n}` })),
  [6, 7, 8, 9, 10].map((n) => ({ text: String(n), callback_data: `ab:${n}` })),
  [{ text: "🚫 Bugun abed yo'q", callback_data: 'ab:0' }],
] };
/** Davomat xabari: kind = keldi | ketdi; workers = faol xodimlar; att = shu kun yozuvlari */
export function attMsg(kind: string, workers: any[], att: any[], cnt = 1) {
  const A = Object.fromEntries(att.map((a) => [a.user_id, a]));
  const lines = workers.map((w) => {
    const a = A[w.id] || {};
    if (a.off) return `🏖 ${w.name} — bugun yo'q`;
    if (kind === 'keldi') return a.came_at ? `✅ ${w.name} — ${hhmm(a.came_at)} da keldi` : `⏳ ${w.name} — ?`;
    if (a.left_at) return `🚪 ${w.name} — ${a.came_at ? hhmm(a.came_at) : '?'}–${hhmm(a.left_at)}`;
    if (!a.came_at) return `⏳ ${w.name} — kelgani belgilanmagan, ketdi?`;
    return a.left_at ? `🚪 ${w.name} — ${hhmm(a.came_at)}–${hhmm(a.left_at)}` : `⏳ ${w.name} — ${hhmm(a.came_at)} da kelgan, ketdi?`;
  });
  const pending = workers.filter((w) => { const a = A[w.id] || {}; return kind === 'keldi' ? !a.came_at && !a.off : !a.left_at && !a.off; });
  const head = kind === 'keldi' ? '🕘 Ishga nechida keldingiz?' : '🕖 Ishdan nechida ketyapsiz?';
  const text = [head, '', ...lines, '',
    pending.length ? (kind === 'keldi' ? 'Ismingiz tugmasini bosing (hozirgi vaqt yoziladi) yoki shu xabarga javob qilib yozing: "Aziz 09:10"' : 'Ketayotganda ismingiz tugmasini bosing yoki javob qilib yozing: "Aziz 19:30"') : '✅ Hammasi belgilandi',
    ...(cnt > 1 && pending.length ? [`⚠️ ${cnt}-marta so'ralyapti`] : [])].join('\n');
  const kb = pending.map((w) => kind === 'keldi'
    ? [{ text: `✅ ${w.name} keldi`, callback_data: `at:c:${w.id}` }, { text: `🏖 ${w.name} yo'q`, callback_data: `at:o:${w.id}` }]
    : [{ text: `🚪 ${w.name} ketdi`, callback_data: `at:l:${w.id}` }]);
  return { text, reply_markup: { inline_keyboard: kb }, pending: pending.length };
}
export async function staffList(db: any) {
  const { data } = await db.from('profiles').select('id,name,role,active').eq('active', true).neq('role', 'owner').order('created_at');
  return data || [];
}
