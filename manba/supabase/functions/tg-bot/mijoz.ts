// "👥 Mijozlar" bo'limi (faqat rahbar): mijozlarning Telegram profillari ro'yxati (tg_contacts).
// Qo'shish: "➕ Mijoz qo'shish" (Telegram ro'yxatidan tanlash), mijoz xabarini botga uzatish, kontakt yoki @username yuborish.
import { phoneKey, tg } from '../_shared/common.ts';

export const MJ_LIST = '👥 Mijozlar', MJ_ADD = "➕ Mijoz qo'shish";
/** Telegramning o'z tanlash oynasini ochadigan tugma (bir martada 10 tagacha) */
export const mjAddButton = { text: MJ_ADD, request_users: { request_id: 1, user_is_bot: false, max_quantity: 10, request_name: true, request_username: true } };
const MJ_PAGE = 10;
const MJ_FIND = '🔎 Mijoz ismi, @username yoki telefonini yozing';

export type Contact = { id: number; tg_id: number | null; username: string | null; name: string; phone: string | null; note: string | null };
type NewContact = { tg_id?: number | null; username?: string | null; name?: string; phone?: string | null };
const mjMust = ({ data, error }: any) => { if (error) throw error; return data; };
export const fullPhone = (p: unknown) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length === 9 ? `+998${d}` : d.length >= 10 && d.length <= 15 ? `+${d}` : null;
};
/** Chatni ochadigan havola: username ishonchliroq, bo'lmasa telefon */
export const chatUrl = (c: { username?: string | null; phone?: string | null }, q = '') =>
  c.username ? `https://t.me/${c.username}${q}` : c.phone ? `https://t.me/${c.phone}${q}` : null;

/** Bor bo'lsa yetishmagan maydonlarini to'ldiradi, bo'lmasa qo'shadi */
export async function saveContact(db: any, n: NewContact, by: string | null, retry = true): Promise<{ c: Contact; isNew: boolean }> {
  const username = n.username?.replace(/^@/, '') || null, phone = fullPhone(n.phone), T = () => db.from('tg_contacts');
  const byId = n.tg_id ? mjMust(await T().select('*').eq('tg_id', n.tg_id).maybeSingle()) : null;
  // username egasi o'zgargan bo'lishi mumkin: ID boshqa bo'lsa, bu boshqa odam
  const byName = username ? mjMust(await T().select('*').ilike('username', username.replace(/_/g, '\\_')).maybeSingle()) : null;
  if (byName && n.tg_id && byName.tg_id && Number(byName.tg_id) !== Number(n.tg_id)) mjMust(await T().update({ username: null }).eq('id', byName.id));
  const sameName = byName && (!n.tg_id || !byName.tg_id || Number(byName.tg_id) === Number(n.tg_id)) ? byName : null;
  const byPhone = phone && !byId && !sameName ? (mjMust(await T().select('*').eq('phone', phone).limit(5)) as Contact[]).find((x) => !x.tg_id || !n.tg_id) : null;
  const old = byId || sameName || byPhone;
  if (old) {
    const up: Record<string, unknown> = {};
    if (n.tg_id && !old.tg_id) up.tg_id = n.tg_id;
    if (username && username !== old.username && (!sameName || sameName.id === old.id)) up.username = username;
    if (phone && !old.phone) up.phone = phone;
    if (n.name && old.name.startsWith('@')) up.name = n.name;
    return { c: Object.keys(up).length ? mjMust(await T().update(up).eq('id', old.id).select().single()) : old, isNew: false };
  }
  const ins = await T().insert({ tg_id: n.tg_id || null, username, phone, name: n.name || (username ? `@${username}` : phone || 'Mijoz'), added_by: by }).select().single();
  if (ins.error?.code === '23505' && retry) return saveContact(db, n, by, false);   // bir vaqtda kelgan ikki xabar (masalan, uzatilgan albom)
  return { c: mjMust(ins), isNew: true };
}
const tgName = (u: any) => [u?.first_name, u?.last_name].filter(Boolean).join(' ').trim();
const mjLabel = (c: Contact) => [c.name, c.username && c.name !== `@${c.username}` ? `@${c.username}` : '', c.phone && c.name !== c.phone ? c.phone : ''].filter(Boolean).join(' · ');

async function mjList(db: any, page: number) {
  const { data, count, error } = await db.from('tg_contacts').select('*', { count: 'exact' }).order('id', { ascending: false }).range(page * MJ_PAGE, page * MJ_PAGE + MJ_PAGE - 1);
  if (error) throw error;
  const pages = Math.max(1, Math.ceil((count || 0) / MJ_PAGE));
  const nav = [...(page > 0 ? [{ text: '⬅️', callback_data: `mj:p:${page - 1}` }] : []), { text: '🔎 Qidirish', callback_data: 'mj:s:0' }, ...(page + 1 < pages ? [{ text: '➡️', callback_data: `mj:p:${page + 1}` }] : [])];
  return {
    text: `👥 Mijozlar: ${count || 0} ta${pages > 1 ? ` · ${page + 1}/${pages}-bet` : ''}\n\nQo'shish: pastdagi "${MJ_ADD}" tugmasi bilan Telegram ro'yxatingizdan tanlang (10 tagacha), yoki mijoz xabarini, kontaktini yoxud @username'ini shu yerga yuboring.`,
    reply_markup: { inline_keyboard: [...((data || []) as Contact[]).map((c) => [{ text: mjLabel(c).slice(0, 60), callback_data: `mj:c:${c.id}` }]), ...(count ? [nav] : [])] },
  };
}

async function mjCard(db: any, c: Contact) {
  const lines = [`👤 ${c.name}`];
  if (c.username) lines.push(`@${c.username}`);
  lines.push(`📞 ${c.phone || 'telefoni yozilmagan'}`);
  if (c.phone?.startsWith('+998')) {
    const k = phoneKey(c.phone);
    const rs = mjMust(await db.from('repairs').select('talon,device,model,status').or(`client_phone.like.*${k},client_phone2.like.*${k}`).order('talon', { ascending: false }).limit(3));
    for (const r of rs) lines.push(`🔧 №${r.talon} · ${[r.device, r.model].filter(Boolean).join(' ')}${r.status === 'berildi' ? ' · topshirilgan' : ''}`);
  }
  if (c.note) lines.push(`📝 ${c.note}`);
  const url = chatUrl(c);
  const open = [...(url ? [{ text: '✉️ Chatni ochish', url }] : []), ...(c.tg_id && !c.username ? [{ text: '👤 Profil', url: `tg://user?id=${c.tg_id}` }] : [])];
  return { text: lines.join('\n'), open, rest: [[{ text: '📝 Telefon yoki izoh', callback_data: `mj:e:${c.id}` }], [{ text: "🗑 O'chirish", callback_data: `mj:d:${c.id}` }, { text: "👥 Ro'yxat", callback_data: 'mj:p:0' }]] };
}
async function mjSendCard(db: any, chat: number, c: Contact, head = '') {
  const k = await mjCard(db, c), text = head + k.text;
  try { await tg('sendMessage', { chat_id: chat, text, reply_markup: { inline_keyboard: [...(k.open.length ? [k.open] : []), ...k.rest] } }); }
  catch (e) {   // mijoz profilini havola qilishni taqiqlagan bo'lsa, Telegram "Profil" tugmasini rad etadi
    console.error('mijoz card', e);
    const open = k.open.filter((b) => !b.url.startsWith('tg://'));
    await tg('sendMessage', { chat_id: chat, text: text + (open.length ? '' : "\n\nBu mijoz profilini yashirgan. Chat ochilishi uchun telefonini yoki @username'ini qo'shing."), reply_markup: { inline_keyboard: [...(open.length ? [open] : []), ...k.rest] } });
  }
}

export async function mjSearch(db: any, chat: number, q: string, norm: (s: string) => string) {
  const all: Contact[] = [];
  for (let i = 0; ; i += 1000) { const p = mjMust(await db.from('tg_contacts').select('*').order('id', { ascending: false }).range(i, i + 999)); all.push(...p); if (p.length < 1000) break; }
  const d = q.replace(/\D/g, ''), want = norm(q).split(' ').filter(Boolean);
  const hit = all.filter((c) => d.length >= 4 && (c.phone || '').includes(d) || want.length > 0 && want.every((w) => norm(`${c.name} ${c.username || ''} ${c.note || ''}`).includes(w)));
  if (!hit.length) return tg('sendMessage', { chat_id: chat, text: `"${q}" — Mijozlar ro'yxatida topilmadi.` });
  if (hit.length === 1) return mjSendCard(db, chat, hit[0]);
  return tg('sendMessage', { chat_id: chat, text: `🔎 "${q}" — ${hit.length} ta topildi${hit.length > 20 ? ', oxirgi 20 tasi' : ''}:`, reply_markup: { inline_keyboard: hit.slice(0, 20).map((c) => [{ text: mjLabel(c).slice(0, 60), callback_data: `mj:c:${c.id}` }]) } });
}

/** Shu xabar "Mijozlar" bo'limiga tegishlimi? (rahbarligini chaqiruvchi tekshiradi) */
export const mjWants = (m: any) => m.chat?.type === 'private' && (!!m.users_shared || !!m.contact && m.contact.user_id !== m.from?.id || ['user', 'hidden_user'].includes(m.forward_origin?.type)
  || /^(👥 Mijozlar$|\/mijoz)/i.test(m.text || '') || /^@[a-z]\w{3,31}$|^(https?:\/\/)?t\.me\/[a-z]\w{3,31}$/i.test((m.text || '').trim())
  || !!m.reply_to_message?.from?.is_bot && (/^📝 Mijoz #\d+/.test(m.reply_to_message.text || '') || (m.reply_to_message.text || '') === MJ_FIND));

export async function mjMessage(db: any, m: any, by: string | null, norm: (s: string) => string) {
  const chat = m.chat.id, text = (m.text || '').trim(), say = (t: string) => tg('sendMessage', { chat_id: chat, text: t });
  if (m.users_shared) {
    const res: { c: Contact; isNew: boolean }[] = [];
    for (const u of m.users_shared.users || []) res.push(await saveContact(db, { tg_id: u.user_id, username: u.username, name: tgName(u) }, by));
    if (res.length === 1) return mjSendCard(db, chat, res[0].c, res[0].isNew ? "✅ Qo'shildi\n\n" : "ℹ️ Ro'yxatda bor\n\n");
    const n = res.filter((r) => r.isNew).length;
    return tg('sendMessage', { chat_id: chat, text: `✅ ${n} ta mijoz qo'shildi${n < res.length ? `, ${res.length - n} tasi oldin bor edi` : ''}`, reply_markup: { inline_keyboard: res.map(({ c }) => [{ text: mjLabel(c).slice(0, 60), callback_data: `mj:c:${c.id}` }]) } });
  }
  const one = async (n: NewContact) => { const r = await saveContact(db, n, by); return mjSendCard(db, chat, r.c, r.isNew ? "✅ Qo'shildi\n\n" : "ℹ️ Ro'yxatda bor\n\n"); };
  if (m.contact) return one({ tg_id: m.contact.user_id, name: tgName(m.contact), phone: m.contact.phone_number });
  if (m.forward_origin?.type === 'hidden_user') return say(`${m.forward_origin.sender_user_name || 'Bu odam'} uzatilgan xabarda profilini yashirgan. Uni "${MJ_ADD}" tugmasi bilan tanlang.`);
  if (m.forward_origin?.type === 'user') {
    const u = m.forward_origin.sender_user;
    return u.is_bot ? say('Bu bot xabari, mijoz emas.') : one({ tg_id: u.id, username: u.username, name: tgName(u) });
  }
  const ask = m.reply_to_message?.text || '', id = Number((ask.match(/^📝 Mijoz #(\d+)/) || [])[1]);
  if (id) {
    const phone = /^[+\d\s()-]+$/.test(text) ? fullPhone(text) : null, user = /^@[a-z]\w{3,31}$/i.test(text) ? text.slice(1) : null;
    if (!text || /^[+\d\s()-]+$/.test(text) && !phone && text !== '-') return say("Telefonni to'liq yozing, masalan: 90 123 45 67");
    const { data: c, error } = await db.from('tg_contacts').update(phone ? { phone } : user ? { username: user } : { note: text === '-' ? null : text.slice(0, 500) }).eq('id', id).select().maybeSingle();
    if (error?.code === '23505') return say(`@${user} boshqa mijozga yozilgan.`);
    if (error) throw error;
    return c ? mjSendCard(db, chat, c, '✅ Saqlandi\n\n') : say("Bu mijoz ro'yxatdan o'chirilgan.");
  }
  if (ask === MJ_FIND) return text ? mjSearch(db, chat, text, norm) : say('Ism yoki telefon yozing.');
  const find = text.match(/^\/mijoz(?:lar)?(?:@\w+)?\s+(.+)$/is);
  if (find) return mjSearch(db, chat, find[1], norm);
  const user = text.match(/^(?:@|(?:https?:\/\/)?t\.me\/)([a-z]\w{3,31})$/i);
  if (user) return one({ username: user[1] });
  return tg('sendMessage', { chat_id: chat, ...await mjList(db, 0) });
}

/** Tugmalar: mj:p:<bet> mj:c:<id> mj:e:<id> mj:d:<id> mj:dd:<id> mj:s:0 */
export async function mjButton(db: any, cq: any, owner: boolean) {
  const [, act, idS] = String(cq.data).split(':'), id = Number(idS), chat = cq.message?.chat?.id, message_id = cq.message?.message_id;
  const ans = (text = '') => tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: !!text }).catch(() => {});
  if (!owner) return ans("Mijozlar bo'limi faqat rahbar uchun");
  if (act === 'p') { await ans(); return tg('editMessageText', { chat_id: chat, message_id, ...await mjList(db, id) }).catch(async () => tg('sendMessage', { chat_id: chat, ...await mjList(db, id) })); }
  if (act === 's') { await ans(); return tg('sendMessage', { chat_id: chat, text: MJ_FIND, reply_markup: { force_reply: true, input_field_placeholder: 'Ism yoki telefon' } }); }
  const c = mjMust(await db.from('tg_contacts').select('*').eq('id', id).maybeSingle()) as Contact | null;
  if (!c) return ans("Bu mijoz ro'yxatdan o'chirilgan");
  await ans();
  if (act === 'c') return mjSendCard(db, chat, c);
  if (act === 'e') return tg('sendMessage', { chat_id: chat, text: `📝 Mijoz #${c.id} (${c.name}): telefonini, @username'ini yoki izoh yozing. Izohni o'chirish uchun "-" yozing.`, reply_markup: { force_reply: true, input_field_placeholder: 'Telefon yoki izoh' } });
  if (act === 'd') return tg('sendMessage', { chat_id: chat, text: `🗑 ${c.name} ro'yxatdan o'chirilsinmi?`, reply_markup: { inline_keyboard: [[{ text: "Ha, o'chirish", callback_data: `mj:dd:${c.id}` }, { text: "Yo'q", callback_data: `mj:c:${c.id}` }]] } });
  if (act === 'dd') { mjMust(await db.from('tg_contacts').delete().eq('id', c.id)); return tg('editMessageText', { chat_id: chat, message_id, text: `🗑 ${c.name} ro'yxatdan o'chirildi.` }); }
}
