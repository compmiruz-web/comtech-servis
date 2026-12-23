/* Reklama rasm/videolaridagi narx: fayl ichidagi narx tugmasi (moviy-binafsha) tovarning hozirgi narxiga almashtiriladi.
   Fayl nomi: <tovar id>/reklama-<n>.<mp4|png> — asl nusxa (o'chirilmaydi), reklama-<n>-n250000s-<vaqt>.<ext> — narxi yangilangani
   (s — so'm, u — dollar). Narx belgisi ombordagi asosiy narx: so'mda qo'yilgan bo'lsa so'm, aks holda dollar. */

// 2026-12-12 da tayyorlangan reklamalar (ad_drafts id <= 236) ichida yozilgan narxlar: tovar id boshi -> narx
const BASE = Object.fromEntries("0974d1b2:12u 0b8e2f50:15u 142f2b79:100000s 1441049c:15u 16c312b5:100000s 1c4f8911:8u 1dbdd2e6:10u 24aecffa:350000s 2538481b:1u 28eb7338:2u 2c585048:6u 3d9299c4:15u 3f3ec48a:20000s 459efb91:1.2u 4f242898:2u 512b5367:6u 51f1086b:10u 54cba923:8u 57bc51b8:10u 5de81ee4:100000s 69495d1b:7u 6d2abeeb:20u 7284d14d:10u 729643dc:12u 7409011f:12u 7923f1d5:2u 7bde3eb5:6u 7dbc0f35:20u 80830be4:100000s 80a83ce2:5u 83a5945b:100000s 8b29cd9b:350000s 8c06b01d:8u 8cea01fd:100000s 92c14b73:8u 97b21bb9:100000s 9cdd1006:55u a6456c17:14u a858119b:0.8u a86fce01:15u a9671614:10u adbcdfee:100000s bebeee87:15u bed0cf0c:7u bfe6fb3f:1.2u c203a653:100000s c4f178b5:2u c627f705:100000s ca5a0daa:12u d0095fde:10u d0ddfc61:18u dc363a9f:1u dc7c7102:300000s dcc7b442:3u de21c666:8u de865f00:7u dfe7257f:9u e27e63b8:45u e2a639f1:100000s e6332117:300000s e8411950:2.5u ed9b89b2:100000s efc65c7c:1.5u f04b117a:15u f2c35a99:100000s f4094992:13u f517f197:4u f5fa580c:25u f81b768f:15u feea1dac:3u fefb2967:25u".split(' ').map((x) => x.split(':')));
const RE = /\/([0-9a-f]{8})[0-9a-f-]{28}\/reklama-(\d+)(?:-n([\d.]+[su])-\w+)?\.(mp4|png)$/;
const NO_PILL = ['1', '2'];   // eski (oq) uslub: narx tugmasi boshqacha, o'zgartirib bo'lmaydi

export const priceKey = (p) => p.sellUzs ? Math.round(p.sellUzs) + 's' : +(+p.sellUsd || 0).toFixed(2) + 'u';
const keyText = (k) => { const n = k.slice(0, -1); return k.endsWith('s') ? [n.replace(/\B(?=(\d{3})+$)/g, ' '), "so'm"] : [n + '$', '']; };
// null — bu reklama fayli emas; stale — ichidagi narx eskirgan; fix — tuzatsa bo'ladi
export function adInfo(url, p) {
  const m = RE.exec(String(url || '')); if (!m) return null;
  const has = m[3] || (+m[2] <= 236 ? BASE[m[1]] : null);
  return { n: m[2], ext: m[4], stale: has !== priceKey(p), fix: !NO_PILL.includes(m[2]), derived: !!m[3], src: String(url).replace(/-n[\d.]+[su]-\w+(\.\w+)$/, '$1') };
}

let fonts = null;
export const loadFonts = () => fonts ||= Promise.all([['900', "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"], ['700', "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"]].map(async ([weight, d]) => {
  const f = new FontFace('ReklamaNarx', `url(data:font/woff2;base64,${d})`, { weight }); await f.load(); document.fonts.add(f);
}));

// Shablon o'lchamlari (eni 1080): tugma o'ng cheti 1010, video 1590–1720, rasm 1120–1235
const T = { v: { y: 1590, h: 130, f: 78, s: 36, base: 95, r: 34, pad: 42 }, p: { y: 1120, h: 115, f: 69, s: 31, base: 83, r: 30, pad: 41 } };
const PX = 380, PW = 690;
let probe = null;
// Kadrda narx tugmasi bo'lsa, ustiga yangi narxni chizadi (tugmaning "sakrab chiqish" harakatini ham takrorlaydi)
export function paintPrice(ctx, W, H, key) {
  const k = W / 1080, t = Math.abs(H / W - 1920 / 1080) < 0.02 ? T.v : Math.abs(H / W - 1350 / 1080) < 0.02 ? T.p : null; if (!t) return false;
  const PY = t.y - 10, PH = t.h + 20;
  if (!probe) { const c = document.createElement('canvas'); c.width = PW; c.height = 150; probe = c.getContext('2d', { willReadFrequently: true }); }
  probe.clearRect(0, 0, PW, 150); probe.drawImage(ctx.canvas, PX * k, PY * k, PW * k, PH * k, 0, 0, PW, PH);
  const d = probe.getImageData(0, 0, PW, PH).data, rows = new Uint16Array(PH), cols = new Uint16Array(PW);
  for (let y = 0, i = 0; y < PH; y++) for (let x = 0; x < PW; x++, i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (b > 200 && r + g > 150 && b - r > 20 && r < 140) { rows[y]++; cols[x]++; } }
  const x0 = cols.findIndex((c) => c > 25), x1 = cols.findLastIndex((c) => c > 25), y0 = rows.findIndex((c) => c > 25), y1 = rows.findLastIndex((c) => c > 25);
  if (x0 < 0 || y0 < 0 || y1 - y0 < 20) return false;
  const s = (y1 - y0 + 1) / t.h, oldW = (x1 - x0 + 1) / s, [big, small] = keyText(key);
  ctx.save(); ctx.scale(k, k);
  const fb = `900 ${t.f}px ReklamaNarx`, fs = `700 ${t.s}px ReklamaNarx`, gap = small ? t.s * 0.36 : 0;
  ctx.font = fb; const wb = ctx.measureText(big).width; ctx.font = fs; const ws = small ? ctx.measureText(small).width : 0;
  const w = Math.max(oldW, wb + gap + ws + t.pad * 2), h = t.h, right = PX + x1 + 1, top = PY + y0;
  ctx.translate(right - w * s, top); ctx.scale(s, s);
  // CSS linear-gradient(135deg) bilan bir xil
  const L = (w + h) / 4, g = ctx.createLinearGradient(w / 2 - L, h / 2 - L, w / 2 + L, h / 2 + L); g.addColorStop(0, '#2be3ff'); g.addColorStop(1, '#7c4dff');
  ctx.fillStyle = g; if (w > oldW + 2) { ctx.shadowColor = 'rgba(43,227,255,.45)'; ctx.shadowBlur = 44 * k * s; }
  ctx.beginPath(); ctx.roundRect(-1, -1, w + 2, h + 2, t.r); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#04101c'; ctx.textBaseline = 'alphabetic'; const x = (w - wb - gap - ws) / 2;
  ctx.font = fb; ctx.fillText(big, x, t.base); if (small) { ctx.font = fs; ctx.fillText(small, x + wb + gap, t.base); }
  ctx.restore(); return true;
}

export async function fixImage(blob, key) {
  await loadFonts();
  const im = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0); im.close();
  if (!paintPrice(x, c.width, c.height, key)) throw new Error('narx tugmasi topilmadi');
  return new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('png')), 'image/png'));
}
export async function canFixVideo() {
  try { return !!(self.VideoDecoder && self.VideoEncoder && (await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 3e6, framerate: 25 })).supported); } catch { return false; }
}
// Video to'liq qayta yig'iladi: kadrlar H.264, ovoz o'zgarishsiz ko'chiriladi
export async function fixVideo(blob, key) {
  await loadFonts();
  const M = await import('mediabunny');
  const input = new M.Input({ source: new M.BlobSource(blob), formats: [M.MP4] });
  const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
  let c = null, x = null, hit = 0;
  const conv = await M.Conversion.init({ input, output, video: { codec: 'avc', bitrate: 3e6, forceTranscode: true, process: (f) => {
    if (!c) { c = document.createElement('canvas'); c.width = f.displayWidth; c.height = f.displayHeight; x = c.getContext('2d'); }
    f.draw(x, 0, 0, c.width, c.height); if (paintPrice(x, c.width, c.height, key)) hit++; return c;
  } } });
  if (!conv.isValid || conv.discardedTracks.length) throw new Error('video formati mos emas');
  await conv.execute();
  if (!hit) throw new Error('narx tugmasi topilmadi');
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
