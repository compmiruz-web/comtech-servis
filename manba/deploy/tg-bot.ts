// tg-bot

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

export const TG = () => `https://api.telegram.org/bot${env('TG_BOT_TOKEN')}`;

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
  // Telegram ID'si bog'langan faol xodimlar (rahbar ham); hech kim bog'lanmagan bo'lsa — rahbardan boshqa faollar
  const { data } = await db.from('profiles').select('id,name,role,active,tg_id').eq('active', true).order('created_at');
  const all = data || [], linked = all.filter((p: any) => p.tg_id);
  return linked.length ? linked : all.filter((p: any) => p.role !== 'owner');
}
export const escH = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const durTxt = (min: number) => `${Math.floor(min / 60)} soat ${Math.round(min % 60)} daqiqa`;
const mention = (w: any) => w.tg_id ? `<a href="tg://user?id=${w.tg_id}">${escH(w.name)}</a>` : `<b>${escH(w.name)}</b>`;
/** Har bir xodimga alohida so'rov (guruhda, ismi bilan belgilanadi). kind: keldi | ketdi */
export function attPrompt(kind: string, w: any, a: any = {}) {
  if (kind === 'keldi') return {
    text: `👤 ${mention(w)}, ishga soat nechida keldingiz?\n\n"✅ Hozir keldim" — hozirgi vaqt yoziladi. Boshqa vaqt bo'lsa shu xabarga javob qilib yozing, masalan: 09:15`,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: '✅ Hozir keldim', callback_data: `at:c:${w.id}` }, { text: '⏰ Vaqtni yozaman', callback_data: `at:tc:${w.id}` }],
      [{ text: "🏖 Bugun ishda emasman", callback_data: `at:o:${w.id}` }]] },
  };
  return {
    text: `👤 ${mention(w)}, ishdan soat nechida ketyapsiz?${a.came_at ? `\nKelgan vaqtingiz: ${hhmm(a.came_at)}` : ''}\n\n"🚪 Hozir ketyapman" — hozirgi vaqt yoziladi. Boshqa vaqt bo'lsa shu xabarga javob qilib yozing, masalan: 19:10`,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: '🚪 Hozir ketyapman', callback_data: `at:l:${w.id}` }, { text: '⏰ Vaqtni yozaman', callback_data: `at:tl:${w.id}` }]] },
  };
}
/** Belgilangandan keyingi matn */
export function attDoneText(w: any, a: any) {
  if (a.off) return `🏖 ${escH(w.name)} — bugun ishda emas`;
  if (a.left_at) return `🚪 ${escH(w.name)} — ${a.came_at ? hhmm(a.came_at) : '?'} – ${hhmm(a.left_at)}${a.came_at ? ` · ${durTxt((Date.parse(a.left_at) - Date.parse(a.came_at)) / 60000)}` : ''}`;
  return `✅ ${escH(w.name)} — ${hhmm(a.came_at)} da keldi`;
}
/** Oy bo'yicha ishlagan vaqt (daqiqa) */
export async function monthAtt(db: any, uid: string, day: string) {
  const m = day.slice(0, 7);
  const { data } = await db.from('attendance').select('*').eq('user_id', uid).gte('day', m + '-01').lte('day', m + '-31');
  let min = 0, days = 0, open = 0;
  for (const a of data || []) { if (a.off) continue; if (a.came_at && a.left_at) { min += Math.max(0, (Date.parse(a.left_at) - Date.parse(a.came_at)) / 60000); days++; } else if (a.came_at) open++; }
  return { min, days, open };
}
const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
/** Xodimning shaxsiy Telegramiga: bugungi kelish/ketish va oy jami */
export async function attDM(db: any, w: any, day: string, a: any) {
  if (!w.tg_id) return;
  const mo = await monthAtt(db, w.id, day);
  const lines = [`🗓 ${dmy(day)} — davomat`,
    a.off ? "🏖 Bugun ishda emassiz" : `✅ Keldingiz: ${a.came_at ? hhmm(a.came_at) : '—'}`,
    ...(a.left_at ? [`🚪 Ketdingiz: ${hhmm(a.left_at)}`] : []),
    ...(a.came_at && a.left_at ? [`⏱ Bugun: ${durTxt((Date.parse(a.left_at) - Date.parse(a.came_at)) / 60000)}`] : []),
    '', `📊 ${OYLAR[Number(day.slice(5, 7)) - 1]}: ${mo.days} kun, ${durTxt(mo.min)}`];
  await tg('sendMessage', { chat_id: w.tg_id, text: lines.join('\n') }).catch(() => {});
}

// Telegram bot webhook.
// Mijoz: /start -> raqamini yuboradi -> qurilmasi tayyor bo'lganda shu chatga xabar keladi.
//        /holat yoki "📋 Qurilmalarim" -> o'z qurilmalari holati.
//        talon raqamini yozadi (masalan 1250) -> o'sha qurilma holati; tayyor bo'lsa "Olib ketaman" tugmasi.
// Guruh yoki kanal: /id -> chat ID ni ko'rsatadi (sozlamalarga yozish uchun).

const ST: Record<string, string> = { qabul: '📥 Qabul qilindi', diag: '🔍 Diagnostikada', tamir: "🔧 Ta'mirda", tayyor: '✅ Tayyor', berildi: '📦 Topshirilgan' };
const MENU = { keyboard: [[{ text: '📋 Qurilmalarim' }]], resize_keyboard: true, is_persistent: true };
const ASK_PHONE = { keyboard: [[{ text: '📱 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };

type Db = ReturnType<typeof admin>;

function readyButtons(talon: number) {
  return { inline_keyboard: [[{ text: '🚗 Olib ketaman', callback_data: `pick:${talon}` }, { text: "📞 Qo'ng'iroq qiling", callback_data: `call:${talon}` }]] };
}

// ===== Rahbar rejimi (Sozlamalar → Telegram → "Botda boshqaruvchilar") =====
const isAdmin = (s: any, id: unknown) => (s.tg?.admins || []).map(String).includes(String(id));
const ST_ORDER = ['qabul', 'diag', 'tamir', 'tayyor', 'berildi'];
function adminButtons(talon: number, status: string) {
  const b = (st: string) => ({ text: (st === status ? '● ' : '') + ST[st], callback_data: `ad:${st}:${talon}` });
  return { inline_keyboard: [[b('qabul'), b('diag')], [b('tamir'), b('tayyor')], [b('berildi'), { text: "💰 Narxni o'zgartirish", callback_data: `ad:fee:${talon}` }],
    [{ text: '🚫 Mijoz tuzatmoqchi emas', callback_data: `ad:rad:${talon}` }]] };
}
function adminCard(r: any) {
  const days = Math.floor((Date.now() - new Date(r.created_at).getTime()) / 864e5);
  return [
    `№${r.talon} · ${r.device}${r.model ? ' ' + r.model : ''}`,
    `👤 ${r.client_name} · ${r.client_phone}${r.client_phone2 ? ' · ' + r.client_phone2 : ''}`,
    `❗️ ${r.problem}`,
    `Holati: ${ST[r.status] || r.status}${r.refused_at ? ' · 🚫 mijoz tuzatmoqchi emas' : ''}`,
    `💰 Narx: ${Number(r.fee_uzs) ? fmt(r.fee_uzs) + " so'm" : 'yozilmagan'}`,
    `📅 Qabul: ${new Date(r.created_at).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (${days} kun)`,
  ].join('\n');
}
const REP_COLS = 'talon,created_at,client_name,client_phone,client_phone2,device,model,problem,status,fee_uzs,refused_at';
async function adminSearch(db: Db, chat: number, text: string) {
  const d = text.replace(/\D/g, '');
  const found = new Map<number, any>();
  if (d.length <= 7) {
    const { data } = await db.from('repairs').select(REP_COLS).eq('talon', Number(d)).maybeSingle();
    if (data) found.set(data.talon, data);
  }
  if (d.length >= 4) {
    const { data } = await db.from('repairs').select(REP_COLS).or(`client_phone.like.*${d},client_phone2.like.*${d}`)
      .order('talon', { ascending: false }).limit(20);
    for (const r of data || []) found.set(r.talon, r);
  }
  const list = [...found.values()].sort((a, b) => (a.status === 'berildi' ? 1 : 0) - (b.status === 'berildi' ? 1 : 0) || b.talon - a.talon);
  if (!list.length) return tg('sendMessage', { chat_id: chat, text: `"${text}" bo'yicha talon topilmadi.` });
  const shown = list.slice(0, 6);
  if (list.length > shown.length) await tg('sendMessage', { chat_id: chat, text: `${list.length} ta topildi, oxirgi ${shown.length} tasi (topshirilmaganlar oldin):` });
  for (const r of shown) await tg('sendMessage', { chat_id: chat, text: adminCard(r), reply_markup: adminButtons(r.talon, r.status) });
}
const feeOf = (text: string) => {
  const raw = text.replace(/[\s,.']/g, '').toLowerCase();
  if (!/\d/.test(raw)) return NaN;
  const k = /(ming|k)$/.test(raw) ? 1000 : 1;
  return Number(raw.replace(/\D/g, '')) * k;
};

async function settings(db: Db) {
  const { data } = await db.from('settings').select('company,tg').eq('id', 1).single();
  return data || { company: {}, tg: {} };
}

async function talonInfo(db: Db, chat: number, talon: number) {
  const { data: r, error } = await db.rpc('bot_talon', { p_chat: chat, p_talon: talon });
  if (error) throw error;
  if (!r?.found) return { text: `№${talon} talon topilmadi. Raqamni tekshirib qayta yozing.` };
  if (!r.mine) {
    return {
      text: `№${r.talon} · ${r.device}\nHolati: ${ST[r.status] || r.status}\n\nNarxi va batafsil ma'lumot faqat talondagi telefon raqam egasiga ko'rinadi. Raqamingizni ulash uchun /start bosing.`,
    };
  }
  const lines = [`№${r.talon} · ${r.device}${r.model ? ' ' + r.model : ''}`, `Holati: ${ST[r.status] || r.status}`];
  if (Number(r.fee)) lines.push(`Narxi: ${fmt(r.fee)} so'm`);
  if (r.status === 'tayyor') lines.push(r.pickup ? "\nSiz olib ketishingizni aytgansiz — kutib turibmiz 🙂" : "\nQurilmangiz tayyor! Olib ketish vaqtini bildiring:");
  return { text: lines.join('\n'), reply_markup: r.status === 'tayyor' && !r.pickup ? readyButtons(r.talon) : undefined };
}


// ===== Xodimlar rejimi: butun dastur bot ichida (Mini App) + tezkor buyruqlar =====
// Xodim = dasturda Telegram ID'si bog'langan faol xodim (Sozlamalar → Xodimlar) yoki "Botda boshqaruvchilar" ro'yxatidagi ID.
const APP_URL_DEF = 'https://compmiruz-web.github.io/comtech-servis/';
const appUrl = (s: any) => String(s.tg?.appUrl || APP_URL_DEF);
async function staffOf(db: Db, s: any, uid: unknown) {
  if (!uid) return null;
  const { data } = await db.from('profiles').select('id,name,role,active,tg_id').eq('tg_id', Number(uid)).eq('active', true).limit(1);
  if (data?.length) return { ...data[0], owner: data[0].role === 'owner' };
  if (isAdmin(s, uid)) return { id: null, name: 'Rahbar', role: 'owner', owner: true };
  return null;
}
function staffMenu(s: any, w: any) {
  const rows: any[] = [[{ text: '📱 Dasturni ochish', web_app: { url: appUrl(s) } }], [{ text: '📦 Ombor' }, { text: '⛔ Tugaganlar' }], [{ text: '🔧 Talonlar' }]];
  if (w.owner) rows[2].push({ text: '📊 Bugun' });
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}
async function staffHello(db: Db, s: any, chat: number, w: any) {
  // Shu chat uchun pastdagi "Menu" tugmasi dasturni ochadi (mijozlarda o'zgarmaydi)
  await tg('setChatMenuButton', { chat_id: chat, menu_button: { type: 'web_app', text: 'COMPMIR', web_app: { url: appUrl(s) } } }).catch((e) => console.error(e));
  await tg('sendMessage', { chat_id: chat, reply_markup: staffMenu(s, w), text:
    `👋 ${w.name}, xodim rejimi\n\n` +
    `📱 "Dasturni ochish" (yoki pastdagi COMPMIR tugmasi) — butun dastur shu yerda, Telegram ichida ochiladi: sotuv, ombor, kirim, talonlar, rasxod, nasiya, hisobot — hammasi o'z ruxsatlaringiz bilan. Birinchi marta login va parolingiz bilan kirasiz.\n\n` +
    `Tezkor:\n• Tovar nomini yozing (masalan: asus 8gb) yoki shtrix-kodini yuboring — qoldig'i va narxi chiqadi\n• Talon raqami (1250) yoki mijoz telefonining oxirgi 4+ raqami — talon chiqadi, holatini shu yerdan o'zgartirasiz\n• ⛔ Tugaganlar — qoldig'i 0 tovarlar${w.owner ? '\n• 📊 Bugun — kunlik hisobot' : ''}` });
}

// Nom bo'yicha o'xshash qidiruv (dasturdagi kirim tavsiyasi bilan bir xil mantiq)
const CYR: Record<string, string> = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'x','ц':'s','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'i','ь':'','э':'e','ю':'yu','я':'ya','ў':'o','қ':'q','ғ':'g','ҳ':'h'};
const nmNorm = (s: string) => String(s || '').toLowerCase().replace(/[а-яёўқғҳ]/g, (c) => CYR[c] ?? c).replace(/[ʻʼ'`‘’]/g, '')
  .replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim();
const nmTok = (s: string) => nmNorm(s).split(' ').filter(Boolean);
const isNum = (t: string) => /^\d+$/.test(t);
function editDist(a: string, b: string) {
  const m = a.length, n = b.length, d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function tokSim(q: string, t: string) {
  if (q === t) return 1;
  if (isNum(q) || isNum(t)) return isNum(q) && isNum(t) && q.length >= 3 && t.startsWith(q) ? 0.8 : 0;
  if (q.length >= 2 && t.startsWith(q)) return 0.65 + 0.35 * q.length / t.length;
  if (q.length >= 4 && t.includes(q)) return 0.7;
  if (q.length < 3 || t.length < 3) return 0;
  const e = editDist(q, t), L = Math.max(q.length, t.length), lim = L <= 4 ? 1 : L <= 8 ? 2 : 3;
  if (e <= lim) return Math.max(0.5, 1 - e / L);
  if (q.length >= 4 && t.length > q.length && editDist(q, t.slice(0, q.length)) <= 1) return 0.6;
  return 0;
}
const bigr = (s: string) => { const r = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); r.set(k, (r.get(k) || 0) + 1); } return r; };
function dice(a: string, b: string) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const A = bigr(a), B = bigr(b); let x = 0; for (const [k, c] of A) x += Math.min(c, B.get(k) || 0);
  return 2 * x / (a.length - 1 + b.length - 1);
}
function nameSim(q: string, name: string) {
  const Q = nmTok(q), T = nmTok(name); if (!Q.length || !T.length) return 0;
  let w = 0, s = 0, hit = 0;
  for (const qt of Q) {
    const wt = isNum(qt) ? 1.2 : Math.min(qt.length, 6); let best = 0;
    for (const t of T) { const v = tokSim(qt, t); if (v > best) best = v; if (best === 1) break; }
    w += wt; s += wt * best; if (best >= 0.5) hit++;
  }
  let sc = s / w;
  if (Q.length > 1 && hit < 2) sc *= 0.6;
  sc = Math.max(sc, 0.95 * dice(Q.join(''), T.join('')));
  sc -= Math.min(0.08, Math.max(0, T.length - Q.length) * 0.01);
  return Math.max(0, Math.min(1, sc));
}
const PROD_COLS = 'id,name,barcode,line,cond,qty,sell_usd,sell_uzs,last_in,created_at';
const condTxt = (p: any) => p.cond === 'bu' ? '♻ B/U (ishlatilgan)' : '🆕 Yangi';
const LINE_NM: Record<string, string> = { noutbuk: 'Noutbuklar', kompyuter: 'Kompyuter / qismlar', servis: 'Servis' };
const priceOf = (p: any, rate: number) => Number(p.sell_uzs) ? Number(p.sell_uzs) : Math.ceil(Number(p.sell_usd) * rate / 1000) * 1000;
async function rateOf(db: Db) { const { data } = await db.from('settings').select('rate').eq('id', 1).single(); return Number(data?.rate) || 12850; }
async function prodText(db: Db, list: any[], w: any) {
  const rate = await rateOf(db);
  let costs: Record<string, number> = {};
  if (w.owner && list.length) {
    const { data } = await db.from('product_costs').select('product_id,cost_usd').in('product_id', list.map((p) => p.id));
    costs = Object.fromEntries((data || []).map((c: any) => [c.product_id, Number(c.cost_usd)]));
  }
  return list.map((p) => {
    const pr = priceOf(p, rate), c = costs[p.id];
    return [`<b>${escH(p.name)}</b>`, condTxt(p),
      `${p.qty > 0 ? `📦 Omborda: <b>${p.qty}</b> dona` : '⛔ Tugagan (0 dona)'} · ${escH(LINE_NM[p.line] || p.line)}`,
      `💵 Narxi: <b>${fmt(pr)}</b> so'm${Number(p.sell_usd) ? ` ($${Number(p.sell_usd)})` : ''}`,
      ...(w.owner && c != null ? [`🔒 Kelish: $${c} (${fmt(c * rate)} so'm) · foyda ${fmt(pr - c * rate)} so'm`] : []),
      `🏷 ${escH(p.barcode)} · oxirgi kirim ${dmy(tashkentNow(new Date(p.last_in || p.created_at)).day)}`].join('\n');
  }).join('\n\n');
}
async function prodSearch(db: Db, chat: number, text: string, w: any) {
  const d = text.replace(/\s/g, '');
  if (/^\d{8,}$/.test(d) || /^[A-Za-z0-9-]{6,}$/.test(d) && /\d/.test(d) && !/\s/.test(text.trim())) {
    const { data } = await db.from('products').select(PROD_COLS).eq('barcode', d).limit(1);
    if (data?.length) return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: await prodText(db, data, w) });
    if (/^\d+$/.test(d)) return false;
  }
  // "b/u hp", "yangi ssd" — holat bo'yicha filtr
  const wantC = /(^|\s)(b\/?u|бу|ishlatilgan)(\s|$)/i.test(text) ? 'bu' : /(^|\s)(yangi|новый)(\s|$)/i.test(text) ? 'yangi' : '';
  if (wantC) text = text.replace(/(^|\s)(b\/?u|бу|ishlatilgan|yangi|новый)(?=\s|$)/ig, ' ').trim();
  if (nmNorm(text).replace(/ /g, '').length < 2) return tg('sendMessage', { chat_id: chat, text: 'Tovar nomini kamida 2-3 harf bilan yozing.' });
  const all: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from('products').select(PROD_COLS).range(from, from + 999);
    all.push(...(data || [])); if (!data || data.length < 1000) break;
  }
  const low = nmNorm(text);
  const hits = all.filter((p) => !wantC || (p.cond || 'yangi') === wantC).map((p) => ({ p, s: nmNorm(p.name).includes(low) ? 1 : nameSim(text, p.name) })).filter((x) => x.s >= 0.55)
    .sort((a, b) => (b.p.qty > 0 ? 1 : 0) - (a.p.qty > 0 ? 1 : 0) || b.s - a.s).slice(0, 8).map((x) => x.p);
  if (!hits.length) return tg('sendMessage', { chat_id: chat, text: `"${text}" — omborda bunday tovar topilmadi.` });
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🔎 "${escH(text)}" — ${hits.length} ta:\n\n` + await prodText(db, hits, w) });
}
async function soldOut(db: Db, chat: number) {
  const { data, count } = await db.from('products').select('name,line,cond,last_in', { count: 'exact' }).eq('qty', 0).order('last_in', { ascending: false, nullsFirst: false }).limit(40);
  if (!data?.length) return tg('sendMessage', { chat_id: chat, text: "⛔ Tugagan tovar yo'q 👍" });
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `⛔ <b>Tugaganlar</b> (${count} ta${(count || 0) > 40 ? ', oxirgi 40 tasi' : ''}):\n\n` +
    data.map((p: any, i: number) => `${i + 1}. ${p.cond === 'bu' ? '♻ B/U · ' : ''}${escH(p.name)} <i>· ${escH(LINE_NM[p.line] || p.line)}</i>`).join('\n') + '\n\nQayta kirim qilish: 📱 Dasturni ochish → Ombor → Kirim.' });
}
async function openRepairs(db: Db, chat: number) {
  const { data } = await db.from('repairs').select('talon,device,model,client_name,status,created_at').neq('status', 'berildi').order('talon', { ascending: false }).limit(60);
  if (!data?.length) return tg('sendMessage', { chat_id: chat, text: "🔧 Ustaxonada ochiq talon yo'q." });
  const by: Record<string, string[]> = {};
  for (const r of data) (by[r.status] ||= []).push(`№${r.talon} · ${escH(r.device)}${r.model ? ' ' + escH(r.model) : ''} · ${escH(r.client_name)}`);
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🔧 <b>Ustaxona</b> (${data.length} ta ochiq)\n\n` +
    ST_ORDER.filter((k) => by[k]).map((k) => `<b>${ST[k]}</b>\n${by[k].join('\n')}`).join('\n\n') + '\n\nTalon raqamini yozing — holati va narxini shu yerdan o\'zgartirasiz.' });
}
async function todayReport(db: Db, chat: number) {
  const { day } = tashkentNow();
  const { data: j, error } = await db.rpc('day_summary', { p_day: day });
  if (error) throw error;
  const bp = j.by_pay || {};
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: [
    `📊 <b>Bugun, ${dmy(day)}</b> (${tashkentNow().hm} holatiga)`, '',
    `🛒 Sotuv: ${j.sales_count} ta · <b>${fmt(j.revenue)}</b> so'm`,
    ...Object.entries(bp).map(([k, v]) => `   ${PAYS[k] || (k === 'nasiya' ? 'Nasiya' : k)}: ${fmt(v)}`),
    ...(Number(j.returns_count) ? [`↩️ Vazvrat: ${j.returns_count} ta · ${fmt(j.returns)} so'm`] : []),
    `🔧 Ustaxona: ${j.repairs_in} ta qabul, ${j.repairs_done} ta topshirildi · ${fmt(j.repair_income)} so'm`,
    `💸 Rasxod: ${j.exp_count} ta · ${fmt(j.expenses)} so'm`,
    ...(Number(j.credit_in) ? [`🤝 Nasiyadan tushdi: ${fmt(j.credit_in)} so'm`] : []),
    `💰 Kassa: <b>${fmt(j.cash)}</b> so'm`,
    `📈 Sotuv foydasi: <b>${fmt(j.profit)}</b> so'm`,
    ...(Number(j.credit_open) ? [`⏳ Ochiq nasiya: ${fmt(j.credit_open)} so'm${Number(j.credit_overdue_count) ? ` (${j.credit_overdue_count} tasi muddati o'tgan)` : ''}`] : []),
    `💱 Kurs: ${fmt(j.rate)}`].join('\n') });
}

// ===== Kunlik so'rovlar: abed va davomat =====
const whoOf = (f: any) => [f?.first_name, f?.last_name].filter(Boolean).join(' ') || f?.username || 'xodim';
async function abedSet(db: Db, s: any, day: string, msgId: number, n: number, who: string) {
  await db.from('daily_asks').upsert({ day, kind: 'abed', answer: { n }, answered_by: who, answered_at: new Date().toISOString(), next_at: null });
  await tg('editMessageText', { chat_id: s.tg.group, message_id: msgId,
    text: n ? `🍽 Bugun abed: ${n} kishi ✅
(${who}, ${hhmm(new Date().toISOString())})` : `🍽 Bugun abed yo'q ✅
(${who}, ${hhmm(new Date().toISOString())})` }).catch(() => {});
}
async function attRefresh(db: Db, s: any, day: string, kind: string, msgId: number) {
  const workers = await staffList(db);
  const { data: att } = await db.from('attendance').select('*').eq('day', day);
  const { data: r } = await db.from('daily_asks').select('cnt').eq('day', day).eq('kind', kind).maybeSingle();
  const mm = attMsg(kind, workers, att || [], r?.cnt || 1);
  await tg('editMessageText', { chat_id: s.tg.group, message_id: msgId, text: mm.text, reply_markup: mm.reply_markup }).catch(() => {});
  if (!mm.pending) await db.from('daily_asks').upsert({ day, kind, answered_at: new Date().toISOString(), next_at: null });
}
/** "09:10" yoki "9.10" → shu kunning ISO vaqti (Toshkent) */
function hmIso(day: string, t: string) {
  const m = t.match(/(\d{1,2})\s*[:.\s]\s*(\d{2})/) || t.match(/^\s*(\d{1,2})()\s*$/); if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2] || 0); if (h > 23 || mi > 59) return null;
  return new Date(`${day}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00+05:00`).toISOString();
}

/** Davomatni yozish (tugma yoki javob), guruhdagi so'rovni yangilash, shaxsiy Telegramga xabar */
async function attSave(db: Db, s: any, day: string, w: any, what: string, iso: string, who: string, msgId?: number, chatId?: unknown) {
  const { data: old } = await db.from('attendance').select('*').eq('day', day).eq('user_id', w.id).maybeSingle();
  const row: any = { day, user_id: w.id };
  if (what === 'keldi') Object.assign(row, { came_at: iso, came_by: who, off: false });
  if (what === 'ketdi') Object.assign(row, { left_at: iso, left_by: who });
  if (what === 'off') Object.assign(row, { off: true, came_by: who, came_at: null, left_at: null });
  const { error } = await db.from('attendance').upsert(row);
  if (error) throw error;
  const a = { ...(old || {}), ...row };
  // guruhdagi shu xodimning so'rov xabari(lar)ini yakunlash
  const kinds = what === 'ketdi' ? ['ketdi'] : what === 'off' ? ['keldi', 'ketdi'] : ['keldi'];
  for (const k of kinds) {
    const { data: p } = await db.from('daily_asks').select('msg_id').eq('day', day).eq('kind', `p:${k}:${w.id}`).maybeSingle();
    if (p?.msg_id) await tg('editMessageText', { chat_id: s.tg.group, message_id: p.msg_id, text: attDoneText(w, a), parse_mode: 'HTML' }).catch(() => {});
    if (msgId && k === kinds[0] && !(p?.msg_id === msgId && String(chatId ?? s.tg.group) === String(s.tg.group)))
      await tg('editMessageText', { chat_id: chatId ?? s.tg.group, message_id: msgId, text: attDoneText(w, a), parse_mode: 'HTML' }).catch(() => {});
    await db.from('daily_asks').upsert({ day, kind: `p:${k}:${w.id}`, answered_at: new Date().toISOString(), answered_by: who });
  }
  await attDM(db, w, day, a);
  return { msg: what === 'off' ? "Bugun ishda emas ✅" : `${what === 'keldi' ? 'Keldi' : 'Ketdi'}: ${hhmm(iso)} ✅`, a };
}

Deno.serve(async (req) => {
  const db = admin();
  const { data: okSecret } = await db.rpc('secret_ok', { p_name: 'tg_webhook_secret', p_val: req.headers.get('x-telegram-bot-api-secret-token') || '' });
  if (!okSecret) return json({ error: 'forbidden' }, 403);
  const u = await req.json();

  // Reklama qoralamasi: rk:ok|no:<id> — faqat rahbar tasdiqlaydi
  if (u.callback_query && String(u.callback_query.data || '').startsWith('rk:')) {
    const cq = u.callback_query, [, act, idS] = String(cq.data).split(':'), id = Number(idS);
    const ans = (text: string, alert = false) => tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert }).catch(() => {});
    try {
      const s = await settings(db), w = await staffOf(db, s, cq.from?.id);
      const appr = String(s.tg?.adApprover || '');
      if (appr ? String(cq.from?.id) !== appr : !w?.owner) { await ans("Buni faqat rahbar tasdiqlaydi", true); return json({ ok: true }); }
      const { data: d } = await db.from('ad_drafts').select('*, products(id, name, photos, videos)').eq('id', id).maybeSingle();
      if (!d) { await ans('Topilmadi'); return json({ ok: true }); }
      if (d.status !== 'yuborildi') { await ans(d.status === 'tasdiqlandi' ? 'Allaqachon tasdiqlangan ✅' : d.status === 'rad' ? 'Allaqachon rad etilgan' : `Holati: ${d.status}`); return json({ ok: true }); }
      const p: any = Array.isArray(d.products) ? d.products[0] : d.products, who = String(w.name || cq.from?.first_name || cq.from?.id);
      let note = '';
      if (act === 'ok') {
        if (!p) throw new Error('tovar topilmadi');
        if (d.kind === 'video') {
          const vv = [...(Array.isArray(p.videos) ? p.videos : [])].filter((x: string) => x !== d.file_url);
          if (vv.length >= 3) { await ans("Bu tovarda 3 ta video bor. Dasturda bittasini o'chirib, keyin qayta bosing.", true); return json({ ok: true }); }
          vv.push(d.file_url);
          const { error } = await db.from('products').update({ videos: vv }).eq('id', p.id); if (error) throw error;
        } else {
          const ph = [d.file_url, ...(Array.isArray(p.photos) ? p.photos : []).filter((x: string) => x && x !== d.file_url)].slice(0, 10);
          const { error } = await db.from('products').update({ photos: ph, photo: ph[0] }).eq('id', p.id); if (error) throw error;
        }
        note = `✅ Tasdiqlandi (${who}) — dasturga joylandi`;
      } else {
        note = `❌ Rad etildi (${who}) — qayta ishlanadi`;
      }
      await db.from('ad_drafts').update({ status: act === 'ok' ? 'tasdiqlandi' : 'qayta', decided_at: new Date().toISOString(), decided_by: who }).eq('id', id);
      if (act !== 'ok') {
        await tg('sendMessage', { chat_id: cq.message?.chat?.id, reply_to_message_id: cq.message?.message_id,
          text: `✏️ Reklama #${id}: nimani o'zgartirish kerak? Shu xabarga javob qilib yozing (masalan: "rasm kattaroq, narx qizil, ovoz boshqa").\nYozmasangiz ham bo'ladi — baribir qayta tayyorlanadi.`,
          reply_markup: { force_reply: true, input_field_placeholder: "Nimani o'zgartirish kerak?" } }).catch(() => {});
      }
      const base = String(cq.message?.caption || '').split('\n\n✅ Tasdiqlasangiz')[0];
      for (const x of (Array.isArray(d.sent) ? d.sent : [])) {
        await tg('editMessageCaption', { chat_id: x.chat, message_id: x.msg, caption: `${base}\n\n${note}`.slice(0, 1024), reply_markup: { inline_keyboard: [] } }).catch(() => {});
      }
      await ans(act === 'ok' ? 'Dasturga joylandi ✅' : 'Rad etildi');
    } catch (e) {
      console.error('rk', e);
      await ans("Xatolik: " + String((e as Error)?.message || e).slice(0, 150), true);
    }
    return json({ ok: true });
  }

  // Tugma bosildi: "Olib ketaman" / "Qo'ng'iroq qiling"
  // Rahbar rejimi tugmalari: ad:<holat|fee>:<talon>
  if (u.callback_query && String(u.callback_query.data || '').startsWith('ad:')) {
    const cq = u.callback_query, chat = cq.message?.chat?.id, [, act, t] = String(cq.data).split(':'), talon = Number(t);
    try {
      const s = await settings(db);
      if (!isAdmin(s, cq.from?.id) && !(await staffOf(db, s, cq.from?.id))) {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, show_alert: true, text: "Sizda bu amalga ruxsat yo'q" });
        return json({ ok: true });
      }
      const { data: r } = await db.from('repairs').select(REP_COLS).eq('talon', talon).maybeSingle();
      if (!r) {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Talon topilmadi' });
      } else if (act === 'fee') {
        await tg('answerCallbackQuery', { callback_query_id: cq.id });
        await tg('sendMessage', { chat_id: chat, text: `💰 №${talon} yangi narxini yozing (so'm), masalan: 150000`, reply_markup: { force_reply: true, input_field_placeholder: `№${talon} narxi` } });
      } else if (act === 'rad') {
        // Mijoz ta'mirlatmaydi: qurilma qaytariladi ("Tayyor" — olib ketishni kutadi, mijozga "tayyor" xabari ketmaydi)
        const st = r.status === 'berildi' ? 'berildi' : 'tayyor';
        const { error } = await db.from('repairs').update({ status: st, refused_at: new Date().toISOString(), notified_at: new Date().toISOString(), ask_msg_id: null }).eq('talon', talon);
        if (error) throw error;
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `№${talon}: mijoz tuzatmoqchi emas ✅` });
        await tg('editMessageText', { chat_id: chat, message_id: cq.message.message_id, text: adminCard({ ...r, status: st, refused_at: new Date().toISOString() }) + "\n\n🚫 Ta'mirlanmaydi — mijoz olib ketganda \"Topshirilgan\"ni bosing", reply_markup: adminButtons(talon, st) }).catch(() => {});
      } else if (act === 'tayyor' && !Number(r.fee_uzs) && r.status !== 'tayyor') {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Narxini yozing 👇' });
        await tg('sendMessage', { chat_id: chat, text: `💰 №${talon} ta'mir narxini yozing (so'm), masalan: 150000\nBepul bo'lsa 0 yozing. Narx yozilgach "Tayyor" bo'ladi va mijozga xabar ketadi.`, reply_markup: { force_reply: true, input_field_placeholder: `№${talon} narxi` } });
      } else if (ST_ORDER.includes(act)) {
        if (act !== r.status) {
          const { error } = await db.from('repairs').update({ status: act, ask_msg_id: null, ...(act === 'tayyor' ? { notified_at: null } : {}) }).eq('talon', talon);
          if (error) throw error;
        }
        const nr = { ...r, status: act };
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `№${talon}: ${ST[act]} ✅` });
        await tg('editMessageText', { chat_id: chat, message_id: cq.message.message_id, text: adminCard(nr) + (act === 'tayyor' && r.status !== 'tayyor' ? '\n\n📨 Mijozga 5 daqiqa ichida xabar ketadi' : ''), reply_markup: adminButtons(talon, act) }).catch(() => {});
      } else {
        await tg('answerCallbackQuery', { callback_query_id: cq.id });
      }
    } catch (e) {
      console.error(e);
      await tg('answerCallbackQuery', { callback_query_id: cq.id, text: "Xatolik, keyinroq urinib ko'ring" }).catch(() => {});
    }
    return json({ ok: true });
  }

  // Kunlik so'rov tugmalari: ab:<son> (abed), at:<c|o|l>:<xodim id> (keldi / yo'q / ketdi)
  if (u.callback_query && /^(ab|at):/.test(String(u.callback_query.data || ''))) {
    const cq = u.callback_query, chat = cq.message?.chat?.id, parts = String(cq.data).split(':');
    try {
      const s = await settings(db);
      if (String(chat) !== String(s.tg?.group) && !(parts[0] === 'at' && cq.message?.chat?.type === 'private')) { await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Bu tugma faqat ishchi guruhda ishlaydi' }); return json({ ok: true }); }
      const { day } = tashkentNow(), who = whoOf(cq.from);
      if (parts[0] === 'ab') {
        const n = Number(parts[1]);
        await abedSet(db, s, day, cq.message.message_id, n, who);
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: n ? `Abed: ${n} kishi ✅` : "Abed yo'q ✅" });
      } else {
        const [, a, uid] = parts, now = new Date().toISOString();
        const { data: ask } = await db.from('daily_asks').select('kind').eq('day', day).eq('msg_id', cq.message.message_id).maybeSingle();
        if (ask?.kind === 'keldi' || ask?.kind === 'ketdi') {
          // eski umumiy xabar (bitta xabarda hamma)
          const row: any = { day, user_id: uid };
          if (a === 'c') Object.assign(row, { came_at: now, came_by: who, off: false });
          if (a === 'o') Object.assign(row, { off: true, came_by: who });
          if (a === 'l') Object.assign(row, { left_at: now, left_by: who });
          await db.from('attendance').upsert(row);
          await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `${hhmm(now)} ✅` });
          await attRefresh(db, s, day, ask.kind, cq.message.message_id);
        } else {
          const workers = await staffList(db), w = workers.find((x: any) => x.id === uid);
          if (!w) { await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Xodim topilmadi' }); return json({ ok: true }); }
          if (w.tg_id && String(w.tg_id) !== String(cq.from?.id) && !isAdmin(s, cq.from?.id)) {
            await tg('answerCallbackQuery', { callback_query_id: cq.id, show_alert: true, text: `Bu so'rov ${w.name} uchun. O'zingiz uchun /kelish yoki /ketish yozing.` });
            return json({ ok: true });
          }
          if (a === 'tc' || a === 'tl') {
            await tg('answerCallbackQuery', { callback_query_id: cq.id });
            await tg('sendMessage', { chat_id: chat, reply_to_message_id: cq.message.message_id, text: `⏰ ${w.name}, ${a === 'tc' ? 'ishga soat nechida keldingiz' : 'ishdan soat nechida ketyapsiz'}? Shu xabarga javob qilib yozing, masalan: ${a === 'tc' ? '09:15' : '19:10'}`,
              reply_markup: { force_reply: true, selective: true, input_field_placeholder: a === 'tc' ? '09:15' : '19:10' } });
            return json({ ok: true });
          }
          const x = await attSave(db, s, day, w, a === 'c' ? 'keldi' : a === 'l' ? 'ketdi' : 'off', now, who, cq.message.message_id, chat);
          await tg('answerCallbackQuery', { callback_query_id: cq.id, text: x.msg });
        }
      }
    } catch (e) {
      console.error(e);
      await tg('answerCallbackQuery', { callback_query_id: cq.id, text: "Xatolik, keyinroq urinib ko'ring" }).catch(() => {});
    }
    return json({ ok: true });
  }

  // Guruhdagi ustaxona so'rovi tugmalari: dq:<diag|tamir|tayyor|berildi|rad|snooze>:<talon>
  if (u.callback_query && String(u.callback_query.data || '').startsWith('dq:')) {
    const cq = u.callback_query, chat = cq.message?.chat?.id, [, act, t] = String(cq.data).split(':'), talon = Number(t);
    try {
      const s = await settings(db);
      if (String(chat) !== String(s.tg?.group)) {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Bu tugma faqat ishchi guruhda ishlaydi' });
        return json({ ok: true });
      }
      const { data: r } = await db.from('repairs').select('talon,status,fee_uzs,device,model').eq('talon', talon).maybeSingle();
      const who = [cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(' ') || cq.from?.username || 'xodim';
      const now = new Date().toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
      const done = async (line: string) => {
        await tg('editMessageText', { chat_id: chat, message_id: cq.message.message_id, text: `${cq.message.text}\n\n${line}` }).catch(() => {});
      };
      if (!r) {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Talon topilmadi' });
      } else if (!['qabul', 'diag'].includes(r.status)) {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `Holati allaqachon: ${ST[r.status] || r.status}` });
        await done(`ℹ️ Holati dasturda o'zgartirilgan: ${ST[r.status] || r.status}`);
      } else if (act === 'snooze') {
        await db.from('repairs').update({ ask_next_at: new Date(Date.now() + 60 * 60000).toISOString(), ask_count: 0, ask_msg_id: null }).eq('talon', talon);
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: "1 soatdan keyin yana so'rayman" });
        await done(`⏳ ${who} (${now}): 1 soatdan keyin so'raladi`);
      } else if (act === 'rad') {
        // Mijoz ta'mirlatmaydi: qurilma qaytariladi — dasturda "Tayyor" + belgi, mijozga "tayyor" xabari ketmaydi, so'rov to'xtaydi
        await db.from('repairs').update({ status: 'tayyor', refused_at: new Date().toISOString(), notified_at: new Date().toISOString(), ask_msg_id: null }).eq('talon', talon);
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `№${talon}: mijoz tuzatmoqchi emas ✅` });
        await done(`🚫 ${who} (${now}): Mijoz tuzatmoqchi emas — qurilma qaytariladi. Olib ketganda dasturda yoki botda "Topshirildi" bosing`);
      } else if (act === 'berildi') {
        await db.from('repairs').update({ status: 'berildi', ask_msg_id: null }).eq('talon', talon);
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `№${talon}: 📦 Topshirildi ✅` });
        await done(`📦 ${who} (${now}): Mijozga topshirildi${Number(r.fee_uzs) ? ` · ${fmt(r.fee_uzs)} so'm` : ''}`);
      } else if (act === 'tayyor' && !Number(r.fee_uzs)) {
        // Narx yozilmagan: guruhda narxni so'raymiz (shu xabarga javob qilib yoziladi)
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Narxini yozing 👇' });
        await tg('sendMessage', {
          chat_id: chat, reply_to_message_id: cq.message.message_id,
          text: `💰 №${talon} ta'mir narxini yozing (so'm), masalan: 150000\nBepul bo'lsa 0 yozing. Narx yozilgach "Tayyor" bo'ladi va mijozga xabar ketadi.`,
          reply_markup: { force_reply: true, selective: false, input_field_placeholder: `№${talon} narxi, so'm` },
        });
      } else if (['diag', 'tamir', 'tayyor'].includes(act)) {
        await db.from('repairs').update({ status: act, ask_msg_id: null, ...(act === 'tayyor' ? { notified_at: null } : {}) }).eq('talon', talon);
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: `№${talon}: ${ST[act]} ✅` });
        await done(`✅ ${who} (${now}): ${ST[act]}${act === 'tayyor' ? ' — mijozga xabar ketadi' : ''}`);
      } else {
        await tg('answerCallbackQuery', { callback_query_id: cq.id });
      }
    } catch (e) {
      console.error(e);
      await tg('answerCallbackQuery', { callback_query_id: cq.id, text: "Xatolik, keyinroq urinib ko'ring" }).catch(() => {});
    }
    return json({ ok: true });
  }

  if (u.callback_query) {
    const cq = u.callback_query, chat = cq.message?.chat?.id, [kind, t] = String(cq.data || '').split(':');
    try {
      const { data: r, error } = await db.rpc('bot_pickup', { p_chat: chat, p_talon: Number(t), p_kind: kind === 'call' ? 'call' : 'pickup' });
      if (error) throw error;
      const s = await settings(db);
      const phone = s.company?.lines?.servis?.phone || '';
      if (!r?.ok) {
        await tg('answerCallbackQuery', {
          callback_query_id: cq.id, show_alert: true,
          text: r?.why === 'not_ready' ? "Qurilma hali tayyor emas. Tayyor bo'lganda xabar keladi." : "Bu talon sizning raqamingizga tegishli emas.",
        });
      } else {
        await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Qabul qilindi ✅' });
        await tg('editMessageReplyMarkup', { chat_id: chat, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
        await tg('sendMessage', {
          chat_id: chat,
          text: kind === 'call'
            ? `Rahmat! Ustalarimiz tez orada sizga qo'ng'iroq qilishadi.${phone ? `\nO'zingiz ham qo'ng'iroq qilishingiz mumkin: ${phone}` : ''}`
            : `Rahmat, ${r.name}! Kutib qolamiz 🙂 Kelganingizda №${r.talon} talonni ko'rsating.${Number(r.fee) ? `\nTo'lov: ${fmt(r.fee)} so'm` : ''}${phone ? `\nTel: ${phone}` : ''}`,
        });
        if (s.tg?.group) {
          await tg('sendMessage', {
            chat_id: s.tg.group,
            text: kind === 'call'
              ? `📞 №${r.talon} · ${r.name} (${r.phone}) qo'ng'iroq qilishni so'radi\n${r.device}${r.model ? ' ' + r.model : ''}`
              : `🚗 №${r.talon} · ${r.name} (${r.phone}) qurilmasini olib ketishga kelyapti\n${r.device}${r.model ? ' ' + r.model : ''}${Number(r.fee) ? ` · ${fmt(r.fee)} so'm` : ''}`,
          }).catch((e) => console.error(e));
        }
      }
    } catch (e) {
      console.error(e);
      await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Xatolik, keyinroq urinib ko\'ring' }).catch(() => {});
    }
    return json({ ok: true });
  }

  const m = u.message || u.channel_post;
  if (!m) return json({ ok: true });
  const chat = m.chat.id, text: string = (m.text || '').trim();

  try {
    // Xodimmi? (faqat shaxsiy chatda, mijozlarning raqam yuborishi va QR havolasidan tashqari)
    let staff: { s: any; w: any } | null = null;
    if (m.chat.type === 'private' && text && !m.contact && !/^\/start\s+t\d/i.test(text) && !/^(\/holat|📋 Qurilmalarim)/.test(text)) {
      const s0 = await settings(db), w0 = await staffOf(db, s0, m.from?.id);
      if (w0) staff = { s: s0, w: w0 };
    }
    if (text.startsWith('/id')) {
      await tg('sendMessage', { chat_id: chat, text: `Bu chat ID: ${chat}\nUni dasturdagi Sozlamalar → Telegram bo'limiga yozing.` });
    } else if (m.reply_to_message?.from?.is_bot && /Reklama #\d+: nimani o'zgartirish kerak\?/.test(m.reply_to_message.text || '')) {
      // Rad etilgan reklamaga izoh — qayta tayyorlashda hisobga olinadi
      const id = Number(/Reklama #(\d+)/.exec(m.reply_to_message.text)![1]), s = await settings(db), w = await staffOf(db, s, m.from?.id);
      const appr = String(s.tg?.adApprover || '');
      if (appr ? String(m.from?.id) !== appr : !w?.owner) await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: "Buni faqat rahbar yozadi" });
      else {
        const { data: d } = await db.from('ad_drafts').select('feedback').eq('id', id).maybeSingle();
        const fb = [d?.feedback, text].filter(Boolean).join('\n').slice(0, 2000);
        await db.from('ad_drafts').update({ feedback: fb }).eq('id', id);
        await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `✅ Qabul qilindi. Reklama #${id} shu izoh bilan qayta tayyorlanadi va yana tasdiqlashga yuboriladi.` });
      }
    } else if (/^\/(kelish|ketish|davomat)(@\w+)?$/i.test(text)) {
      // Xodim o'zi: /kelish, /ketish (guruhda yoki botda), /davomat — oy jami
      const s = await settings(db), { day } = tashkentNow(), cmd = text.slice(1).split('@')[0].toLowerCase();
      const workers = await staffList(db), w = workers.find((x: any) => String(x.tg_id) === String(m.from?.id));
      if (!w) await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `Telegram ID'ingiz (${m.from?.id}) dasturdagi xodimga bog'lanmagan. Rahbarga ayting.` });
      else if (cmd === 'davomat') {
        const mo = await monthAtt(db, w.id, day), { data: a } = await db.from('attendance').select('*').eq('day', day).eq('user_id', w.id).maybeSingle();
        await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `👤 ${w.name}\nBugun: ${a?.off ? 'ishda emas' : `${a?.came_at ? hhmm(a.came_at) : '—'} – ${a?.left_at ? hhmm(a.left_at) : '…'}`}\n📊 Shu oy: ${mo.days} kun, ${durTxt(mo.min)}${mo.open ? `\n⚠️ ${mo.open} kunda ketish vaqti yozilmagan` : ''}` });
      } else {
        const k = cmd === 'kelish' ? 'keldi' : 'ketdi', { data: a } = await db.from('attendance').select('*').eq('day', day).eq('user_id', w.id).maybeSingle();
        const msg = await tg('sendMessage', { chat_id: chat, ...attPrompt(k, w, a || {}) });
        if (String(chat) === String(s.tg?.group)) {
          const pk = `p:${k}:${w.id}`, { data: old } = await db.from('daily_asks').select('msg_id').eq('day', day).eq('kind', pk).maybeSingle();
          if (old?.msg_id) await tg('deleteMessage', { chat_id: chat, message_id: old.msg_id }).catch(() => {});
          await db.from('daily_asks').upsert({ day, kind: pk, msg_id: msg?.message_id || null, answered_at: null });
        }
      }
    } else if (m.reply_to_message?.from?.is_bot && /(ishga soat nechida keldingiz|ishdan soat nechida ketyapsiz)\?/.test(m.reply_to_message.text || '')) {
      // Shaxsiy so'rovga javob: vaqt (09:15)
      const s = await settings(db), { day } = tashkentNow(), q = m.reply_to_message, who = whoOf(m.from);
      const k = q.text.includes('keldingiz') ? 'keldi' : 'ketdi', iso = hmIso(day, text);
      const workers = await staffList(db), qt = q.text.replace(/^[^\p{L}]+/u, '').toLowerCase();
      const w = workers.find((x: any) => qt.startsWith(String(x.name).toLowerCase())) || workers.find((x: any) => String(x.tg_id) === String(m.from?.id));
      if (!w) { /* noma'lum */ }
      else if (w.tg_id && String(w.tg_id) !== String(m.from?.id) && !isAdmin(s, m.from?.id)) await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `Bu so'rov ${w.name} uchun.` });
      else if (!iso) await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: 'Vaqtni yozing, masalan: 09:15' });
      else {
        const isPrompt = q.text.startsWith('👤');
        const x = await attSave(db, s, day, w, k, iso, who, isPrompt ? q.message_id : undefined, chat);
        if (!isPrompt) await tg('deleteMessage', { chat_id: chat, message_id: q.message_id }).catch(() => {});
        await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `✅ ${w.name}: ${x.msg}` });
      }
    } else if (m.reply_to_message?.from?.is_bot && /^(🍽 Bugun abedga|🕘 Ishga nechida|🕖 Ishdan nechida)/.test(m.reply_to_message.text || '')) {
      // Kunlik so'rovga javob: "5" (abed) yoki "Aziz 09:10" (davomat)
      const s = await settings(db), { day } = tashkentNow(), who = whoOf(m.from), q = m.reply_to_message;
      if (String(chat) === String(s.tg?.group)) {
        if (q.text.startsWith('🍽')) {
          const n = Number((text.match(/\d+/) || [])[0]);
          if (/yo'?q|hech/i.test(text) || n === 0) await abedSet(db, s, day, q.message_id, 0, who);
          else if (n > 0 && n < 100) await abedSet(db, s, day, q.message_id, n, who);
          else await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: 'Sonini yozing, masalan: 5' });
        } else {
          const kind = q.text.startsWith('🕘') ? 'keldi' : 'ketdi', iso = hmIso(day, text);
          const workers = await staffList(db), low = text.toLowerCase();
          const w = workers.find((x: any) => low.includes(String(x.name).toLowerCase().split(' ')[0]));
          if (!w || !iso) await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `Ism va vaqtni yozing, masalan: "${workers[0]?.name || 'Aziz'} 09:10"` });
          else {
            await db.from('attendance').upsert(kind === 'keldi' ? { day, user_id: w.id, came_at: iso, came_by: who, off: false } : { day, user_id: w.id, left_at: iso, left_by: who });
            await attRefresh(db, s, day, kind, q.message_id);
            await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `✅ ${w.name}: ${kind === 'keldi' ? 'keldi' : 'ketdi'} ${hhmm(iso)}` });
          }
        }
      }
    } else if (m.reply_to_message?.from?.is_bot && /№(\d+) (ta'mir|yangi) narxini yozing/.test(m.reply_to_message.text || '')) {
      // Narx javobi: guruhda (Tayyor uchun) yoki rahbar shaxsiy chatda
      const s = await settings(db);
      const okChat = m.chat.type === 'private' ? !!(await staffOf(db, s, m.from?.id)) : String(chat) === String(s.tg?.group);
      if (okChat) {
        const q = m.reply_to_message.text, talon = Number((q.match(/№(\d+)/) || [])[1]), makeReady = q.includes("ta'mir narxini");
        const fee = feeOf(text);
        const { data: r } = await db.from('repairs').select(REP_COLS).eq('talon', talon).maybeSingle();
        const who = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || 'xodim';
        if (!r) {
          await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `№${talon} talon topilmadi.` });
        } else if (!Number.isFinite(fee)) {
          await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: "Narxni raqam bilan yozing, masalan: 150000. So'rov xabariga javob qilib qayta yozing." });
        } else if (makeReady && ['tayyor', 'berildi'].includes(r.status)) {
          await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `№${talon} allaqachon: ${ST[r.status]}` });
        } else {
          const { error } = await db.from('repairs').update({ fee_uzs: fee, ...(makeReady ? { status: 'tayyor', notified_at: null, ask_msg_id: null } : {}) }).eq('talon', talon);
          if (error) throw error;
          const nr = { ...r, fee_uzs: fee, status: makeReady ? 'tayyor' : r.status };
          if (m.chat.type === 'private') {
            await tg('sendMessage', { chat_id: chat, text: adminCard(nr) + (makeReady ? '\n\n📨 Mijozga 5 daqiqa ichida xabar ketadi' : "\n\n✅ Narx saqlandi"), reply_markup: adminButtons(talon, nr.status) });
          } else {
            await tg('sendMessage', { chat_id: chat, reply_to_message_id: m.message_id, text: `✅ №${talon} tayyor · ${fmt(fee)} so'm (${who}). Mijozga 5 daqiqa ichida xabar ketadi.` });
          }
        }
      }
    } else if (m.chat.type !== 'private') {
      // guruhlarda boshqa buyruqlarga javob bermaymiz
    } else if (staff) {
      // ===== Xodim (yoki rahbar) shaxsiy chatda =====
      const { s, w } = staff, d = text.replace(/\D/g, '');
      if (/^\/(start|admin|menu|help)(@\w+)?$/i.test(text)) await staffHello(db, s, chat, w);
      else if (/^\/(dastur|app)(@\w+)?$/i.test(text) || text === '📱 Dasturni ochish')
        await tg('sendMessage', { chat_id: chat, text: '📱 COMPMIR dasturi:', reply_markup: { inline_keyboard: [[{ text: '📱 Dasturni ochish', web_app: { url: appUrl(s) } }]] } });
      else if (text === '📦 Ombor' || /^\/ombor/i.test(text))
        await tg('sendMessage', { chat_id: chat, text: "📦 Tovar nomini yozing (masalan: asus vivobook, ssd 512, 8gb) yoki shtrix-kodini yuboring — qoldig'i va narxi chiqadi.\n\nKirim, sotuv va tahrirlash: 📱 Dasturni ochish → Ombor." });
      else if (text === '⛔ Tugaganlar' || /^\/tugagan/i.test(text)) await soldOut(db, chat);
      else if (text === '🔧 Talonlar' || /^\/talon(lar)?$/i.test(text)) await openRepairs(db, chat);
      else if (text === '📊 Bugun' || /^\/(bugun|hisobot)/i.test(text)) {
        if (w.owner) await todayReport(db, chat); else await tg('sendMessage', { chat_id: chat, text: "Kunlik hisobot faqat rahbarga ko'rinadi." });
      } else if (/^[\d\s+()№#-]{1,20}$/.test(text) && d.length) {
        // raqam: 7 tagacha — talon yoki telefon oxiri; uzunroq — avval shtrix-kod, topilmasa telefon
        if (d.length <= 7 || await prodSearch(db, chat, d, w) === false) await adminSearch(db, chat, text);
      } else await prodSearch(db, chat, text, w);
    } else if (m.chat.type === 'private' && /^\/start\s+t\d{1,7}$/i.test(text)) {
      // Talondagi QR koddan kelgan mijoz: holatini ko'rsatamiz, raqam ulanmagan bo'lsa ulashni taklif qilamiz
      const talon = Number(text.replace(/\D/g, ''));
      const r = await talonInfo(db, chat, talon);
      const { data: cl } = await db.from('clients').select('phone').eq('tg_chat_id', chat).limit(1);
      await tg('sendMessage', { chat_id: chat, text: r.text, ...(r.reply_markup ? { reply_markup: r.reply_markup } : {}) });
      if (!cl?.length) {
        await tg('sendMessage', { chat_id: chat, reply_markup: ASK_PHONE, text: "Qurilmangiz tayyor bo'lganda shu yerga xabar kelishi va narxini ko'rish uchun telefon raqamingizni yuboring 👇 (talondagi raqam bilan bir xil bo'lsin)" });
      } else {
        await tg('sendMessage', { chat_id: chat, reply_markup: MENU, text: "Qurilmangiz tayyor bo'lganda shu yerga xabar keladi ✅" });
      }
    } else if (m.contact) {
      if (m.contact.user_id && m.contact.user_id !== m.from?.id) {
        await tg('sendMessage', { chat_id: chat, text: "Iltimos, o'zingizning raqamingizni tugma orqali yuboring." });
      } else {
        const nm = [m.contact.first_name, m.contact.last_name].filter(Boolean).join(' ');
        const { data: r, error } = await db.rpc('tg_link', { p_phone: m.contact.phone_number, p_chat: chat, p_name: nm });
        if (error) throw error;
        await tg('sendMessage', {
          chat_id: chat, reply_markup: MENU,
          text: r?.found
            ? `Rahmat, ${r.name}! Raqamingiz ulandi ✅ Qurilmangiz tayyor bo'lganda shu yerga xabar keladi.\n\nHolatni ko'rish: "📋 Qurilmalarim" tugmasi yoki talon raqamini yozing (masalan: 1250).`
            : `Rahmat${nm ? ', ' + nm : ''}! Raqamingiz ro'yxatga olindi ✅ Servisga qurilma topshirganingizda holati shu yerga keladi.\n\nTalon raqamini yozsangiz, holatini ko'rsataman.`,
        });
      }
    } else if (/^\/?(talon\s*)?№?\s*\d{1,7}$/i.test(text)) {
      const talon = Number(text.replace(/\D/g, ''));
      const r = await talonInfo(db, chat, talon);
      await tg('sendMessage', { chat_id: chat, text: r.text, ...(r.reply_markup ? { reply_markup: r.reply_markup } : {}) });
    } else if (text.startsWith('/holat') || text === '📋 Qurilmalarim') {
      const { data: cl } = await db.from('clients').select('phone').eq('tg_chat_id', chat);
      const phones = (cl || []).map((c) => c.phone);
      if (!phones.length) {
        await tg('sendMessage', { chat_id: chat, text: 'Avval telefon raqamingizni ulang 👇', reply_markup: ASK_PHONE });
      } else {
        const { data: rs } = await db.from('repairs').select('talon,device,model,status,fee_uzs,pickup_at')
          .or(`client_phone.in.(${phones.map((p) => `"${p}"`).join(',')}),client_phone2.in.(${phones.map((p) => `"${p}"`).join(',')})`)
          .neq('status', 'berildi').order('talon');
        if (!rs?.length) {
          await tg('sendMessage', { chat_id: chat, text: "Hozir servisda qurilmangiz yo'q.", reply_markup: MENU });
        } else {
          for (const r of rs.slice(0, 10)) {
            const ready = r.status === 'tayyor' && !r.pickup_at;
            await tg('sendMessage', {
              chat_id: chat,
              text: `№${r.talon} · ${r.device}${r.model ? ' ' + r.model : ''}\n${ST[r.status] || r.status}${Number(r.fee_uzs) ? ` · ${fmt(r.fee_uzs)} so'm` : ''}`,
              ...(ready ? { reply_markup: readyButtons(r.talon) } : {}),
            });
          }
        }
      }
    } else {
      const { data: cl } = await db.from('clients').select('phone').eq('tg_chat_id', chat).limit(1);
      await tg('sendMessage', cl?.length
        ? { chat_id: chat, reply_markup: MENU, text: 'Talon raqamini yozing (masalan: 1250) yoki "📋 Qurilmalarim" tugmasini bosing.' }
        : {
          chat_id: chat, reply_markup: ASK_PHONE,
          text: "Assalomu alaykum! Qurilmangiz tayyor bo'lganda xabar olish va holatini ko'rish uchun telefon raqamingizni yuboring.\n\nTalon raqamini yozsangiz ham holatini ko'rsataman.",
        });
    }
  } catch (e) {
    console.error(e);
  }
  return json({ ok: true });
});
