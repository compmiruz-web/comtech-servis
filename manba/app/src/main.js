import { createClient } from '@supabase/supabase-js';
import qrcode from 'qrcode-generator';
import { adInfo, priceKey, loadFonts, paintPrice, fixImage, fixVideo, canFixVideo } from './reklama.js';


// Barcha sanalar O'zbekiston (Toshkent) vaqti bo'yicha — qurilma soati/mintaqasi qanday bo'lishidan qat'i nazar
const _ymdF=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit'});
const ymdUz=ts=>_ymdF.format(new Date(ts));
const today=()=>ymdUz(Date.now());
const dayOf=ts=>ymdUz(ts);
// Toshkent vaqtidagi sana+vaqt (YYYY-MM-DD, HH:MM[:SS]) -> haqiqiy vaqt (Toshkent doim UTC+5, yozgi vaqt yo'q)
const uzToDate=(d,t)=>new Date(`${d}T${(t||'12:00').length===5?(t||'12:00')+':00':t}+05:00`);
// Vaqt: Toshkent vaqti bo'yicha soat:minut:soniya
const CLK={tz:'Asia/Tashkent',adj:0,sync:true,skew:0};
const nowFix=()=>Date.now()+(CLK.sync?CLK.skew:0)+(+CLK.adj||0)*60000;
const TZS=[['Asia/Tashkent','Toshkent (UTC+5)'],['Asia/Samarkand','Samarqand (UTC+5)'],['Europe/Moscow','Moskva (UTC+3)'],['Asia/Almaty','Olmaota (UTC+5)'],['Asia/Dubai','Dubay (UTC+4)'],['Europe/Istanbul','Istanbul (UTC+3)'],['UTC','UTC (Grinvich)']];
const _p2=n=>String(n).padStart(2,'0');
function _parts(ts){let tz=CLK.tz||'Asia/Tashkent'; let f; try{f=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date(ts));}catch{f=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tashkent',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date(ts));} const o={};f.forEach(x=>o[x.type]=x.value);if(o.hour==='24')o.hour='00';return o;}
const tS=ts=>{if(!ts)return '';const o=_parts(ts);return `${o.hour}:${o.minute}:${o.second}`;};
const dS=ts=>{if(!ts)return '';const o=_parts(ts);return `${o.day}.${o.month}.${o.year}`;};
const dts=ts=>ts?`${dS(ts)} ${tS(ts)}`:'';
const fmt=n=>String(Math.round(n||0)).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const usd=n=>'$'+(Math.round((n||0)*100)/100).toFixed(2);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,9);
const STATUSES=[['qabul','Qabul qilindi'],['diag','Diagnostika'],['tamir',"Ta'mirda"],['tayyor','Tayyor'],['berildi','Topshirildi']];
const stName=k=>(STATUSES.find(s=>s[0]===k)||['',k])[1];

let S=null;
const me=()=>S.users.find(u=>u.id===S.cur)||{id:S.cur,name:'?',role:'sotuvchi'};
const owner=()=>me().role==='owner';
const uName=id=>(S.users.find(u=>u.id===id)||{name:'—'}).name;
const ICONS={
 mening:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
 xodimlar:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.6 5.2"/>',
 sotuv:'<path d="M4 5v14M7 5v14M10 5v14M14 5v14M16.5 5v14M20 5v14"/>',
 ombor:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
 ustaxona:'<path d="M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z"/>',
 nasiya:'<path d="M12 3v18M16.5 7.5C16 6 14.3 5 12 5c-2.6 0-4.5 1.3-4.5 3.2 0 4.3 9 2.3 9 6.6 0 2-2 3.2-4.5 3.2-2.4 0-4.2-1.1-4.7-2.8"/>',
 mijozlar:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.8-1.7 2-2.5 3.5-2.5s2.7.8 3.5 2.5M15 9h3M15 13h3"/>',
 rasxod:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14.5h2"/><path d="M6 6l9-3 1 3"/>',
 qarz:'<path d="M4 4h12l4 4v12H4z"/><path d="M8 11h8M8 15h5M15 4v4h4"/>',
 ijara:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
 bildirish:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 hisobot:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
 tahlil:'<path d="M3 20h18"/><path d="M4 16l5-6 4 3 7-8"/><path d="M16 5h4v4"/>',
 kafolat:'<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 sozlamalar:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>'};
const ROLES={owner:'Rahbar',usta:'Usta',sotuvchi:'Sotuvchi',usta_sotuvchi:'Usta va sotuvchi'};
const isUsta=u=>u.role==='usta'||u.role==='usta_sotuvchi';
const isSeller=u=>u.role==='sotuvchi'||u.role==='usta_sotuvchi';
const ROLE_OPTS=sel=>[['usta','Usta'],['sotuvchi','Sotuvchi'],['usta_sotuvchi','Usta va sotuvchi (ikkalasi ham)']].map(([k,n])=>`<option value="${k}" ${k===sel?'selected':''}>${n}</option>`).join('');
const SKINS=[['aurora','Aurora (yangi)',['#7c5cff','#12b5a0','#141236']],['yashil','Yashil',['#11704a','#e1f1e9','#eef2f0']],['kok',"Ko'k",['#1f5fae','#e2ebf7','#eef2f0']],['bordo','Bordo',['#9b2c3c','#f6e3e6','#eef2f0']],
 ['binafsha','Binafsha',['#5b3fa0','#ebe5f6','#eef2f0']],['grafit','Grafit (qora)',['#f0a830','#1b1e23','#121417']],['tun','Tun (qora)',['#4fd1c5','#121a30','#0b1020']]];
const CATS={qism:'Ehtiyot qism',transport:'Transport',ovqat:'Ovqat',kommunal:'Kommunal / internet',ijara:'Ijara',oylik:'Oylik / avans',boshqa:'Boshqa'};
const canExp=()=>S.mods.expenses&&(owner()||me().canExpense);
const canReturn=()=>S.mods.returns!==false&&(owner()||me().canReturn);
const canCancel=()=>owner()||!!me().canCancel;
const cxBtn=(kind,id,label,txt='↩ Bekor')=>canCancel()?`<button class="sm ghost" data-cx="${kind}" data-cid="${id}" data-cl="${esc(label)}" title="Bekor qilish (tarixda qoladi)" style="color:var(--bad,#e5484d)">${txt}</button>`:'';
const canCredit=()=>S.mods.credit!==false&&(owner()||me().canCredit);
const canDisc=()=>owner()||(S.mods.discount!==false&&me().canDiscount);
const discRule=line=>{const r=S.discount?.[line]; return r==null?{type:'pct',v:0}:typeof r==='number'?{type:'pct',v:r}:{type:r.type||'pct',v:+r.v||0};};
const discMax=(line,list)=>{if(owner()) return list; const r=discRule(line); return r.type==='uzs'?r.v:r.type==='usd'?r.v*S.rate:list*r.v/100;};
const discLim=line=>{const r=discRule(line); return r.type==='uzs'?`${fmt(r.v)} so'm`:r.type==='usd'?usd(r.v):`${r.v}%`;};
const minPrice=c=>owner()?0:Math.max(0,Math.ceil((c.listUzs-discMax(c.line,c.listUzs))/1000)*1000);
const usdOfUzs=u=>u/S.rate;
const usdP=p=>p.sellUzs?p.sellUzs/S.rate:p.sellUsd;
const both=(uzs,usdv)=>`${fmt(uzs)} so'm <span class="muted">· ${usd(usdv==null?uzs/S.rate:usdv)}</span>`;
const canStock=()=>owner()||(S.mods.stockin!==false&&me().canStock);
const canDebt=()=>S.mods.debts!==false&&(owner()||me().canDebt);
const monthOf=ts=>dayOf(ts).slice(0,7);
function payroll(u){const p=S.payroll[u.id]||{};return {base:+p.base||0,bonus:+p.bonus||0,fixed:+p.fixed||0,kpiSum:+p.kpi_sum||0,total:+p.total||0,paid:+p.paid||0,left:+p.left_to_pay||0};}
const fxAll=u=>{const f=u.fixedKpi||{}, o={}; for(const [k,a] of Object.entries(f)){if(k.endsWith('_off')){const b=k.slice(0,-4); if(!(+f[b]>0)) o[b]={amt:+a,on:false};} else if(+a>0) o[k]={amt:+a,on:true};} return o;};
const fxLabel=u=>Object.entries(u.fixedKpi||{}).filter(([k,a])=>!k.endsWith('_off')&&+a>0).map(([k,a])=>`${lineNm(k)}: ${fmt(+a)} so'm/dona`).join(', ');
const kpiLabel=u=>{const sv=u.kpiBase==='tushum'?'savdo tushumi':'savdo foydasi'; return (fxLabel(u)?fxLabel(u)+' · qolgani: ':'')+(u.role==='usta'?'topshirilgan remontlar summasidan':u.role==='usta_sotuvchi'?`remontlar summasi + ${sv}dan`:`${sv}dan`);};
const C128=('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 '+
'221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 '+
'231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 '+
'314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 '+
'111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 '+
'114131 311141 411131 211412 211214 211232 2331112').split(' ');
function code128Svg(text,h){
  text=String(text); let vals;
  if(/^\d+$/.test(text)&&text.length%2===0&&text.length>=4){vals=[105];for(let i=0;i<text.length;i+=2)vals.push(+text.slice(i,i+2));}
  else{vals=[104];for(const ch of text){const c=ch.charCodeAt(0)-32;vals.push(c>=0&&c<95?c:0);}}
  let sum=vals[0];for(let i=1;i<vals.length;i++)sum+=vals[i]*i;vals.push(sum%103);vals.push(106);
  let x=10,bars='';
  for(const v of vals){const p=C128[v];for(let i=0;i<p.length;i++){const w=+p[i];if(i%2===0)bars+=`<rect x="${x}" y="0" width="${w}" height="${h}"/>`;x+=w;}}
  return `<svg class="bc" viewBox="0 0 ${x+10} ${h}" preserveAspectRatio="none" aria-label="Shtrix-kod ${esc(text)}" fill="#000">${bars}</svg>`;
}

const brandHtml=()=>{const n=esc(S.company.name||'');const i=n.indexOf('-');return i>0?n.slice(0,i)+'<i>-</i>'+n.slice(i+1):n;};
const LINE_NAMES={servis:'Servis',noutbuk:'Noutbuklar',kompyuter:'Kompyuterlar (korpus, gaming, qismlar)'};
const LINE_SHORT={servis:'Servis',noutbuk:'Noutbuk',kompyuter:'Kompyuter'};
const lineOf=k=>S.company.lines[k]||S.company.lines.servis||S.company.lines.kompyuter;
const BASE_LINES=['noutbuk','kompyuter','servis'];
const lineKeys=()=>[...BASE_LINES,...Object.keys(S.company.lines||{}).filter(k=>!BASE_LINES.includes(k))];
const lineTitle=k=>LINE_SHORT[k]||S.company.lines?.[k]?.title||k;
const lineOptions=sel=>lineKeys().map(k=>`<option value="${k}" ${k===sel?'selected':''}>${esc(k==='kompyuter'?'Kompyuter / qism':lineTitle(k))}</option>`).join('');
const lineAddBtn=target=>owner()?`<button type="button" class="sm" data-lineadd="${target}" title="Yangi bo'lim (yo'nalish) yaratish">+ Bo'lim</button>`:'';
// Yo'nalish brendi: NOUTBUK SAVDOSI, KOMPYUTER.UZ; bo'sh bo'lsa kompaniya nomi
const brandOf=k=>(lineOf(k).brand||'').trim()||S.company.name;
const contactsHtml=k=>{const c=lineOf(k);return `<div class="contacts">${c.phone?`<b>Tel: ${esc(c.phone)}</b><br>`:''}${[c.telegram&&'TG '+esc(c.telegram),c.instagram&&'IG '+esc(c.instagram)].filter(Boolean).join(' · ')}</div>`;};
const PRESETS=['58x40','58x30','50x30','40x30','30x20','70x50'];
function sizeOpts(cur){return PRESETS.map(z=>`<option value="${z}" ${z===cur?'selected':''}>${z.replace('x',' × ')} mm</option>`).join('')+`<option value="custom" ${PRESETS.includes(cur)?'':'selected'}>Qo'lda kiritish</option>`;}
function dims(size){let [w,h]=String(size).split('x').map(Number);w=Math.min(120,Math.max(20,w||58));h=Math.min(120,Math.max(15,h||40));return [w,h];}
function sizeFields(pre,w,h){return `<label>O'lchami<select id="${pre}_size">${sizeOpts(w+'x'+h)}</select></label>
  <label>Eni (mm)<input id="${pre}_w" type="number" min="20" max="120" value="${w}" class="num"></label>
  <label>Bo'yi (mm)<input id="${pre}_h" type="number" min="15" max="120" value="${h}" class="num"></label>`;}
function readSize(pre,fromSel){const g=x=>document.getElementById(pre+'_'+x);
  const sel=g('size').value; if(sel!=='custom'&&fromSel){const [w,h]=dims(sel);g('w').value=w;g('h').value=h;}
  const [w,h]=dims(g('w').value+'x'+g('h').value); const m=w+'x'+h; if(PRESETS.includes(m)) g('size').value=m; else g('size').value='custom'; return m;}
// Kafolat: istalgan muddat (kun / oy / yil)
const WAR_U={kun:'kun',oy:'oy',yil:'yil'};
const warText=(n,u)=>+n>0?`${+n} ${WAR_U[u]||'oy'}`:'';
function warUntil(from,n,u){const d=new Date(from||Date.now()); if(u==='kun') d.setDate(d.getDate()+(+n)); else if(u==='yil') d.setFullYear(d.getFullYear()+(+n)); else d.setMonth(d.getMonth()+(+n)); return dS(d);}
function warDefault(line){return line==='noutbuk'||line==='kompyuter'?{n:12,u:'oy'}:line==='servis'?{n:1,u:'oy'}:{n:0,u:'oy'};}
function warLoad(key,line){const pp=S?.products?.find(x=>x.id===key); if(pp?.warranty) return pp.warranty; if(key==='servis'&&S?.features?.warranty?.servis){try{const x=JSON.parse(localStorage.getItem('comtech_war_servis')||'null'); if(x) return x;}catch{} return S.features.warranty.servis;} try{const x=JSON.parse(localStorage.getItem('comtech_war_'+key)||'null'); if(x) return x;}catch{} return S?.features?.warranty?.[line]||warDefault(line);}
function warSave(key,n,u){try{localStorage.setItem('comtech_war_'+key,JSON.stringify({n:+n||0,u}));}catch{}}
function warFields(pre,w,withFrom,from){
  return `<label>Kafolat muddati<span class="row" style="flex-wrap:nowrap"><input id="${pre}_wn" type="number" min="0" max="999" value="${+w.n||0}" class="num" style="width:90px" title="0 — kafolatsiz"><select id="${pre}_wu" style="width:auto">${Object.keys(WAR_U).map(k=>`<option value="${k}" ${k===w.u?'selected':''}>${WAR_U[k]}</option>`).join('')}</select></span></label>
  <div class="full row" style="gap:6px">${[[0,'oy','Yo\'q'],[15,'kun','15 kun'],[1,'oy','1 oy'],[3,'oy','3 oy'],[6,'oy','6 oy'],[12,'oy','12 oy'],[2,'yil','2 yil'],[3,'yil','3 yil']].map(([n,u,t])=>`<button type="button" class="sm" data-war="${pre}" data-wn="${n}" data-wu="${u}">${t}</button>`).join('')}</div>
  ${withFrom?`<label>Kafolat boshlanishi<input id="${pre}_wf" type="date" value="${ymdUz(from||Date.now())}"></label>`:''}`;
}
function labelHtml(p,size,price,war){const c=lineOf(p.line); const wt=war?warText(war.n,war.u):'';
  const [w,h]=dims(size), fs=Math.max(6.5,Math.min(w*.215,h*.31)).toFixed(1);
  return `<div class="label" style="width:${w}mm;height:${h}mm;font-size:${fs}px;--bch:${(h*.21).toFixed(1)}mm"><div class="lt"><span>${esc(brandOf(p.line))}</span><span>${esc(c.phone)}</span></div>
  <div class="ln">${isBU(p)?'<b>B/U</b> · ':''}${esc(p.name).replace(/\|/g,'|<wbr>')}</div>${price?`<div class="lp">${fmt(priceUzs(p))} <span style="font-size:.5em">so'm</span></div>`:''}${wt?`<div style="font-weight:800;font-size:.95em">KAFOLAT: ${esc(wt.toUpperCase())}</div>`:''}
  <div>${code128Svg(p.barcode,40)}<div class="bn">${esc(p.barcode)}</div></div>
  ${war&&war.noct?'':`<div class="lf">${c.telegram?`<div><b>Telegram</b> ${esc(c.telegram)}</div>`:''}${c.instagram?`<div><b>Instagram</b> ${esc(c.instagram)}</div>`:''}</div>`}</div>`;}
// Matn yorliqqa sig'maguncha shriftni kichraytiradi (to'liq parametrlar ko'rinsin)
function fitBox(box, el, min = 4.5) {
  if (!box || !el) return;
  let fs = parseFloat(getComputedStyle(el).fontSize) || 12, i = 0;
  while (box.scrollHeight > box.clientHeight + 1 && fs > min && i++ < 120) { fs -= 0.25; el.style.fontSize = fs + 'px'; }
}
const PRINT_TIP=(w,h)=>`<details class="small" style="margin:0"><summary style="cursor:pointer;color:var(--accent,#2bb673)">Kichik chiqyaptimi yoki sayt manzili chiqyaptimi? Bosing</summary>
  <ol style="margin:6px 0 0;padding-left:18px;line-height:1.5">
  <li>Chop etish oynasida <b>"Дополнительные настройки" / "More settings"</b> ni oching.</li>
  <li><b>Размер бумаги / Paper size:</b> ${w}×${h} mm (printerda shu o'lcham bo'lishi kerak).</li>
  <li><b>Поля / Margins:</b> <b>Нет / None</b>.</li>
  <li><b>Масштаб / Scale:</b> По умолчанию yoki 100.</li>
  <li><b>Колонтитулы / Headers and footers</b> belgisini <b>olib tashlang</b> — sayt manzili chiqmaydi.</li>
  <li>Ro'yxatda ${w}×${h} bo'lmasa: Windows → Принтеры → ${esc(S.printers.label)} → Настройки печати → qog'oz o'lchamini ${w}×${h} mm qilib qo'shing.</li></ol>
  <p style="margin:6px 0 0">Chrome bu sozlamalarni eslab qoladi — bir marta qilsangiz kifoya.</p></details>`;
function labelModal(id){
  const p=S.products.find(x=>x.id===id); if(!p.barcode){toast('Avval shtrix-kod kiriting');return;}
  const size=S.printers.labelW+'x'+S.printers.labelH; const [lw,lh]=dims(size);
  modal(`<h3>Etiketka: ${esc(p.name)}</h3>
  <div class="form">${sizeFields('lb',lw,lh)}
  <label>Nechta<input id="lb_n" type="number" min="1" max="200" value="${Math.max(1,p.qty)}" class="num"></label>
  ${warFields('lb',warLoad(p.id,p.line))}
  <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="lb_price" ${S.company.labelPrice?'checked':''} style="width:auto"> Narxni ko'rsatish</label>
  <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="lb_noct" ${p.name.length>45?'checked':''} style="width:auto"> Telegram/Instagram'ni yashirish (uzun parametrlarga joy)</label></div>
  <div class="labels-sheet" id="lbSheet" data-p="${p.id}"></div>
  <p class="small muted" style="margin:0">Printer: ${esc(S.printers.label)}. Narx qo'yilsa, u bugungi kurs bo'yicha bo'ladi.</p>
  ${PRINT_TIP(lw,lh)}
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('labels')}</div>`);
  drawLabels();
}
const PAYN={naqd:'Naqd',karta:'Karta',otkazma:"O'tkazma",nasiya:'Nasiya'};
function receiptModal(sale){const c=S.company; const bl=sale.items[0]?.line||'kompyuter', bn=brandOf(bl);
  modal(`<h3>Sotuv cheki</h3><div class="ticket" ${tkAttr()}>
  <div class="hd"><b>${esc(bn)}</b><br>${bn!==c.name?esc(c.name)+' · ':''}${esc(c.sub)}</div>${ckText(S.printers.ckTop)}<hr>
  <div class="kv"><span>Sana:</span><span>${dts(sale.ts)}</span></div>
  <div class="kv"><span>Chek №:</span><span>${sale.no||''}</span></div>
  <div class="kv"><b>Chek berdi:</b><b>${esc(uName(sale.userId))}</b></div><hr>
  ${sale.items.map(i=>`<div>${isBU(i)?'<b>[B/U]</b> ':''}${esc(i.name)}</div>${i.listUzs>i.priceUzs?`<div class="kv"><span>Asl narx: ${fmt(i.listUzs)}</span><span>chegirma −${fmt((i.listUzs-i.priceUzs)*i.qty)}</span></div>`:''}<div class="kv"><span>${i.qty} × ${fmt(i.priceUzs)}</span><span>${fmt(i.qty*i.priceUzs)}</span></div>`).join('')}<hr>
  <div class="kv" style="font-size:13px;font-weight:800"><span>JAMI:</span><span>${fmt(sale.totalUzs)} so'm</span></div>
  <div class="kv"><span>Dollarda:</span><span>≈ ${usd(sale.totalUzs/(sale.rate||S.rate))} (1$=${fmt(sale.rate||S.rate)})</span></div>
  <div class="kv"><span>To'lov:</span><span>${esc(PAYN[sale.pay]||sale.pay)}</span></div><hr>
  ${sale.pay==='nasiya'?(()=>{const d=S.cdebts.find(x=>x.saleId===sale.id); return d?`<div class="kv"><span>Mijoz:</span><span>${esc(d.name)}</span></div><div class="kv"><span>Tel:</span><span>${esc(d.phone)}</span></div>
    <div class="kv"><span>To'landi:</span><span>${fmt(d.paid)}</span></div><div class="kv" style="font-weight:800"><span>QARZ:</span><span>${fmt(d.amount-d.paid)} so'm</span></div>
    <div class="kv"><span>Muddat:</span><span>${dmy(d.due)}</span></div><div style="margin-top:14px">Mijoz imzosi: ____________</div><hr>`:''})():''}
  ${[...new Set(sale.items.map(i=>i.line||'kompyuter'))].map(k=>contactsHtml(k)).join('<hr>')}<div class="c" style="margin-top:3px">Xaridingiz uchun rahmat!</div>${ckText(S.printers.ckBottom)}</div>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('ticket')}</div>`);}
const tgUrl=h=>h?'https://t.me/'+h.replace(/^@/,''):'';
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:2,margin:0,scalable:true});}catch(e){return '';}}
const STK_TITLE={servis:'Servis xizmati',noutbuk:'Noutbuklar',kompyuter:'Kompyuterlar'};
function stickerHtml(o){const c=lineOf(o.line); const q=o.qr&&c.telegram?qrSvg(tgUrl(c.telegram)):'';
  const till=+o.wn>0?warUntil(o.from,o.wn,o.wu):'';
  const [w,h]=dims(o.size), fs=Math.max(6,Math.min(w*.19,h*.275)).toFixed(1);
  return `<div class="stk ${q?'':'noqr'}" style="width:${w}mm;height:${h}mm;font-size:${fs}px;--qr:${Math.min(h*.36,w*.25).toFixed(1)}mm">
  <div><div class="sb">${esc(brandOf(o.line))}</div><div class="ss">${brandOf(o.line)!==S.company.name?esc(S.company.name):(STK_TITLE[o.line]||lineTitle(o.line))}</div>
  <div class="sp">${esc(c.phone)}</div><div class="so">${c.telegram?'TG '+esc(c.telegram):''}<br>${c.instagram?'IG '+esc(c.instagram):''}</div></div>
  ${q?`<div class="qr">${q}</div>`:''}
  ${o.name?`<div class="sn">${esc(o.name).replace(/\|/g,'|<wbr>')}</div>`:''}
  <div class="sf ${o.ref?'hasref':''}"><span class="sft">${till?'Kafolat: '+till+' gacha':'Servis uchun murojaat qiling'}</span>${o.ref?`<span class="sref">${esc(o.ref)}</span>`:''}</div></div>`;}
let stkCtx={};
function stickerModal(ctx){stkCtx=ctx;
  modal(`<h3>Yopishtirgich${ctx.ref?' · '+esc(ctx.ref):''}</h3>
  <div class="form">
    <label>Yo'nalish<select id="sk_line">${lineKeys().map(k=>`<option value="${k}" ${k===ctx.line?'selected':''}>${esc(STK_TITLE[k]||lineTitle(k))}</option>`).join('')}</select></label>
    ${sizeFields('sk',S.printers.stkW,S.printers.stkH)}
    ${warFields('sk',ctx.war||warDefault(ctx.line),true,ctx.from)}
    <label>Nechta<input id="sk_n" type="number" min="1" max="100" value="1" class="num"></label>
    ${ctx.name?`<label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="sk_pname" checked style="width:auto"> Tovar parametrlarini chiqarish</label>`:''}
    <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="sk_qr" checked style="width:auto"> Telegram QR kod</label>
  </div>
  <div class="labels-sheet" id="skSheet"></div>
  <p class="small muted" style="margin:0">QR kod skanerlansa, tanlangan yo'nalishning Telegram sahifasi ochiladi. Printer: ${esc(S.printers.label)}.</p>
  ${PRINT_TIP(S.printers.stkW,S.printers.stkH)}
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('stickers')}</div>`);
  drawStickers();}
function drawStickers(fromSel){const g=id=>document.getElementById(id); if(!g('skSheet')) return;
  const o={line:g('sk_line').value,size:readSize('sk',fromSel),wn:+g('sk_wn').value||0,wu:g('sk_wu').value,qr:g('sk_qr').checked,name:g('sk_pname')?.checked?stkCtx.name:'',ref:stkCtx.ref,from:g('sk_wf')?.value?uzToDate(g('sk_wf').value,'12:00').getTime():stkCtx.from};
  const n=Math.min(100,Math.max(1,+g('sk_n').value||1)); const sh=g('skSheet'); sh.innerHTML=stickerHtml(o); { const sb=sh.querySelector('.sb'); let f=parseFloat(getComputedStyle(sb).fontSize)||14, i=0; while(sb.scrollWidth>sb.clientWidth+1&&f>5&&i++<80){f-=0.25; sb.style.fontSize=f+'px';} } fitBox(sh.firstElementChild, sh.querySelector('.sn')); const one=sh.firstElementChild.outerHTML; sh.innerHTML=Array(Math.min(n,12)).fill(one).join('')+(n>12?`<p class="small muted" style="width:100%;text-align:center;margin:0">… jami ${n} ta</p>`:'');}
function dayReport(d){
  const ss=S.sales.filter(s=>dayOf(s.ts)===d), ex=S.mods.expenses?S.expenses.filter(e=>dayOf(e.ts)===d):[];
  const rp=S.repairs.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs)===d), rin=S.repairs.filter(r=>dayOf(r.ts)===d);
  const sum=(l,f)=>l.reduce((a,x)=>a+f(x),0);
  const pay={}; ss.forEach(s=>pay[s.pay]=(pay[s.pay]||0)+s.totalUzs);
  const cats={}; ex.forEach(e=>cats[e.cat]=(cats[e.cat]||0)+e.amountUzs);
  const rev=sum(ss,s=>s.totalUzs), rep=sum(rp,r=>+r.feeUzs||0), exp=sum(ex,e=>e.amountUzs), prof=sum(ss,saleProfit);
  return {d,ss,ex,rp,rin,pay,cats,rev,rep,exp,prof,cash:rev+rep-exp};
}
function reportText(R){
  const L=[`📊 ${S.company.name} · ${R.d.split('-').reverse().join('.')} kunlik hisobot`,'',
  `🛒 Sotuv: ${R.ss.length} ta · ${fmt(R.rev)} so'm`,
  ...Object.entries(R.pay).map(([k,v])=>`   ${k}: ${fmt(v)}`),
  `🔧 Remont: qabul ${R.rin.length} ta · topshirildi ${R.rp.length} ta · ${fmt(R.rep)} so'm`,
  `💸 Rasxod: ${R.ex.length} ta · ${fmt(R.exp)} so'm`,
  ...Object.entries(R.cats).map(([k,v])=>`   ${CATS[k]}: ${fmt(v)}`),
  '',`💰 Kassa qoldig'i: ${fmt(R.cash)} so'm`];
  if(S.tg.profit) L.push(`📈 Sof foyda: ${fmt(R.prof+R.rep-R.exp)} so'm`);
  L.push(`💵 Kurs: 1$ = ${fmt(S.rate)} so'm`);
  return L.join('\n');
}
function drawReport(cv,R){
  const W=900,H=560,dpr=1; cv.width=W;cv.height=H; const x=cv.getContext('2d');
  const cs=getComputedStyle(document.documentElement), acc=cs.getPropertyValue('--accent').trim()||'#0f7a4f';
  x.fillStyle='#0d1411';x.fillRect(0,0,W,H);
  x.fillStyle='rgba(255,255,255,.06)';for(let i=14;i<W;i+=22)for(let j=14;j<H;j+=22){x.beginPath();x.arc(i,j,1.4,0,7);x.fill();}
  x.fillStyle='#fff';x.font='800 38px Unbounded, Arial Black, sans-serif';x.fillText(S.company.name,48,78);
  x.fillStyle='rgba(255,255,255,.65)';x.font='500 22px Onest, sans-serif';x.fillText('Kunlik hisobot · '+R.d.split('-').reverse().join('.'),48,114);
  const items=[['Sotuv',R.rev,acc],['Remont',R.rep,'#6ea6ee'],['Rasxod',R.exp,'#f07d81']];
  const max=Math.max(1,...items.map(i=>i[1]));
  items.forEach(([n,v,c],i)=>{const y=170+i*92;
    x.fillStyle='rgba(255,255,255,.75)';x.font='600 22px Onest, sans-serif';x.fillText(n,48,y);
    x.fillStyle='rgba(255,255,255,.08)';x.fillRect(48,y+14,560,30);
    x.fillStyle=c;x.fillRect(48,y+14,Math.max(4,560*v/max),30);
    x.fillStyle='#fff';x.font='700 26px JetBrains Mono, monospace';x.textAlign='right';x.fillText(fmt(v),852,y+40);x.textAlign='left';});
  x.strokeStyle='rgba(255,255,255,.2)';x.setLineDash([6,6]);x.beginPath();x.moveTo(48,458);x.lineTo(852,458);x.stroke();x.setLineDash([]);
  x.fillStyle='rgba(255,255,255,.7)';x.font='600 22px Onest, sans-serif';x.fillText("Kassa qoldig'i",48,510);
  x.fillStyle='#fff';x.font='800 40px Unbounded, Arial Black, sans-serif';x.textAlign='right';x.fillText(fmt(R.cash)+" so'm",852,514);x.textAlign='left';
}
function reportModal(){
  const R=dayReport(today());
  modal(`<h3>Bugungi hisobot</h3>
  <canvas id="repCv" style="width:100%;border-radius:10px;display:block"></canvas>
  <pre style="white-space:pre-wrap;margin:0;font-family:var(--sans);font-size:14px;background:var(--sunk);padding:12px;border-radius:10px;border:1px solid var(--line)">${esc(reportText(R))}</pre>
  <p class="note" style="margin:0">Guruhga shunga o'xshash rasm va matn yuboriladi. Ma'lumotlar bugungi sotuv va rasxodlardan olingan.</p>
  <div class="row" style="justify-content:flex-end"><button data-close class="pri">Yopish</button></div>`);
  drawReport(document.getElementById('repCv'),R);
}
function genBarcode(){let b;do{b='20'+String(Date.now()).slice(-8)+String(Math.floor(Math.random()*90+10));}while(S.products.some(p=>p.barcode===b));return b;}
function applySkin(){document.documentElement.dataset.skin=S.skin||'aurora';}
const priceUzs=p=>p.sellUzs?+p.sellUzs:Math.ceil(p.sellUsd*S.rate/1000)*1000;
let kCur=(()=>{try{return localStorage.getItem('comtech_kcur')||'usd'}catch{return 'usd'}})();
const kSym=()=>kCur==='uzs'?"so'm":'$';
const tn=n=>n==null||+n<=0?'navbatda':String(n).padStart(4,'0');
let lineAddCtx=null;
let cart=[]; let tab='sotuv'; let rFilter='hammasi'; let rDoneOpen=false; let rSearch=''; let oSearch=''; let cSearch='';

function toast(t){const el=document.getElementById('toast');el.textContent=t;el.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>el.hidden=true,2600);}

function header(){
  const chip=document.getElementById('rateChip');
  document.getElementById('brandRail').innerHTML=brandHtml(); document.getElementById('brandMob').innerHTML=brandHtml();
  document.getElementById('brandSub').textContent=S.company.sub||''; document.getElementById('footPhone').textContent=lineOf('servis').phone||'';
  document.getElementById('footSoc').textContent=lineOf('servis').telegram||'';
  const stale=S.rateDate!==today();
  chip.className='chip '+(stale?'warn':'ok');
  chip.innerHTML=`1$ = <span class="num">${fmt(S.rate)}</span> so'm${stale?' · bugun yangilanmagan':''}${owner()?' <span aria-hidden="true">✎</span>':''}`;
  chip.title=owner()?"Kursni o'zgartirish uchun bosing":'';
  let cc=document.getElementById('credChip');
  if(!cc){cc=document.createElement('button');cc.id='credChip';cc.type='button';cc.className='chip bad';chip.parentNode.insertBefore(cc,chip);}
  const od=canCredit()?S.cdebts.filter(d=>!d.closed&&d.due&&d.due<today()):[];
  cc.hidden=!od.length; cc.innerHTML=`⚠ ${od.length} ta nasiya muddati o'tgan`;
  let bc=document.getElementById('bellChip');
  if(!bc){bc=document.createElement('button');bc.id='bellChip';bc.type='button';bc.className='chip';bc.title='Bildirishnomalar';chip.parentNode.insertBefore(bc,chip);}
  const unread=owner()?S.notifs.filter(n=>!n.read).length:0;
  bc.hidden=!owner(); bc.innerHTML=`🔔${unread?` <b style="background:#e5484d;color:#fff;border-radius:9px;padding:0 6px;font-size:12px">${unread}</b>`:''}`;
  document.getElementById('roleBtn').innerHTML=`<span class="ava">${esc(me().name.trim()[0]||'?').toUpperCase()}</span><span><span class="who">${esc(me().name)}</span> <span class="muted small">· ${ROLES[me().role]}</span></span>`;
  const tabs=[['mening','Mening blokim'],['sotuv','Sotuv'],['ombor','Ombor'],['ustaxona','Ustaxona'],['mijozlar','Mijozlar']];
  if(canExp()) tabs.push(['rasxod','Rasxodlar']);
  if(owner()&&S.mods.expenses) tabs.push(['ijara','Ijara']);
  if(canCredit()) tabs.splice(tabs.findIndex(t=>t[0]==='mijozlar')+1,0,['nasiya','Nasiya']);
  if(canDebt()) tabs.push(['qarz','Qarzlar']);
  if(owner()) {tabs[0]=['xodimlar','Xodimlar']; tabs.push(['hisobot','Hisobot']); tabs.push(['tahlil','Tahlil']); const nu=S.notifs.filter(n=>!n.read).length; tabs.push(['bildirish',nu?`Bildirishnoma (${nu})`:'Bildirishnoma']);}
  tabs.push(['kafolat','Kafolat']);
  tabs.push(['sozlamalar','Sozlamalar']);
  if(!tabs.some(t=>t[0]===tab)) tab=tabs[0][0];
  document.getElementById('tabs').innerHTML=tabs.map(([k,n])=>`<a href="#${k}" class="${k===tab?'on':''}" ${k===tab?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]||''}</svg><span>${n}</span></a>`).join('');
  const cur=tabs.find(t=>t[0]===tab); document.getElementById('pageTitle').textContent=cur?cur[1]:'';
  document.getElementById('pageDate').textContent=new Date().toLocaleDateString('uz-UZ',{weekday:'long',day:'numeric',month:'long'});
  let ck=document.getElementById('clockChip');
  if(!ck){ck=document.createElement('span');ck.id='clockChip';ck.className='chip num';ck.style.cssText='font-variant-numeric:tabular-nums;font-weight:700;letter-spacing:.5px';ck.title='Hozirgi vaqt (Toshkent)';chip.parentNode.insertBefore(ck,chip.parentNode.firstChild);
    const tick=()=>{ck.textContent='🕒 '+tS(nowFix());}; tick(); setInterval(tick,1000);}
}

/* ---------- SOTUV ---------- */
function vSotuv(){
  if(!saleDate) saleDate=today(); if(!histDay) histDay=today();
  const total=cart.reduce((a,c)=>a+c.priceUzs*c.qty,0);
  return `<div class="grid2">
  <section class="panel">
    <h2>Shtrix-kod orqali sotish</h2>
    <form id="scanF" class="scan"><input id="scanIn" autocomplete="off" placeholder="Skanerlang yoki nomini yozing…"><button type="button" data-cam="scanIn" title="Kamera bilan skanerlash" aria-label="Kamera bilan skanerlash">📷</button><button class="pri">Qo'shish</button></form>
    <div id="sugg" class="sugg"></div>
    <p class="small muted">Skaner bilan o'qing yoki nomini yozib Enter bosing. Narx dollar kursi bo'yicha so'mda chiqadi.</p>
  </section>
  <section class="panel">
    <h2>Savat</h2>
    ${cart.length?`<div class="tbl"><table><thead><tr><th>Tovar</th><th class="r">Soni</th><th class="r">Summa</th><th></th></tr></thead><tbody>
    ${cart.map((c,i)=>{const lp=c.listUzs||c.priceUzs, dsc=lp-c.priceUzs, pct=lp?dsc/lp*100:0;
      return `<tr><td>${esc(c.name)}${condTag(c)}<div class="small num">${both(c.priceUzs)}</div>
      ${dsc>0?`<div class="small"><s class="muted num">${fmt(lp)}</s> <span class="chip warn" style="font-size:11px;padding:1px 8px">−${pct.toFixed(1).replace('.0','')}% · −${fmt(dsc)} so'm</span></div>`:''}
      ${canDisc()?`<div class="row" style="gap:6px;margin-top:4px;flex-wrap:wrap;align-items:center">
        <span class="small muted">Chegirma</span><input data-cd="${i}" type="number" min="0" step="any" value="${c.dv||''}" placeholder="0" class="num" style="width:90px;padding:4px 8px" aria-label="Chegirma miqdori">
        <select data-cu="${i}" style="width:auto;padding:4px 6px" aria-label="Chegirma birligi"><option value="pct" ${c.du==='pct'||!c.du?'selected':''}>%</option><option value="uzs" ${c.du==='uzs'?'selected':''}>so'm</option><option value="usd" ${c.du==='usd'?'selected':''}>$</option></select>
        <span class="small muted">yoki narx</span><input data-cp="${i}" type="number" step="any" min="${minPrice({...c,listUzs:lp})}" max="${lp}" value="${c.priceUzs}" class="num" style="width:120px;padding:4px 8px" aria-label="Narx (so'm)">
        <span class="small muted" style="width:100%">${owner()?'Rahbar: chegarasiz':`Chegara: ${discLim(c.line)} · eng kam narx ${fmt(minPrice({...c,listUzs:lp}))} so'm`}</span></div>`:''}</td>
      <td class="r"><div class="row" style="justify-content:flex-end;flex-wrap:nowrap"><button class="sm ghost" data-q="${i}" data-d="-1">−</button><span class="num">${c.qty}</span><button class="sm ghost" data-q="${i}" data-d="1">+</button></div></td>
      <td class="r num">${fmt(c.priceUzs*c.qty)}</td><td><button class="sm ghost" data-rm="${i}" aria-label="O'chirish">✕</button></td></tr>`}).join('')}
    </tbody></table></div>`:`<p class="muted">Savat bo'sh. Tovarni skanerlang.</p>`}
    ${(()=>{const d=cart.reduce((a,c)=>a+((c.listUzs||c.priceUzs)-c.priceUzs)*c.qty,0); return d>0?`<div class="row small" style="justify-content:space-between;margin-top:8px"><span>Chegirma</span><span class="num">−${fmt(d)} so'm</span></div>`:'';})()}
    <div class="total"><span>Jami</span><span class="big">${fmt(total)} so'm<div class="small muted" style="font-size:.45em;text-align:right">≈ ${usd(total/S.rate)}</div></span></div>
    <div class="row" style="margin-top:12px">
      <select id="pay" style="width:auto"><option value="naqd">Naqd</option><option value="karta">Karta</option><option value="otkazma">O'tkazma</option>${canCredit()?'<option value="nasiya">Nasiya (qarzga)</option>':''}</select>
      <label class="row" style="gap:6px;text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)">Sana <input id="saleDate" type="date" value="${saleDate}" max="${today()}" style="width:auto"></label>
      <button class="pri" id="sellBtn" ${cart.length?'':'disabled'}>Sotish</button>
    </div>
    ${saleDate!==today()?`<p class="note" style="margin:10px 0 0">Sotuv <b>${saleDate}</b> kuniga yoziladi. Unutib qolgan sotuvlarni shu yo'l bilan kiriting.</p>`:''}
    ${payMode==='nasiya'?nasiyaFields(total):''}
  </section></div>
  ${salesHistory()}`;
}
let saleDate=null, histDay=null, extraSales={}, extraReturns={}, payMode='naqd', nas={phone:'',name:'',prepaid:'',due:'',note:''};
const addDays=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.toLocaleDateString('en-CA');};
const dmy=d=>d?d.split('-').reverse().join('.'):'';
const daysTo=d=>Math.round((new Date(d+'T12:00:00')-new Date(today()+'T12:00:00'))/864e5);
function clientDebt(phone){return S.cdebts.filter(d=>!d.closed&&d.phone===phone).reduce((a,d)=>a+d.amount-d.paid,0);}
function nasiyaFields(total){
  const days=+(S.credit?.days||30), lim=+(S.credit?.limit||0);
  if(!nas.due) nas.due=addDays(saleDate||today(),days);
  const owed=nas.phone?clientDebt(nas.phone.replace(/\s/g,'')):0, pre=+nas.prepaid||0, after=owed+total-pre;
  return `<div style="margin-top:12px;padding:12px;border:1px dashed var(--warn);border-radius:10px;display:grid;gap:10px;background:var(--warn-soft)">
    <b style="color:var(--warn)">Nasiya: mijoz ma'lumotlari</b>
    <div class="form">
      <label>Telefon<input id="ns_phone" required inputmode="tel" list="phonesN" value="${esc(nas.phone)}" placeholder="+998 90 123 45 67"></label>
      <datalist id="phonesN">${S.clients.map(c=>`<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
      <label>Ism<input id="ns_name" required value="${esc(nas.name)}"></label>
      <label>Oldindan to'lov (so'm)<input id="ns_pre" type="number" min="0" step="any" value="${esc(nas.prepaid)}" class="num" placeholder="0"></label>
      <label>To'lash muddati<input id="ns_due" type="date" value="${nas.due}" min="${today()}"></label>
      <label class="full">Izoh<input id="ns_note" value="${esc(nas.note)}" placeholder="pasport, kafil, kelishuv…"></label>
    </div>
    <div class="row small" style="gap:14px">
      <span>Qarzga qoladi: <b class="num">${fmt(Math.max(total-pre,0))}</b></span>
      ${owed?`<span style="color:var(--bad)">Eski qarzi: <b class="num">${fmt(owed)}</b></span>`:''}
      ${lim?`<span class="${after>lim?'':'muted'}" style="${after>lim?'color:var(--bad);font-weight:600':''}">Chegara: ${fmt(lim)}${after>lim?(owner()?' · oshib ketdi (rahbar sifatida ruxsat)':' · oshib ketdi'):''}</span>`:''}
    </div></div>`;
}
function daySales(d){return (extraSales[d]||S.sales).filter(s=>dayOf(s.ts)===d);}
function dayReturns(d){return (extraReturns[d]||S.returns).filter(r=>dayOf(r.ts)===d);}
const returnedQty=itemId=>[...S.returns,...Object.values(extraReturns).flat()].filter((r,i,a)=>r.itemId===itemId&&a.findIndex(x=>x.id===r.id)===i).reduce((a,r)=>a+r.qty,0);
function salesHistory(){
  const d=histDay, list=daySales(d), rets=dayReturns(d);
  const rev=list.reduce((a,s)=>a+s.totalUzs,0), back=rets.reduce((a,r)=>a+r.refund,0);
  return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:12px">
    <h2 style="margin:0">${d===today()?'Bugungi sotuvlar':'Sotuvlar · '+d}</h2>
    <input id="histDay" type="date" value="${d}" max="${today()}" style="width:auto"></div>
    <div class="row small" style="margin-bottom:10px;gap:14px"><span>Sotuv: <b class="num">${fmt(rev)}</b></span>${back?`<span>Vazvrat: <b class="num" style="color:var(--bad)">−${fmt(back)}</b></span><span>Sof: <b class="num">${fmt(rev-back)}</b></span>`:''}</div>
    ${salesTable(list)}
    ${rets.length?`<h2 style="margin:18px 0 10px">Vazvratlar</h2><div class="tbl"><table><thead><tr><th>Tovar</th><th class="r">Soni</th><th class="r">Qaytarilgan pul</th><th>Sabab</th><th>Kim</th>${canCancel()?'<th></th>':''}</tr></thead><tbody>
      ${rets.map(r=>`<tr data-ts="${r.ts||0}"><td>${esc(r.name)}<div class="small muted">sotuv №${r.saleNo||''} · <span class="num">${dts(r.ts)}</span></div></td><td class="r num">${r.qty}</td><td class="r num">−${fmt(r.refund)}</td><td>${esc(r.reason)}</td><td>${esc(uName(r.userId))}</td>${canCancel()?`<td>${cxBtn('vazvrat',r.id,'Vazvrat: '+r.name+' ×'+r.qty)}</td>`:''}</tr>`).join('')}
      </tbody></table></div>`:''}${cancelLogPanel()}</section>`;
}
function cancelLogPanel(){
  if(!canCancel()||!(S.clog||[]).length) return '';
  const KN={sotuv:'Sotuv',vazvrat:'Vazvrat',kirim:'Ombor kirimi',rasxod:'Rasxod',nasiya_tolov:"Nasiya to'lovi",nasiya:'Nasiya',qarz:'Qarz',tovar:'Tovar',kpi:'KPI'};
  return `<h2 style="margin:18px 0 10px">↩ Bekor qilinganlar tarixi</h2><div class="tbl"><table><thead><tr><th>Vaqt</th><th>Nima</th><th>Tafsilot</th><th class="r">Summa</th><th>Sabab</th><th>Kim</th></tr></thead><tbody>
  ${S.clog.slice(0,200).map(c=>`<tr data-ts="${c.ts||0}"><td class="num small">${dts(c.ts)}</td><td>${KN[c.kind]||esc(c.kind)}${c.ref?`<div class="small muted">${esc(c.ref)}</div>`:''}</td><td class="small">${esc(c.summary)}</td><td class="r num">${c.amount==null?'':fmt(c.amount)}</td><td class="small">${esc(c.reason)}</td><td class="small">${esc(uName(c.userId))}</td></tr>`).join('')}
  </tbody></table></div><p class="small muted" style="margin:6px 0 0">Bekor qilingan yozuvning to'liq nusxasi bazada saqlanadi. Kassa, hisobot, ombor, KPI va nasiya avtomatik to'g'rilangan.</p>`;
}
const CX_RPC={sotuv:['sale_cancel','p_sale'],vazvrat:['return_cancel','p_id'],kirim:['move_cancel','p_id'],rasxod:['expense_cancel','p_id'],tolov:['cpay_cancel','p_id']};
const CX_TXT={sotuv:"Sotuv \"sotilmadi\" bo'ladi: qaytarilmagan tovarlar omborga qaytadi, kassa, hisobot va KPIdan chiqadi, nasiya bo'lsa mijoz qarzi o'chadi.",
  vazvrat:"Vazvrat bekor bo'ladi: tovar ombordan yana chiqadi, sotuv summasi kassaga qaytadi, nasiya bo'lsa mijoz qarzi tiklanadi.",
  kirim:"Ombor kirimi bekor bo'ladi: tovar soni shu qadar kamayadi.",
  rasxod:"Rasxod (yoki berilgan oylik) bekor bo'ladi va kassaga qaytadi.",
  tolov:"Mijozning nasiya to'lovi bekor bo'ladi: qarzi shu summaga ortadi."};
function cancelModal(kind,id,label){
  modal(`<h3>↩ Bekor qilish</h3><p style="margin:0 0 6px"><b>${esc(label||'')}</b></p><p class="small muted" style="margin:0 0 10px">${CX_TXT[kind]||''} Yozuv o'chib ketmaydi — kim, qachon, nima sababdan bekor qilgani "Bekor qilinganlar tarixi"da qoladi.</p>
  <label>Sababi<input id="cx_reason" placeholder="xato kiritildi, mijoz voz kechdi…"></label>
  <div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" data-close>Yo'q</button><button class="pri" data-cxyes="${kind}" data-cid="${esc(String(id))}" style="background:var(--bad,#e5484d)">Ha, bekor qilish</button></div>`);
}
function returnModal(saleId){
  const s=[...S.sales,...Object.values(extraSales).flat()].find(x=>x.id===saleId); if(!s) return;
  const rows=s.items.map(i=>({...i,left:i.qty-returnedQty(i.id)})).filter(i=>i.left>0);
  if(!rows.length) return toast("Bu sotuvdagi hamma tovar qaytarilgan");
  modal(`<h3>Vazvrat · sotuv №${s.no||''} (${dayOf(s.ts)})</h3>
  <form id="retF" style="display:grid;gap:10px">
    <label>Tovar<select id="rt_item">${rows.map(i=>`<option value="${i.id}" data-left="${i.left}">${esc(i.name)} — ${fmt(i.priceUzs)} so'm (qaytarish mumkin: ${i.left})</option>`).join('')}</select></label>
    <label>Soni<input id="rt_qty" type="number" min="1" max="${rows[0].left}" value="1" required class="num"></label>
    <label>Sababi<input id="rt_reason" placeholder="ishlamadi, mos kelmadi…"></label>
    <label>Vazvrat sanasi<input id="rt_date" type="date" value="${today()}" min="${dayOf(s.ts)}" max="${today()}"></label>
    <p class="small muted" style="margin:0">${s.pay==='nasiya'?"Nasiya sotuvi: mijozning qarzi kamayadi, ortiqcha to'langan bo'lsa naqd qaytariladi.":"Tovar omborga qaytadi, pul summasi kassadan ayriladi."}</p>
    <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Vazvrat qilish</button></div></form>`);
}
function salesTable(list){
  if(!list.length) return '<p class="muted">Hali sotuv yo\'q.</p>';
  return `<div class="tbl"><table><thead><tr><th>№ / vaqt</th><th>Tovarlar</th><th>Sotuvchi</th><th>To'lov</th><th class="r">Summa</th>${owner()?'<th class="r">Foyda</th>':''}<th></th></tr></thead><tbody>
  ${list.slice().reverse().map(s=>{const late=s.enteredTs&&dayOf(s.enteredTs)!==dayOf(s.ts);
    return `<tr data-ts="${s.ts||0}"><td class="num">${s.no?'№'+s.no:''}<div class="small muted num">${late?`${dS(s.ts)} · kiritildi ${dts(s.enteredTs)}`:tS(s.ts)}</div></td>
  <td>${s.talon?`<div class="small muted">🧩 Talon №${tn(s.talon)} uchun</div>`:''}${s.items.map(i=>{const b=returnedQty(i.id);return esc(i.name)+condTag(i)+' ×'+i.qty+(b?` <span class="chip bad" style="font-size:11px;padding:1px 7px">${b} qaytgan</span>`:'');}).join('<br>')}</td><td>${esc(uName(s.userId))}</td><td>${esc(s.pay)}</td><td class="r num">${fmt(s.totalUzs)}</td>
  ${owner()?`<td class="r num">${fmt(saleProfit(s))}</td>`:''}
  <td><div class="row" style="flex-wrap:nowrap"><button class="sm" data-receipt="${s.id}">Chek</button>${canReturn()?`<button class="sm" data-return="${s.id}">Vazvrat</button>`:''}${cxBtn('sotuv',s.id,'Sotuv №'+(s.no||'')+' · '+fmt(s.totalUzs)+" so'm")}${owner()?`<button class="sm" data-sedit="${s.id}" title="Narx, soni, to'lov turi, vaqtini o'zgartirish">✎</button>${S.mods.salary?`<button class="sm" data-kpisale="${s.id}" title="Shu sotuv uchun sotuvchiga qo'lda KPI">${(S.kbon||[]).some(k=>k.saleId===s.id)?'✅ KPI':'+ KPI'}</button>`:''}`:''}</div></td></tr>`}).join('')}</tbody></table></div>`;
}
const saleCost=s=>s.items.reduce((a,i)=>a+i.costUsd*i.rate*i.qty,0);
const saleProfit=s=>s.totalUzs-saleCost(s);
// Tovar holati: "yangi" yoki "bu" (B/U, ishlatilgan)
const isBU=x=>(x&&x.cond)==='bu';
const condTag=(x,both)=>isBU(x)?'<span class="chip warn" style="font-size:11px;padding:1px 7px;margin-left:4px" title="Ishlatilgan (B/U) tovar">♻ B/U</span>':(both?'<span class="chip ok" style="font-size:11px;padding:1px 7px;margin-left:4px">🆕 Yangi</span>':'');
const condOpts=c=>`<option value="yangi" ${c!=='bu'?'selected':''}>🆕 Yangi</option><option value="bu" ${c==='bu'?'selected':''}>♻ B/U (ishlatilgan)</option>`;
function addToCart(p){
  const inCart=cart.find(c=>c.id===p.id);
  const have=inCart?inCart.qty:0;
  if(have+1>p.qty){toast(p.qty?`Omborda faqat ${p.qty} dona bor`:`${p.name}: omborda qolmagan (0 dona) — avval kirim qiling`);return;}
  if(inCart) inCart.qty++; else cart.push({id:p.id,name:p.name,line:p.line,cond:p.cond,qty:1,priceUzs:priceUzs(p),listUzs:priceUzs(p),costUsd:p.costUsd});
  render(); setTimeout(()=>document.getElementById('scanIn')?.focus(),0);
}

/* ---------- O'xshash nom qidiruvi (omborga kirimda tavsiya) ---------- */
// Kirill → lotin, ortiqcha belgilarni olib tashlash, "8gb" → "8 gb", "i5-12450h" → "i5 12450 h"
const CYR={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'j','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'x','ц':'s','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'i','ь':'','э':'e','ю':'yu','я':'ya','ў':'o','қ':'q','ғ':'g','ҳ':'h'};
function nmNorm(s){
  return String(s||'').toLowerCase().replace(/[а-яёўқғҳ]/g,c=>CYR[c]??c).replace(/[ʻʼ'`‘’]/g,'')
    .replace(/([a-z])(\d)/g,'$1 $2').replace(/(\d)([a-z])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim();
}
const nmTok=s=>nmNorm(s).split(' ').filter(Boolean);
// Damerau-Levenshtein (qo'shni harflar almashinuvi ham 1 xato)
function editDist(a,b){
  const m=a.length,n=b.length; if(!m) return n; if(!n) return m;
  const d=Array.from({length:m+1},(_,i)=>{const r=new Array(n+1).fill(0); r[0]=i; return r;}); for(let j=0;j<=n;j++) d[0][j]=j;
  for(let i=1;i<=m;i++) for(let j=1;j<=n;j++){
    const c=a[i-1]===b[j-1]?0:1; d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[m][n];
}
const isNum=t=>/^\d+$/.test(t);
// Bitta so'zning boshqa so'zga yaqinligi: 0..1
function tokSim(q,t){
  if(q===t) return 1;
  if(isNum(q)||isNum(t)) return isNum(q)&&isNum(t)&&q.length>=3&&t.startsWith(q)?0.8:0; // raqamlar (8 / 16 gb, 12450) aniq bo'lishi kerak
  if(q.length>=2&&t.startsWith(q)) return 0.65+0.35*q.length/t.length;               // yozilayotgan so'z boshi
  if(q.length>=4&&t.includes(q)) return 0.7;
  if(q.length<3||t.length<3) return 0;
  const e=editDist(q,t), L=Math.max(q.length,t.length), lim=L<=4?1:L<=8?2:3;
  if(e<=lim) return Math.max(0.5,1-e/L);
  // q — t ning boshlanishi bo'lib, oxirida xato bo'lsa ("asu" ~ "asus", "lenov" ~ "lenovo")
  if(q.length>=4&&t.length>q.length&&editDist(q,t.slice(0,q.length))<=1) return 0.6;
  return 0;
}
const bigr=s=>{const r=new Map(); for(let i=0;i<s.length-1;i++){const k=s.slice(i,i+2); r.set(k,(r.get(k)||0)+1);} return r;};
function dice(a,b){
  if(a.length<2||b.length<2) return a===b?1:0;
  const A=bigr(a),B=bigr(b); let x=0; for(const [k,c] of A) x+=Math.min(c,B.get(k)||0);
  return 2*x/(a.length-1+b.length-1);
}
// Nom o'xshashligi: har bir yozilgan so'z tovar nomidagi eng yaqin so'z bilan solishtiriladi (uzun so'zlar og'irroq)
function nameSim(q,name){
  const Q=nmTok(q), T=nmTok(name); if(!Q.length||!T.length) return 0;
  let w=0,s=0,hit=0;
  for(const qt of Q){
    const wt=isNum(qt)?1.2:Math.min(qt.length,6); let best=0;
    for(const t of T){const v=tokSim(qt,t); if(v>best) best=v; if(best===1) break;}
    w+=wt; s+=wt*best; if(best>=0.5) hit++;
  }
  let sc=s/w;
  if(Q.length>1&&hit<2) sc*=0.6;                                     // ko'p so'zli qidiruvda bitta so'z mos kelishi kam
  sc=Math.max(sc,0.95*dice(Q.join(''),T.join('')));                   // bo'shliqsiz yozilgan nomlar ("asusvivobook")
  const extra=Math.max(0,T.length-Q.length); sc-=Math.min(0.08,extra*0.01); // juda uzun nomlar biroz pastroq
  return Math.max(0,Math.min(1,sc));
}
function similarProducts(q,limit=6,except='',cond=''){
  const v=nmNorm(q); if(v.replace(/ /g,'').length<3) return [];
  return S.products.filter(p=>p.barcode!==except).map(p=>({p,s:nameSim(q,p.name)})).filter(x=>x.s>=0.55)
    .sort((a,b)=>(cond?((b.p.cond||'yangi')===cond)-((a.p.cond||'yangi')===cond):0)||b.s-a.s||(b.p.lastIn||0)-(a.p.lastIn||0)).slice(0,limit);
}
function kSuggBox(){
  const box=document.getElementById('k_sugg'), nm=document.getElementById('k_name'), bar=document.getElementById('k_bar'); if(!box||!nm) return;
  const cur=findByCode(bar?.value);
  if(kSuggOff===nm.value.trim()||(cur&&nmNorm(cur.name)===nmNorm(nm.value))){box.innerHTML='';return;}
  const m=similarProducts(nm.value,6,cur?.barcode,document.getElementById('k_cond')?.value||'');
  if(!m.length){box.innerHTML='';return;}
  box.innerHTML=`<div class="note" style="margin:0;display:grid;gap:6px">
    <div class="row" style="justify-content:space-between;gap:8px"><b>🔎 Omborda shunga o'xshash tovar kiritilgan — eski ma'lumotlar bilan kiritasizmi?</b><button type="button" class="sm" data-ksoff="1" title="Tavsiyani yopish, yangi tovar sifatida kiritish">✕ Yo'q, yangi tovar</button></div>
    ${m.map(({p,s})=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:8px 10px;background:var(--panel)">
      <div style="min-width:0;flex:1"><b>${esc(p.name)}</b>${condTag(p,true)} <span class="small muted">· ${Math.round(s*100)}% o'xshash</span>
        <div class="small muted">${esc(lineNm(p.line||'kompyuter'))} · ${p.qty>0?`omborda <b class="num">${p.qty}</b> dona`:'<span style="color:var(--bad,#e5484d)">tugagan (tarixda)</span>'} · <span class="num">${fmt(priceUzs(p))}</span> so'm${owner()?` · kelish <span class="num">${usd(p.costUsd)}</span>`:''} · oxirgi kirim ${dS(p.lastIn)} · <span class="num">${esc(p.barcode)}</span></div></div>
      <div class="row" style="flex-wrap:nowrap;gap:6px"><button type="button" class="sm pri" data-kuse="${p.id}" title="Shu tovarning o'ziga kirim: shtrix-kod, nom, bo'lim, narxlar eskisidek">Shu tovarga qo'shish</button><button type="button" class="sm" data-kcopy="${p.id}" title="Eski ma'lumotlarni nusxalab, yangi shtrix-kodli alohida tovar">Nusxa — yangi tovar</button></div></div>`).join('')}</div>`;
}
let kSuggOff='';
function kFill(p,same){
  const k_bar=document.getElementById('k_bar'),k_name=document.getElementById('k_name'),k_line=document.getElementById('k_line'),k_cost=document.getElementById('k_cost'),k_sell=document.getElementById('k_sell'),k_hint=document.getElementById('k_hint');
  if(same) k_bar.value=p.barcode; else if(!k_bar.value.trim()||findByCode(k_bar.value)) k_bar.value=genBarcode();
  if(same) k_name.value=p.name;
  if(![...k_line.options].some(o=>o.value===(p.line||'kompyuter'))) k_line.insertAdjacentHTML('beforeend',`<option value="${esc(p.line)}">${esc(lineNm(p.line))}</option>`);
  k_line.value=p.line||'kompyuter';
  if(same){const kc=document.getElementById('k_cond'); if(kc) kc.value=p.cond||'yangi';}
  if(owner()){ if(p.sellUzs&&kCur!=='uzs') setKCur('uzs'); k_cost.value=kCur==='uzs'?Math.round(p.costUsd*S.rate/1000)*1000:p.costUsd; k_sell.value=kCur==='uzs'?priceUzs(p):p.sellUsd; kConv(); }
  else if(!same){ k_sell.value=kCur==='uzs'?priceUzs(p):p.sellUsd; }
  k_hint.textContent=same?(p.qty>0?`Mavjud tovar: omborda ${p.qty} dona — soni qo'shiladi`:`Tugagan tovar qayta kirim qilinadi (avval 0 dona edi) — yana omborda ko'rinadi`)
    :`"${p.name}" ma'lumotlari nusxalandi, yangi shtrix-kod berildi. Nomini o'zgartiring${owner()?'':', kelish narxini kiriting'}.`;
  kSuggOff=k_name.value.trim(); document.getElementById('k_sugg').innerHTML='';
  (same?document.getElementById('k_qty'):k_name).focus(); if(!same) k_name.select();
}

/* ---------- OMBOR ---------- */
let oLine='', oCond='';
function vOmbor(){
  const q=oSearch.toLowerCase();
  const zeroN=S.products.filter(p=>p.qty<=0).length; if(!zeroN) oZero=false;
  const mC=p=>!oCond||(p.cond||'yangi')===oCond;
  const mQ=p=>(!q||p.name.toLowerCase().includes(q)||p.barcode.includes(q))&&mC(p);
  const zeroHit=q&&!oZero?S.products.filter(p=>p.qty<=0&&mQ(p)).length:0;
  const list=S.products.filter(p=>(oZero?p.qty<=0:(p.qty>0||oLow))&&(!oLow||isLow(p))&&mQ(p)).sort((a,b)=>(timeOrder==='desc'?(b.lastIn||0)-(a.lastIn||0):(a.lastIn||0)-(b.lastIn||0)));
  const stockVal=S.products.reduce((a,p)=>a+p.costUsd*p.qty,0);
  const keys=[...new Set([...lineKeys(),...S.products.map(p=>p.line||'kompyuter')])];
  const inView=p=>(oZero?p.qty<=0:p.qty>0)&&mC(p);
  const secs=keys.map(k=>{const P=S.products.filter(p=>(p.line||'kompyuter')===k&&inView(p)); return {k,t:lineNm(k),n:P.length,q:P.reduce((a,p)=>a+p.qty,0),low:P.filter(isLow).length,val:P.reduce((a,p)=>a+p.costUsd*p.qty,0)};}).filter(x=>x.n||x.k!=='servis');
  if(oLine&&!secs.some(x=>x.k===oLine)) oLine='';
  const shown=secs.filter(x=>(!oLine||x.k===oLine)&&(oLine||list.some(p=>(p.line||'kompyuter')===x.k)));
  return `${canStock()?`<section class="panel"><h2>Kirim qilish</h2>
    <form id="kirimF" class="form">
      <label>Shtrix-kod<span class="row" style="flex-wrap:nowrap"><input id="k_bar" required inputmode="numeric" placeholder="Skanerlang"><button type="button" class="sm" data-cam="k_bar" title="Kamera bilan skanerlash">📷</button><button type="button" class="sm" id="genBar" title="Shtrix-kodi yo'q tovar uchun">Yaratish</button></span></label>
      <label class="full">Nomi<input id="k_name" required autocomplete="off" placeholder="Masalan: SSD Samsung 870 EVO 500GB"></label>
      <div class="full" id="k_sugg"></div>
      <label>Bo'lim (etiketka uchun)<span class="row" style="flex-wrap:nowrap"><select id="k_line" style="flex:1">${lineOptions(oLine||'kompyuter')}</select>${lineAddBtn('k_line')}</span></label>
      <label>Holati<select id="k_cond">${condOpts(oCond)}</select></label>
      <label>Soni<input id="k_qty" type="number" min="1" value="1" required></label>
      <label>Narx valyutasi<select id="k_cur"><option value="usd" ${kCur==='usd'?'selected':''}>Dollarda ($)</option><option value="uzs" ${kCur==='uzs'?'selected':''}>So'mda</option></select></label>
      <label><span id="k_costL">Kelish narxi (${kSym()})</span><input id="k_cost" type="number" step="any" min="0" ${owner()?'required':'placeholder="Mavjud tovarda bo\'sh qoldiring"'}></label>
      <label><span id="k_sellL">Sotish narxi (${kSym()})</span><input id="k_sell" type="number" step="any" min="0" ${owner()?'required':'placeholder="Mavjud tovarda bo\'sh qoldiring"'}><span class="small muted" id="k_conv"></span></label>
      <div class="full row"><button class="pri">Omborga qo'shish</button><span class="small muted" id="k_hint">${owner()?"Bor shtrix-kod kiritilsa, soni qo'shiladi va narx yangilanadi.":"Bor tovar skanerlansa, faqat soni qo'shiladi; narxni bo'sh qoldirsangiz eski narx qoladi. Yangi tovarga ikkala narx shart."}</span></div>
    </form></section>`:''}
  <section class="panel">
    <div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Tovarlar qoldig'i</h2>
    ${owner()?`<span class="chip">Ombor qiymati: <span class="num">${usd(stockVal)}</span></span>`:''}</div>
    <div class="row" style="flex-wrap:nowrap;gap:6px;margin-bottom:12px"><input id="oSearch" placeholder="Qidirish: nomi yoki shtrix-kod" value="${esc(oSearch)}" style="flex:1;min-width:0">${(()=>{const n=S.products.filter(isLow).length;return n||oLow?`<button type="button" class="sm ${oLow?'pri':''}" data-olow="1" title="Buyurtma qilish kerak bo'lgan tovarlar">⚠ Kam qolgan (${n})</button>`:'';})()}${zeroN?`<button type="button" class="sm ${oZero?'pri':''}" data-ozero="1" title="Qoldig'i 0 bo'lgan tovarlar: ro'yxatda ko'rinmaydi, lekin o'chirilmagan — kirim qilinsa yana chiqadi">🗄 Tugaganlar (${zeroN})</button>`:''}</div>
    ${(()=>{const cnt=c=>S.products.filter(p=>(oZero?p.qty<=0:p.qty>0)&&(p.cond||'yangi')===c).length;
      return `<div class="row" style="gap:6px;margin:-4px 0 12px;flex-wrap:wrap"><span class="small muted">Holati:</span>${[['','Hammasi'],['yangi','🆕 Yangi ('+cnt('yangi')+')'],['bu','♻ B/U ('+cnt('bu')+')']].map(([k,t])=>`<button type="button" class="sm ${oCond===k?'pri':''}" data-ocond="${k}">${t}</button>`).join('')}</div>`;})()}
    ${oZero?`<p class="small muted" style="margin:-4px 0 10px">Tugagan tovarlar tarixi: hammasi saqlanadi. Kirimda o'xshash nom yozilsa, shu yerdan tavsiya qilinadi; kirim qilinsa yana omborda ko'rinadi.</p>`:zeroHit?`<p class="small muted" style="margin:-4px 0 10px">Yana ${zeroHit} ta tugagan tovar mos keldi — "🗄 Tugaganlar" tugmasida.</p>`:''}
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">
      ${[{k:'',t:oZero?'Tugaganlar — hammasi':'Hammasi',n:S.products.filter(inView).length,q:S.products.reduce((a,p)=>a+p.qty,0),low:S.products.filter(isLow).length,val:stockVal},...secs].map(x=>`<button type="button" data-oline="${esc(x.k)}" style="text-align:left;display:block;height:auto;white-space:normal;padding:10px 12px;border-radius:12px;border:${oLine===x.k?'2px solid var(--accent)':'1px solid var(--line)'};background:${oLine===x.k?'var(--accent-soft)':'var(--panel)'}">
        <div style="font-weight:700">${x.k?'📦 ':''}${esc(x.t)}</div>
        <div class="small muted" style="margin-top:4px">${x.n} xil · <span class="num">${x.q}</span> dona${x.low?` · <span style="color:var(--warn)">⚠ ${x.low}</span>`:''}</div>
        ${owner()?`<div class="small num" style="margin-top:2px">${usd(x.val)}</div>`:''}</button>`).join('')}
    </div>
  </section>
  ${shown.map(x=>{const L=list.filter(p=>(p.line||'kompyuter')===x.k);
    return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:8px;gap:8px"><h2 style="margin:0">📦 ${esc(x.t)}</h2><span class="small muted">${L.length} xil · <span class="num">${L.reduce((a,p)=>a+p.qty,0)}</span> dona${owner()?` · <span class="num">${usd(L.reduce((a,p)=>a+p.costUsd*p.qty,0))}</span>`:''}</span></div>
    <div class="tbl"><table><thead><tr><th>Kirim vaqti</th><th>Nomi</th><th>Shtrix-kod</th><th class="r">Soni</th>${owner()?'<th class="r">Kelish $</th><th class="r">Sotish $</th>':''}<th class="r">Narxi (so'm)</th><th></th></tr></thead><tbody>
    ${L.map(p=>`<tr data-ts="${p.lastIn||0}"><td class="num small" style="white-space:nowrap">${dS(p.lastIn)}<br><span class="muted">${tS(p.lastIn)}</span></td><td>${p.photo?'<span title="Rasmi bor">🖼 </span>':''}${p.videos?.length?'<span title="Videosi bor">🎬 </span>':''}${esc(p.name)}${condTag(p)}<div>${p.warranty&&+p.warranty.n?`<span class="chip" style="font-size:11px;padding:1px 8px;margin:3px 0 0 0">🛡 ${esc(warText(p.warranty.n,p.warranty.u))}</span>`:''}</div></td><td class="num small">${esc(p.barcode)}</td>
    <td class="r">${isLow(p)||p.qty===0?`<span class="chip ${p.qty?'warn':'bad'} num" title="${isLow(p)?'Kam qoldi — buyurtma qilish kerak':''}">${p.qty}</span>`:`<span class="num">${p.qty}</span>`}</td>
    ${owner()?`<td class="r num">${usd(p.costUsd)}</td><td class="r num">${p.sellUzs?`<span title="So'mda qat'iy narx — kurs o'zgarsa ham o'zgarmaydi">${fmt(p.sellUzs)} so'm</span>`:usd(p.sellUsd)}</td>`:''}
    <td class="r num">${fmt(priceUzs(p))}<div class="small muted">${usd(usdP(p))}</div></td><td><div class="row" style="flex-wrap:nowrap">${owner()?`<button class="sm" data-pedit="${p.id}" title="Barcha parametrlarni o'zgartirish">✎</button>`:''}${canStock()?`<button class="sm" data-pextra="${p.id}" title="Rasm va videolar, Telegram/Instagram post, kafolat, kam qoldiq chegarasi">🖼 Rasm/Video</button>`:''}<button class="sm" data-label="${p.id}">Etiketka</button><button class="sm" data-stk="p${p.id}">Yopishtirgich</button></div></td></tr>`).join('')}
    </tbody></table></div></section>`;}).join('')||`<section class="panel"><p class="muted" style="margin:0">${q||oLow?'Hech narsa topilmadi':'Bu bo\'limda tovar yo\'q'}</p></section>`}
  ${owner()?'':`<section class="panel"><div class="lock" style="margin:0">${canStock()?'Kelish narxlari faqat rahbarga ko\'rinadi.':'Kelish narxi va kirim faqat rahbar rejimida ko\'rinadi.'}</div></section>`}
  ${canCancel()?movesPanel():''}`;
}
const MV_N={kirim:'Kirim',sotuv:'Sotuv (chiqim)',tuzatish:'Tuzatish'};
let mvFilter='hammasi';
function movesPanel(){
  const pn=id=>S.products.find(p=>p.id===id)?.name||'(o\'chirilgan tovar)';
  let list=S.moves||[]; if(mvFilter!=='hammasi') list=list.filter(m=>m.reason===mvFilter);
  return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Kirim-chiqim tarixi</h2>
    <select id="mvFilter" style="width:auto">${[['hammasi','Hammasi'],['kirim','Kirim'],['sotuv','Sotuv (chiqim)'],['tuzatish','Tuzatish']].map(([k,n])=>`<option value="${k}" ${k===mvFilter?'selected':''}>${n}</option>`).join('')}</select></div>
  <div class="tbl"><table><thead><tr><th>Vaqt</th><th>Tovar</th><th>Turi</th><th class="r">Soni</th><th>Kim</th><th></th></tr></thead><tbody>
  ${list.slice(0,200).map(m=>`<tr data-ts="${m.ts||0}"><td class="num small">${dts(m.ts)}</td><td>${esc(pn(m.productId))}${m.ref?`<div class="small muted">${esc(m.ref)}</div>`:''}</td><td>${MV_N[m.reason]||esc(m.reason)}</td>
    <td class="r num"><b style="color:${m.delta>0?'var(--ok,#2bb673)':'var(--bad,#e5484d)'}">${m.delta>0?'+':''}${m.delta}</b></td><td class="small">${esc(uName(m.userId))}</td>
    <td><div class="row" style="flex-wrap:nowrap">${m.reason==='sotuv'||m.reason==='vazvrat'||!owner()?'':`<button class="sm" data-mvedit="${m.id}" title="Sonini o'zgartirish">✎</button>`}${m.reason==='sotuv'||m.reason==='vazvrat'?'':cxBtn('kirim',m.id,pn(m.productId)+' · '+(m.delta>0?'+':'')+m.delta+' dona','↩')}</div></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Hali harakat yo\'q</td></tr>'}
  </tbody></table></div><p class="small muted" style="margin:6px 0 0">Kirim yoki tuzatish sonini o'zgartirsangiz, ombordagi qoldiq farq qadar o'zgaradi. Sotuvni "Sotuv" bo'limidagi ✎ tugmasi bilan tahrirlang.</p></section>`;
}
function productEditModal(id){
  const p=id?S.products.find(x=>x.id===id):{name:'',barcode:genBarcode(),line:'kompyuter',qty:0,costUsd:0,sellUsd:0,sellUzs:null};
  const cur=p.sellUzs?'uzs':'usd';
  modal(`<h3>${id?'Tovarni tahrirlash':'Yangi tovar'}</h3><form id="peditF" data-p="${id||''}" style="display:grid;gap:10px">
    <label>Nomi / parametrlari<textarea id="pe_name" rows="3" required>${esc(p.name)}</textarea></label>
    <label>Shtrix-kod<span class="row" style="flex-wrap:nowrap"><input id="pe_bar" required value="${esc(p.barcode)}" class="num"><button type="button" class="sm" data-cam="pe_bar">📷</button><button type="button" class="sm" data-genbar="pe_bar">Yangi</button></span></label>
    <div class="row" style="flex-wrap:nowrap;gap:10px"><label style="flex:1">Bo'lim<span class="row" style="flex-wrap:nowrap"><select id="pe_line" style="flex:1">${lineOptions(p.line||'kompyuter')}</select>${lineAddBtn('pe_line')}</span></label>
    <label style="flex:1">Omborda (dona)<input id="pe_qty" type="number" min="0" step="1" value="${p.qty}" class="num"></label></div>
    <label>Holati<select id="pe_cond">${condOpts(p.cond)}</select></label>
    <label>Kelish narxi (1 dona)<span class="row" style="flex-wrap:nowrap"><input id="pe_cost" type="number" min="0" step="any" value="${p.costUsd}" class="num" style="flex:1"><select id="pe_ccur" style="width:auto"><option value="usd" selected>$</option><option value="uzs">so'm</option></select></span></label>
    <label>Sotish narxi (1 dona)<span class="row" style="flex-wrap:nowrap"><input id="pe_sell" type="number" min="0" step="any" value="${cur==='uzs'?p.sellUzs:p.sellUsd}" class="num" style="flex:1"><select id="pe_scur" style="width:auto"><option value="usd" ${cur==='usd'?'selected':''}>$ (kurs bo'yicha)</option><option value="uzs" ${cur==='uzs'?'selected':''}>so'm (qat'iy)</option></select></span></label>
    <p class="small muted" style="margin:0" id="pe_hint">Kurs: 1$ = ${fmt(S.rate)} so'm. Soni o'zgarsa, ombor tarixiga "Tuzatish" bo'lib yoziladi.</p>
    <div class="row" style="justify-content:space-between">${id?`<button type="button" class="ghost" data-pdel="${id}" style="color:var(--bad,#e5484d)">Tovarni o'chirish</button>`:'<span></span>'}<span class="row"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></span></div></form>`);
}
function saleEditModal(id){
  const sl=[...S.sales, ...Object.values(extraSales).flat()].find(x=>x.id===id); if(!sl) return;
  const pad=n=>String(n).padStart(2,'0');
  modal(`<h3>Sotuv №${sl.no||''}ni tahrirlash</h3>
    <form id="seditF" data-s="${sl.id}" style="display:grid;gap:10px">
      <div class="row" style="flex-wrap:nowrap;gap:10px"><label style="flex:1">Sana<input id="se_d" type="date" value="${ymdUz(sl.ts)}"></label><label style="flex:1">Vaqt<input id="se_t" type="time" step="1" value="${tS(sl.ts)}"></label></div>
      <label>To'lov turi<select id="se_pay" ${sl.pay==='nasiya'?'disabled':''}>${['naqd','karta','otkazma'].concat(sl.pay==='nasiya'?['nasiya']:[]).map(k=>`<option value="${k}" ${k===sl.pay?'selected':''}>${PAYN[k]}</option>`).join('')}</select></label>
      <div class="row" style="justify-content:flex-end"><button class="pri">Sana / to'lovni saqlash</button></div></form>
    <hr>
    ${sl.items.map(i=>`<form class="sitemF" data-i="${i.id}" style="display:grid;gap:6px;margin-bottom:10px">
      <b class="small">${esc(i.name)}</b>
      <div class="row" style="flex-wrap:nowrap;gap:8px"><label style="flex:1">Soni<input name="q" type="number" min="1" step="1" value="${i.qty}" class="num"></label>
      <label style="flex:2">Narxi (1 dona, so'm)<input name="p" type="number" min="0" step="any" value="${i.priceUzs}" class="num"></label>
      <button class="sm pri" style="align-self:end">Saqlash</button></div></form>`).join('')}
    <p class="small muted" style="margin:0">Soni o'zgarsa ombordagi qoldiq ham o'zgaradi. Nasiyali sotuvda mijoz qarzi ham yangilanadi.</p>
    <div class="row" style="justify-content:space-between;margin-top:8px"><button type="button" class="ghost" data-sdel="${sl.id}" style="color:var(--bad,#e5484d)">Sotuvni bekor qilish</button><button type="button" data-close>Yopish</button></div>`);
}

/* ---------- USTAXONA ---------- */
/* Servisda turgan muddatiga qarab qizarish: 1 kun — sariq, 3 kun — to'q sariq, 5 kun — qizil, 8+ kun — qizil miltillaydi */
function repAge(r){
  if(r.status==='berildi'||!r.ts) return {cls:'',d:0,txt:''};
  const h=(Date.now()-r.ts)/36e5, d=Math.floor(h/24);
  const txt=d>=1?`${d} kun`:`${Math.floor(h)} soat`;
  const cls=d>=8?'age4':d>=5?'age3':d>=3?'age2':d>=1?'age1':'';
  return {cls,d,txt};
}
function ageBanner(){
  const act=S.repairs.filter(r=>r.status!=='berildi'), old=act.filter(r=>repAge(r).d>=5), mid=act.filter(r=>{const d=repAge(r).d;return d>=3&&d<5;});
  const wait=act.filter(r=>r.status==='qabul'&&r.ts&&Date.now()-r.ts>36e5*2);
  if(!old.length&&!mid.length&&!wait.length) return '';
  const lst=a=>a.sort((x,y)=>x.ts-y.ts).slice(0,12).map(r=>`<b>№${tn(r.talon)}</b> (${repAge(r).txt})`).join(', ')+(a.length>12?` … yana ${a.length-12} ta`:'');
  return `<section class="panel agepanel"><h2>⚠️ Ustaxona nazorati</h2>
    ${old.length?`<p style="margin:0 0 6px"><span class="chip bad">${old.length} ta</span> 5 kundan ortiq turibdi: ${lst(old)}</p>`:''}
    ${mid.length?`<p style="margin:0 0 6px"><span class="chip warn">${mid.length} ta</span> 3–4 kundan beri: ${lst(mid)}</p>`:''}
    ${wait.length?`<p style="margin:0"><span class="chip warn">${wait.length} ta</span> hali diagnostika boshlanmagan (2 soatdan ortiq "Qabul qilindi"da): ${lst(wait)}</p>`:''}
  </section>`;
}
function vUstaxona(){
  topUpTalons();
  const q=rSearch.toLowerCase().replace(/^t(?=\d)/,'');
  let list=S.repairs.slice().sort((a,b)=>b.talon-a.talon);
  if(rFilter==='aktiv') list=list.filter(r=>r.status!=='berildi');
  else if(rFilter!=='hammasi') list=list.filter(r=>r.status===rFilter);
  if(q) list=list.filter(r=>tn(r.talon).includes(q)||r.phone.includes(q)||(r.phone2||'').includes(q)||(r.phoneOld||'').includes(q)||r.name.toLowerCase().includes(q)||(r.model||'').toLowerCase().includes(q));
  return `<section class="panel"><h2>Qurilma qabul qilish · keyingi talon <span class="talonno">№${tn(nextTalonNo())}</span></h2>
    <form id="qabulF" class="form">
      <label>Telefon raqami<input id="r_phone" required inputmode="tel" placeholder="+998 90 123 45 67" list="phones"></label>
      <datalist id="phones">${S.clients.map(c=>`<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
      <label>Mijoz ismi<input id="r_name" required></label>
      <label>Qo'shimcha raqam (ixtiyoriy)<input id="r_phone2" inputmode="tel" placeholder="+998 __ ___ __ __"></label>
      <label>Qurilma<select id="r_dev"><option>Noutbuk</option><option>Kompyuter (sistema blok)</option><option>Monoblok</option><option>Printer</option><option>Monitor</option><option>Boshqa</option></select></label>
      <label>Modeli<input id="r_model" placeholder="Acer Aspire 5"></label>
      <label>Seriya raqami<input id="r_serial"></label>
      <label>Komplekt<input id="r_acc" placeholder="Zaryadka, sumka…"></label>
      <label class="full">Nosozlik sababi<textarea id="r_prob" required placeholder="Mijoz aytgan muammo"></textarea></label>
      <label>Taxminiy narx (so'm)<input id="r_fee" type="number" min="0" step="any"></label>
      <label>Usta<select id="r_master">${S.users.filter(u=>(isUsta(u)||u.role==='owner')&&u.active).map(u=>`<option value="${u.id}" ${u.id===S.cur?'selected':''}>${esc(u.name)}${u.role==='owner'?' (o\'zim)':''}</option>`).join('')}</select></label>
      <div class="full row"><button class="pri">Qabul qilish va talon chiqarish</button></div>
    </form></section>
  ${ageBanner()}
  <section class="panel">
    <div class="row" style="margin-bottom:10px">
      <select id="rFilter" style="width:auto"><option value="hammasi" ${rFilter==='hammasi'?'selected':''}>Hammasi</option><option value="aktiv" ${rFilter==='aktiv'?'selected':''}>Faol (topshirilmagan)</option>${STATUSES.map(s=>`<option value="${s[0]}" ${rFilter===s[0]?'selected':''}>${s[1]}</option>`).join('')}</select>
      <input id="rSearch" placeholder="Talon №, telefon, ism…" value="${esc(rSearch)}" style="flex:1;min-width:160px">
    </div>
    ${(()=>{const act=list.filter(r=>r.status!=='berildi'), done=list.filter(r=>r.status==='berildi');
      const head='<div class="tbl"><table><thead><tr><th>Talon</th><th>Mijoz</th><th>Qurilma / muammo</th><th>Holati</th><th class="r">Narx</th><th></th></tr></thead><tbody>';
      const showAct=rFilter!=='berildi', showDone=rFilter==='hammasi'||rFilter==='berildi';
      let h='';
      if(showAct) h+=`<h3 class="rsec">🔧 Ustaxonada <span class="chip">${act.length} ta</span></h3>${head}${act.map(repRow).join('')||'<tr><td colspan="6" class="muted">Ustaxonada qurilma yo\'q</td></tr>'}</tbody></table></div>`;
      if(showDone){const open=rDoneOpen||rFilter==='berildi'||!!q, lim=open?done:done.slice(0,100);
        h+=`<details class="rdone" ${open?'open':''}><summary><h3 class="rsec">✅ Topshirilganlar <span class="chip">${done.length} ta</span></h3></summary>${head}${lim.map(repRow).join('')||'<tr><td colspan="6" class="muted">Topilmadi</td></tr>'}</tbody></table></div>${lim.length<done.length?`<p class="small muted">Oxirgi 100 tasi ko\'rsatildi — eskisini qidiruvdan toping</p>`:''}</details>`;}
      return h;})()}
  </section>`;
}
function repRow(r){const ag=repAge(r), dn=r.status==='berildi';return `<tr data-ts="${r.ts||0}" class="${dn?'rdonerow':ag.cls}" title="${ag.cls?'Servisda '+ag.txt:''}"><td class="talonno">№${tn(r.talon)}<div class="small muted num">${dS(r.ts)}<br>${tS(r.ts)}</div>${dn&&r.doneTs?`<div class="small num" style="color:var(--ok,#2bb673)">✅ ${dS(r.doneTs)}</div>`:''}${ag.cls?`<div class="agebadge">⏱ ${ag.txt}</div>`:''}</td>
      <td>${esc(r.name)}<div class="small muted num">${esc(r.phone)}</div>${r.phone2?`<div class="small muted num">2: ${esc(r.phone2)}</div>`:''}${r.phoneOld?`<div class="small muted num" title="Avvalgi (o'zgartirilgan) raqam"><s>${esc(r.phoneOld)}</s> eski</div>`:''}</td>
      <td>${esc(r.device)}${r.model?' · '+esc(r.model):''}<div class="small muted">${esc(r.problem)}</div><div class="small muted">Usta: ${esc(uName(r.masterId))}</div></td>
      <td><select data-st="${r.talon}" style="width:auto;padding:4px 8px" aria-label="Holati">${STATUSES.map(s=>`<option value="${s[0]}" ${s[0]===r.status?'selected':''}>${s[1]}</option>`).join('')}</select>
        <div style="margin-top:4px"><span class="status s-${r.status}">${stName(r.status)}</span></div>${r.pickupTs&&r.status==='tayyor'?`<div class="chip ok" style="margin-top:4px;font-size:12px" title="Mijoz botda bosgan vaqt: ${dts(r.pickupTs)}">🚗 Mijoz olib ketishga keladi</div>`:''}${r.refusedTs?`<div class="chip bad" style="margin-top:4px;font-size:12px" title="Belgilangan: ${dts(r.refusedTs)}">🚫 Mijoz tuzatmoqchi emas</div>`:''}</td>
      <td class="r"><input data-fee="${r.talon}" type="number" step="any" min="0" value="${r.feeUzs||''}" style="width:110px;text-align:right" class="num" aria-label="Narx">${(()=>{const pt=talonParts(r.talon), ws=talonWorkers(r.talon);
        return `${pt?`<div class="small muted num" title="Ombordan shu talonga sotilgan zapchastlar">🧩 +${fmt(pt)}</div><div class="small num"><b>Jami: ${fmt((r.feeUzs||0)+pt)}</b></div>`:''}${ws.length?`<div class="small muted" title="Ish bo'lingan">${ws.map(w=>esc(uName(w.userId).split(' ')[0])+': '+fmt(w.amount)).join('<br>')}</div>`:''}`;})()}</td>
      <td><div class="row" style="flex-wrap:nowrap"><button class="sm" data-talon="${r.talon}">Talon</button><button class="sm" data-redit="${r.talon}">Tahrirlash</button><button class="sm" data-stk="r${r.talon}">Yopishtirgich</button><button class="sm" data-rpart="${r.talon}" title="Ombordan zapchast sotish (shu talonga)">🧩 Zapchast</button>${owner()||r.masterId===S.cur?`<button class="sm" data-rwork="${r.talon}" title="Servis summasini ustalarga bo'lish (KPI)">👥 Ish</button>`:''}</div></td></tr>`;}

function tkAttr(){const w=Math.min(120,Math.max(40,+S.printers.receiptW||80)), z=Math.min(2,Math.max(.6,+S.printers.receiptFont||1)), h=+S.printers.receiptH||0;return `data-w="${w>=70?80:58}" style="width:${w}mm;--tkz:${z}${h?`;min-height:${h}mm`:''}"`;}
/* Chekka qo'shimcha matn (Sozlamalar → Printerlar) */
const ckText=t=>String(t||'').trim()?`<div class="c ckx">${esc(String(t).trim()).replace(/\n/g,'<br>')}</div>`:'';
const botName=()=>String(S.tg?.bot||'').replace(/^@/,'').trim();
function talonBotHtml(r){
  if(S.printers.tkBot===false) return '';
  const b=botName(), ph=lineOf('servis').phone||'';
  if(!b) return ph?`<hr><div class="c">Qurilmangiz holatini bilish uchun qo'ng'iroq qiling: <b>${esc(ph)}</b></div>`:'';
  const url=`https://t.me/${b}?start=t${r.talon}`;
  return `<hr><div class="tkbot"><div class="qr">${qrSvg(url)}</div><div><b>Qurilmangiz holatini Telegram'da biling:</b><br>QR kodni skanerlang yoki <b>@${esc(b)}</b> botiga talon raqamini yozing: <b>${tn(r.talon)}</b><br>Tayyor bo'lganda bot o'zi xabar beradi.${ph?`<br>Tel: ${esc(ph)}`:''}</div></div>`;
}
function ticketHtml(r){
  return `<div class="ticket" ${tkAttr()}>
  <div class="hd"><b>${esc(brandOf('servis'))}</b><br>${esc(S.company.sub)}</div>${ckText(S.printers.ckTop)}<hr>
  <div class="tn"><span>TALON</span><span class="bigno">№${tn(r.talon)}</span></div>
  <div class="kv"><span>${dS(r.ts)}</span><span>${tS(r.ts)}</span></div>
  ${code128Svg('T'+r.talon,30)}<hr>
  <div class="f"><span>Mijoz</span><span>${esc(r.name)}</span><span>Tel</span><span>${esc(r.phone)}</span>${r.phone2?`<span>Tel 2</span><span>${esc(r.phone2)}</span>`:''}
  <span>Qurilma</span><span>${esc(r.device)} ${esc(r.model||'')}</span>${r.serial?`<span>S/N</span><span>${esc(r.serial)}</span>`:''}
  ${r.acc?`<span>Komplekt</span><span>${esc(r.acc)}</span>`:''}<span>Muammo</span><span>${esc(r.problem)}</span>
  ${r.feeUzs?`<span>${talonParts(r.talon)?'Servis':'Narx ~'}</span><span>${fmt(r.feeUzs)} so'm</span>`:''}
  ${talonSales(r.talon).map(s=>s.items.map(i=>`<span>Zapchast</span><span>${esc(i.name)} ×${i.qty} — ${fmt(i.priceUzs*i.qty)}</span>`).join('')).join('')}
  ${talonParts(r.talon)?`<span><b>Jami</b></span><span><b>${fmt((r.feeUzs||0)+talonParts(r.talon))} so'm</b></span>`:''}
  ${r.acceptedBy?`<span>Qabul qildi</span><span>${esc(uName(r.acceptedBy))}</span>`:''}${r.masterId?`<span>Usta</span><span>${esc(uName(r.masterId))}</span>`:''}</div>
  ${talonBotHtml(r)}<hr>${contactsHtml('servis')}<div class="c" style="margin-top:3px">Qurilmani olishda talonni ko'rsating</div>${ckText(S.printers.tkBottom)}</div>`;
}
/* ===== Oflayn rejim: ma'lumotlar keshi + amallar navbati (sotuv, kirim, talon, rasxod) =====
   - Har muvaffaqiyatli yuklashdan keyin ma'lumotlar qurilmaga (IndexedDB) saqlanadi — internetsiz ham dastur ochiladi
   - Amallar har biri o'z kaliti bilan serverdagi offline_apply orqali yoziladi: so'rov qayta ketsa ham bazaga BIR MARTA tushadi
   - Internet yo'q bo'lsa amal navbatga (localStorage) yoziladi, ekranda darhol ko'rinadi va internet kelganda o'zi yuboriladi
   - Talon raqamlari oldindan band qilinadi (reserve_talons) — internetsiz ham talonga haqiqiy raqam chiqadi */
const OPS='compmir_ops', LAST_UID='compmir_last_uid', DEV_KEY='compmir_dev';
function newKey(){try{return crypto.randomUUID();}catch{return Date.now()+'-'+Math.random().toString(36).slice(2);}}
const devId=(()=>{try{let d=localStorage.getItem(DEV_KEY); if(!d){d=newKey(); localStorage.setItem(DEV_KEY,d);} return d;}catch{return '';}})();
let OFF=false, qabulKey=newKey(), qabulBusy=false, obBusy=false;
const opsGet=()=>{try{return JSON.parse(localStorage.getItem(OPS)||'[]');}catch{return [];}};
const opsSet=a=>{try{localStorage.setItem(OPS,JSON.stringify(a));}catch{}};
// Eski talon navbatini (compmir_outbox) yangisiga o'tkazish
(function(){try{const old=JSON.parse(localStorage.getItem('compmir_outbox')||'[]'); if(old.length){const L=opsGet();
  for(const it of old){const id=it.p?.client_key||newKey(); if(!L.some(x=>x.id===id)) L.push({id,kind:'repair',args:it.p,at:new Date(it.ts||Date.now()).toISOString(),uid:null});} opsSet(L);}
  localStorage.removeItem('compmir_outbox');}catch{}})();
const isNetErr=e=>!navigator.onLine||/Failed to fetch|NetworkError|Load failed|network|ERR_|Vaqt tugadi|fetch failed|AuthRetryableFetchError/i.test(String(e?.message||e)+' '+(e?.name||''));
const isAuthErr=e=>/permission denied|JWT|not authorized|Invalid Refresh Token/i.test(String(e?.message||e));
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('Vaqt tugadi')),ms))]);

/* --- IndexedDB: ma'lumotlar nusxasi --- */
const idb=(()=>{let p; return ()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('compmir',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>res(r.result); r.onerror=()=>{p=null;rej(r.error);};}));})();
async function idbSet(k,v){try{const d=await idb(); await new Promise((res,rej)=>{const t=d.transaction('kv','readwrite'); t.objectStore('kv').put(v,k); t.oncomplete=res; t.onerror=()=>rej(t.error);});}catch{}}
async function idbGet(k){try{const d=await idb(); return await new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k); q.onsuccess=()=>res(q.result); q.onerror=()=>rej(q.error);});}catch{return null;}}
let cacheT=null, cacheSnap=null;
function saveCache(){   // refresh() dan keyin, navbatdagi amallar qo'shilishidan OLDIN chaqiriladi
  if(!S?.cur) return; try{localStorage.setItem(LAST_UID,S.cur);}catch{}
  try{cacheSnap=structuredClone(S);}catch{cacheSnap=JSON.parse(JSON.stringify(S));}
  clearTimeout(cacheT); cacheT=setTimeout(()=>{const s=cacheSnap; cacheSnap=null; if(s) idbSet('S:'+s.cur,{S:s,at:Date.now()});},1500);
}

/* --- navbatdagi amalni ekranda darhol ko'rsatish (bazaga yozilguncha) --- */
function applyOp(S,op){
  const a=op.args||{}, ts=Date.parse(op.at)||Date.now(), oid='off:'+op.id, who=op.uid||S.cur;
  if(op.kind==='sale'){
    const items=[]; let total=0;
    for(const it of a.p_items||[]){const p=S.products.find(x=>x.id===it.product_id); if(!p) continue;
      const list=priceUzs(p), pr=it.price!=null?+it.price:list; p.qty-=+it.qty;
      items.push({id:oid+':'+items.length,name:p.name,line:p.line,cond:p.cond,qty:+it.qty,priceUzs:pr,listUzs:list,costUsd:p.costUsd||0,rate:S.rate}); total+=pr*it.qty;}
    S.sales.push({id:oid,no:'Oflayn',ts,enteredTs:ts,userId:who,pay:a.p_pay,totalUzs:total,rate:S.rate,items,offline:true});
    if(a.p_pay==='nasiya') S.cdebts.push({id:oid,ts,saleId:oid,phone:a.p_client||'',name:a.p_client_name||'',amount:total,paid:+a.p_prepaid||0,
      due:a.p_due||ymdUz(ts+(+(S.credit?.days)||30)*864e5),note:a.p_note||'',userId:who,closed:false,offline:true});
  } else if(op.kind==='stock_in'){
    const p=S.products.find(x=>x.barcode===a.p_barcode), q=+a.p_qty||0;
    if(p){p.qty+=q; p.lastIn=ts; if(a.p_line) p.line=a.p_line; if(a.p_cost!=null) p.costUsd=+a.p_cost;
      if(a.p_sell_uzs!=null){p.sellUzs=+a.p_sell_uzs; p.sellUsd=Math.round(a.p_sell_uzs/S.rate*100)/100;} else if(a.p_sell!=null){p.sellUsd=+a.p_sell; p.sellUzs=null;}}
    else S.products.push({id:oid,name:a.p_name,barcode:a.p_barcode,line:a.p_line,cond:a.cond==='bu'?'bu':'yangi',qty:q,
      sellUsd:a.p_sell!=null?+a.p_sell:Math.round((+a.p_sell_uzs||0)/S.rate*100)/100,sellUzs:a.p_sell_uzs!=null?+a.p_sell_uzs:null,
      lastIn:ts,costUsd:+a.p_cost||0,warranty:null,photo:'',photos:[],videos:[],minQty:null,offline:true});
  } else if(op.kind==='repair'){
    const t=+a.talon||-(S.repairs.filter(r=>r.talon<0).length+1);
    if(!S.repairs.some(r=>r.talon===t)) S.repairs.push({talon:t,ts,phone:a.phone,phone2:a.phone2||'',phoneOld:'',name:a.name,device:a.device,model:a.model||'',serial:a.serial||'',
      problem:a.problem,acc:a.accessories||'',status:'qabul',feeUzs:+a.fee_uzs||0,masterId:a.master_id||null,acceptedBy:who,doneTs:null,pickupTs:null,refusedTs:null,offline:true});
    if(a.phone&&!S.clients.some(c=>c.phone===a.phone)) S.clients.push({phone:a.phone,name:a.name,tg:false});
  } else if(op.kind==='expense'){
    S.expenses.push({id:oid,ts,userId:who,cat:a.cat,amountUzs:+a.amount_uzs||0,note:a.note||'',toUser:a.to_user||null,rentId:a.rent_id||null,pay:'naqd',offline:true});
  }
}
function applyPending(S){for(const op of opsGet()) if(!op.err) try{applyOp(S,op);}catch{}}

/* --- talon raqamlari: shu qurilma + xodim uchun oldindan band qilingan --- */
const poolKey=()=>'compmir_talons:'+(S?.cur||'');
const poolGet=()=>{try{return JSON.parse(localStorage.getItem(poolKey())||'[]');}catch{return [];}};
const poolFree=()=>{const used=new Set(opsGet().filter(o=>o.kind==='repair').map(o=>+o.args?.talon)); return poolGet().filter(t=>!used.has(+t));};
async function topUpTalons(force){
  if(OFF||!navigator.onLine||!db||!S?.cur||topUpTalons._b) return; if(!force&&poolFree().length>=3) return;
  topUpTalons._b=true;
  try{const {data,error}=await withTimeout(db.rpc('reserve_talons',{p_n:3,p_device:devId}),15000); if(!error&&Array.isArray(data)) localStorage.setItem(poolKey(),JSON.stringify(data));}
  catch{} finally{topUpTalons._b=false;}
}
const nextTalonNo=()=>poolFree()[0]||S.nextTalon;

/* --- amalni bajarish: internet bo'lsa darhol, bo'lmasa navbatga --- */
async function sendOp(op){const {data,error}=await db.rpc('offline_apply',{p_op:op.id,p_kind:op.kind,p_args:op.args,p_at:op.at}); if(error) throw error; return data;}
async function runOp(kind,args,okMsg){
  const op={id:newKey(),kind,args,at:new Date(nowFix()).toISOString(),uid:S.cur};
  if(!OFF&&navigator.onLine){
    try{const r=await withTimeout(sendOp(op),20000); await refresh().catch(()=>{}); keepScroll(render);
      if(okMsg) toast(typeof okMsg==='function'?okMsg(r):okMsg); return {r,op};}
    catch(e){
      if(isAuthErr(e)){const {data}=await db.auth.refreshSession().catch(()=>({data:{}}));
        if(data?.session){try{const r=await withTimeout(sendOp(op),20000); await refresh().catch(()=>{}); keepScroll(render); if(okMsg) toast(typeof okMsg==='function'?okMsg(r):okMsg); return {r,op};}
          catch(e2){if(!isNetErr(e2)){toast(e2?.message||String(e2)); throw e2;}}}
        else {opsSet([...opsGet(),op]); closeModal(); toast('Sessiya tugadi — qayta kiring (amal saqlandi)'); showLogin('Sessiya tugadi. Qayta kiring — saqlangan amallar keyin o\'zi yuboriladi.'); return {r:null,op,queued:true};}
      } else if(!isNetErr(e)){toast(e?.message||String(e)); if(e&&typeof e==='object') e._shown=true; throw e;}
    }
  }
  opsSet([...opsGet(),op]); try{applyOp(S,op);}catch{} keepScroll(render); netBar();
  toast("📴 Internet yo'q — saqlandi. Internet kelganda o'zi bazaga yoziladi");
  return {r:null,op,queued:true};
}
async function flushOps(){
  if(obBusy||OFF||!navigator.onLine||!db||!S?.cur) return netBar();
  const todo=opsGet().filter(o=>!o.err&&(!o.uid||o.uid===S.cur)); if(!todo.length) return netBar();
  obBusy=true; netBar(); let ok=0, bad=0; const notes=[];
  try{for(const op of todo){
    try{const r=await withTimeout(sendOp(op),25000); opsSet(opsGet().filter(x=>x.id!==op.id)); ok++;
      if(op.kind==='repair'&&r?.talon&&+r.talon!==+op.args?.talon) notes.push(`${esc(op.args?.name||'')} (${esc(op.args?.device||'')}): talon <b>№${tn(r.talon)}</b>${op.args?.talon?` — oldin №${tn(op.args.talon)} deb chiqqan edi`:''}`);}
    catch(e){if(isNetErr(e)||isAuthErr(e)) break; opsSet(opsGet().map(x=>x.id===op.id?{...x,err:e?.message||String(e)}:x)); bad++;}
  }} finally{obBusy=false;}
  if(ok||bad){try{await refresh(); keepScroll(render);}catch{}}
  if(ok) toast(`✅ Internetsiz qilingan ${ok} ta amal bazaga yozildi`);
  if(notes.length&&!document.querySelector('.modal-bg')) modal(`<h3>Talon raqamlari</h3><p class="small muted" style="margin:0">Internetsiz qabul qilingan qurilmalar bazaga yozildi:</p><div class="small" style="display:grid;gap:6px">${notes.map(n=>`<div>${n}</div>`).join('')}</div><div class="row" style="justify-content:flex-end"><button type="button" class="pri" data-close>Tushunarli</button></div>`);
  if(bad) setTimeout(()=>toast(`⚠ ${bad} ta amal yozilmadi — yuqoridagi yozuvni bosing`),2800);
  netBar(); topUpTalons();
}
const opLabel=o=>{const a=o.args||{};
  if(o.kind==='sale'){const n=(a.p_items||[]).reduce((s,i)=>s+(+i.qty||0),0); const nm=(a.p_items||[]).map(i=>S?.products.find(p=>p.id===i.product_id)?.name).filter(Boolean).join(', '); return `Sotuv: ${esc(nm||n+' ta tovar')} (${n} dona, ${esc(PAYN?.[a.p_pay]||a.p_pay)})`;}
  if(o.kind==='stock_in') return `Kirim: ${esc(a.p_name)} +${a.p_qty} dona`;
  if(o.kind==='repair') return `Talon${a.talon?` №${tn(a.talon)}`:''}: ${esc(a.name)} · ${esc(a.device)} ${esc(a.model||'')}`;
  if(o.kind==='expense') return `Rasxod: ${fmt(a.amount_uzs)} so'm · ${esc(CATS[a.cat]||a.cat)}${a.note?' · '+esc(a.note):''}`;
  return esc(o.kind);};
function opsModal(){
  const L=opsGet(); if(!L.length) return toast(OFF||!navigator.onLine?"Internet yo'q — navbatda amal yo'q":"Navbat bo'sh");
  modal(`<h3>Internetsiz qilingan amallar</h3>
  <p class="small muted" style="margin:0">${OFF||!navigator.onLine?"Internet kelganda o'zi bazaga yoziladi.":"Bazaga yuborilmoqda."} Yozilmaganlari (qizil) ni tuzatib, qayta yuboring yoki o'chiring.</p>
  <div style="display:grid;gap:8px">${L.map(o=>`<div style="border:1px solid var(--line);border-radius:10px;padding:9px 11px;${o.err?'border-color:var(--bad);background:var(--bad-soft)':''}">
    <div class="small"><b>${opLabel(o)}</b></div><div class="small muted">${dts(Date.parse(o.at))}${o.uid&&o.uid!==S?.cur?' · '+esc(uName(o.uid)):''}</div>
    ${o.err?`<div class="small" style="color:var(--bad);margin-top:4px">Yozilmadi: ${esc(o.err)}</div><div class="row" style="margin-top:6px;justify-content:flex-end"><button type="button" class="sm" data-opdel="${o.id}">O'chirish</button><button type="button" class="sm pri" data-opretry="${o.id}">Qayta yuborish</button></div>`:''}
  </div>`).join('')}</div>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button></div>`);
}
document.addEventListener('click',(e)=>{const b=e.target.closest?.('[data-opretry],[data-opdel]'); if(!b) return;
  if(b.dataset.opretry){opsSet(opsGet().map(x=>x.id===b.dataset.opretry?{...x,err:undefined}:x)); closeModal(); if(S) {try{applyPending(S);}catch{}} flushOps(); netBar();}
  if(b.dataset.opdel&&confirm("Bu amal bazaga yozilmaydi va o'chiriladi. Davom etasizmi?")){opsSet(opsGet().filter(x=>x.id!==b.dataset.opdel)); closeModal(); netBar();}
});
function netBar(){
  let el=document.getElementById('netbar'); const L=opsGet(), bad=L.filter(o=>o.err).length, n=L.length-bad, off=!navigator.onLine||OFF;
  if(!off&&!n&&!bad){el?.remove();return;}
  if(!el){el=document.createElement('div');el.id='netbar';el.setAttribute('role','button');el.onclick=opsModal;document.body.appendChild(el);}
  el.className=off?'off':n?'sync':'bad';
  el.textContent=off?`📴 Oflayn — ${n?`${n} ta amal kutmoqda`:'dastur ishlayveradi'}${bad?` · ⚠ ${bad} ta yozilmadi`:''}`
    :n?`⏳ ${n} ta amal bazaga yuborilmoqda…${bad?` · ⚠ ${bad} ta yozilmadi`:''}`:`⚠ ${bad} ta amal bazaga yozilmadi — ko'rish uchun bosing`;
}

/* --- internetsiz ochilish va internet qaytganda davom etish --- */
async function offlineEnter(uid){
  uid=uid||(()=>{try{return localStorage.getItem(LAST_UID);}catch{return null;}})(); if(!uid) return false;
  const c=await idbGet('S:'+uid); if(!c?.S) return false;
  S=c.S; S.cur=uid; S.cacheAt=c.at; OFF=true; try{applyPending(S);}catch{}
  Object.assign(CLK,{tz:S.clock?.tz||'Asia/Tashkent',adj:+S.clock?.adj||0,sync:S.clock?.sync!==false});
  applySkin(); document.getElementById('gate').hidden=true;
  if(!location.hash) tab=owner()?'xodimlar':'mening';
  route(); netBar(); toast(`📴 Internet yo'q — ${dts(c.at)} holatidagi ma'lumotlar ko'rsatilmoqda`); return true;
}
async function goOnline(){
  if(!OFF||goOnline._b||!navigator.onLine||!db) return; goOnline._b=true;
  try{
    const {data,error}=await withTimeout(db.auth.getSession(),15000);
    if(!data?.session){ if(error&&isNetErr(error)) return; OFF=false; netBar(); return showLogin("Internet qaytdi. Davom etish uchun qayta kiring — saqlangan amallar o'zi yuboriladi."); }
    await withTimeout(refresh(),30000); keepScroll(render);
  }catch{} finally{goOnline._b=false;}
}
addEventListener('online',()=>{netBar(); if(OFF) goOnline(); else flushOps();}); addEventListener('offline',netBar);
setInterval(()=>{if(OFF) goOnline(); else flushOps();},30000); setTimeout(()=>{netBar();flushOps();},4000);

function showTalon(t){
  const r=S.repairs.find(x=>x.talon===t); if(!r) return;
  modal(`<h3>Talon №${tn(r.talon)}</h3>${ticketHtml(r)}
  <div class="row" style="justify-content:flex-end"><button type="button" data-redit="${r.talon}">Tahrirlash</button><button type="button" data-close>Yopish</button>${printBtn('ticket')}</div>`);
}
function editRepair(t){
  const r=S.repairs.find(x=>x.talon===t); if(!r) return;
  modal(`<h3>Talon №${tn(r.talon)} · tahrirlash</h3><form id="rEditF" class="form" data-t="${r.talon}">
    <label>Telefon raqami<input id="re_phone" required inputmode="tel" value="${esc(r.phone)}" list="phones2"></label>
    <datalist id="phones2">${S.clients.map(c=>`<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
    <label>Qo'shimcha raqam (ixtiyoriy)<input id="re_phone2" inputmode="tel" value="${esc(r.phone2)}" placeholder="+998 __ ___ __ __"></label>
    ${r.phoneOld?`<div class="full small" style="background:var(--sunk);border-radius:8px;padding:8px 10px">Eski raqam: <b class="num">${esc(r.phoneOld)}</b> <button type="button" class="sm" data-rold="${r.talon}">Asosiy raqamga qaytarish</button> <button type="button" class="sm" data-rold2="${r.talon}">Qo'shimcha raqam qilish</button></div>`:''}
    <label>Mijoz ismi<input id="re_name" required value="${esc(r.name)}"></label>
    <label>Qurilma<input id="re_dev" required value="${esc(r.device)}"></label>
    <label>Modeli<input id="re_model" value="${esc(r.model)}"></label>
    <label>Seriya raqami<input id="re_serial" value="${esc(r.serial)}"></label>
    <label>Komplekt<input id="re_acc" value="${esc(r.acc)}"></label>
    <label class="full">Nosozlik sababi<textarea id="re_prob" required>${esc(r.problem)}</textarea></label>
    <div class="full row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div>
  </form>`);
}

/* ---------- MIJOZLAR ---------- */
function vMijozlar(){
  const q=cSearch.toLowerCase();
  const list=S.clients.filter(c=>!q||c.phone.includes(q)||c.name.toLowerCase().includes(q));
  return `<section class="panel"><h2>Mijozlar bazasi <span class="muted small">(${S.clients.length})</span></h2>
  <input id="cSearch" placeholder="Telefon yoki ism" value="${esc(cSearch)}" style="margin-bottom:10px">
  <div class="tbl"><table><thead><tr><th>Ism</th><th>Telefon</th><th class="r">Remontlar</th><th>Oxirgi talon</th>${canCredit()?'<th class="r">Nasiya qarzi</th>':''}</tr></thead><tbody>
  ${list.map(c=>{const rs=S.repairs.filter(r=>r.phone===c.phone);const last=rs[rs.length-1];
    return `<tr><td>${esc(c.name)}</td><td class="num">${esc(c.phone)}</td><td class="r num">${rs.length}</td>
    <td>${last?`<button class="sm" data-talon="${last.talon}">№${tn(last.talon)}</button> <span class="status s-${last.status}">${stName(last.status)}</span>`:'<span class="muted">—</span>'}</td>${canCredit()?(()=>{const o=clientDebt(c.phone);return `<td class="r num">${o?`<b style="color:var(--bad)">${fmt(o)}</b>`:'—'}</td>`;})():''}</tr>`}).join('')}
  </tbody></table></div></section>
  ${owner()?`<section class="panel"><h2>Daftardan mijozlarni ko'chirish</h2><form id="impClF" style="display:grid;gap:10px">
    <label>Har qatorga bitta mijoz: telefon; ism<textarea id="imp_txt" rows="6" placeholder="+998901234567; Akmal&#10;+998935551122; Dilnoza"></textarea></label>
    <div class="row"><button class="pri">Qo'shish</button><span class="small muted">Talon raqamini davom ettirish uchun Sozlamalarda "Keyingi talon raqami"ni qo'ying.</span></div></form></section>`:''}`;
}

/* ---------- HISOBOT ---------- */
/* ---------- KUNLIK SAVDO ANALITIKASI (rahbar) ---------- */
let kaDay='', kaOpen=null;
const KA_COL=['#7c5cff','#00b3a4','#ff7a59','#2f80ed','#e0449c','#f2a20c','#3bb273','#9b51e0'];
function kaStat(d){
  const ss=daySales(d), rr=dayReturns(d), sum=(l,f)=>l.reduce((a,x)=>a+f(x),0);
  const back=sum(rr,r=>r.refund), backCost=sum(rr,r=>r.costUzs);
  const rev=sum(ss,s=>s.totalUzs)-back, prof=sum(ss,saleProfit)-(back-backCost);
  const by={}; const pay={};
  ss.forEach(s=>{const u=(by[s.userId]=by[s.userId]||{id:s.userId,ss:[],rev:0,prof:0,qty:0,back:0,items:{}});
    u.ss.push(s); u.rev+=s.totalUzs; u.prof+=saleProfit(s); s.items.forEach(i=>{u.qty+=i.qty; u.items[i.name]=(u.items[i.name]||0)+i.qty;});
    pay[s.pay]=(pay[s.pay]||0)+s.totalUzs;});
  rr.forEach(r=>{const s=ss.find(x=>x.id===r.saleId)||[...S.sales,...Object.values(extraSales).flat()].find(x=>x.id===r.saleId); const k=s?s.userId:r.userId;
    const u=(by[k]=by[k]||{id:k,ss:[],rev:0,prof:0,qty:0,back:0,items:{}}); u.back+=r.refund; u.rev-=r.refund; u.prof-=(r.refund-r.costUzs);});
  const reps=S.repairs.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs)===d);
  const ub=k=>(by[k]=by[k]||{id:k,ss:[],rev:0,prof:0,qty:0,back:0,items:{}});
  rr.forEach(r=>{const s=[...ss,...S.sales,...Object.values(extraSales).flat()].find(x=>x.id===r.saleId); const u=ub(s?s.userId:r.userId); (u.rr=u.rr||[]).push(r);});
  reps.forEach(r=>{const ws=talonWorkers(r.talon).filter(w=>w.amount>0), fee=+r.feeUzs||0;
    const parts=ws.length?ws.map(w=>({k:w.userId,amount:w.amount,shared:true})):[{k:r.masterId||r.acceptedBy,amount:fee,shared:false}];
    parts.forEach(x=>{if(!x.k) return; const u=ub(x.k); u.rep=(u.rep||0)+x.amount; u.repN=(u.repN||0)+1; (u.reps=u.reps||[]).push({r,amount:x.amount,fee,shared:x.shared});});});
  const hours=Array(24).fill(0); ss.forEach(s=>{const h=+new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Tashkent'}).format(new Date(s.ts)); hours[h]+=s.totalUzs;});
  const top={}; ss.forEach(s=>s.items.forEach(i=>{const t=(top[i.name]=top[i.name]||{name:i.name,qty:0,sum:0}); t.qty+=i.qty; t.sum+=i.qty*i.priceUzs;}));
  return {d,ss,rr,rev,prof,back,cnt:ss.length,avg:ss.length?Math.round(sum(ss,s=>s.totalUzs)/ss.length):0,by,pay,hours,reps,top:Object.values(top).sort((a,b)=>b.sum-a.sum).slice(0,5)};
}
function kaDelta(a,b){ if(!b) return a?'<span class="ka-up">yangi</span>':''; const p=Math.round((a-b)/Math.abs(b)*100); return p===0?'<span class="ka-eq">±0%</span>':`<span class="${p>0?'ka-up':'ka-down'}">${p>0?'▲':'▼'} ${Math.abs(p)}%</span>`; }
function kaInit(n){return String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase();}
function kaAtt(uid){const a=(S.att||[]).find(x=>x.day===(kaDay||today())&&x.user_id===uid); if(!a) return '';
  const hm=t=>t?new Date(t).toLocaleTimeString('ru-RU',{timeZone:'Asia/Tashkent',hour:'2-digit',minute:'2-digit'}):'';
  return a.off?'<span title="Davomat">🏖 bugun yo\'q</span>':`<span title="Davomat: kelgan–ketgan vaqti">🕘 ${hm(a.came_at)||'?'}–${hm(a.left_at)||'…'}</span>`;}
function kaDetail(b){
  const nm=t=>esc(String(t).split('|')[0].trim());
  const sales=b.ss.slice().sort((a,c)=>c.ts-a.ts).map(s=>{const r=s.talon?S.repairs.find(x=>x.talon===s.talon):null;
    return `<div class="ka-it"><span class="num">${tS(s.ts).slice(0,5)}</span><span class="ka-what">${s.items.map(it=>`${nm(it.name)}${it.qty>1?' ×'+it.qty:''} <i class="num">${fmt(it.priceUzs*it.qty)}</i>`).join('<br>')}</span><b class="num">${fmt(s.totalUzs)}</b>
      <em>${s.no?'Chek №'+s.no+' · ':''}${PAYN[s.pay]||s.pay}${r?` · 🧩 zapchast → talon №${tn(r.talon)} · ${esc(r.name||'')}`:''}</em></div>`;}).join('');
  const reps=(b.reps||[]).slice().sort((a,c)=>c.r.doneTs-a.r.doneTs).map(x=>{const r=x.r;
    return `<div class="ka-it ka-rep"><span class="num">№${tn(r.talon)}</span><span class="ka-what"><b>${esc(r.name||'Mijoz')}</b>${r.phone?` <span class="num muted">${esc(r.phone)}</span>`:''}<br>${esc(r.device||'')}${r.model?' · '+esc(r.model):''}${r.problem?`<br><span class="muted">🔧 ${esc(r.problem)}</span>`:''}</span><b class="num">${fmt(x.amount)}</b>
      <em>Topshirildi ${tS(r.doneTs).slice(0,5)} · qabul ${dS(r.ts)}${x.shared?` · ish bo'lingan, jami ${fmt(x.fee)}`:''}${talonParts(r.talon)?` · zapchast ${fmt(talonParts(r.talon))}`:''}${x.amount?'':' · narx yozilmagan'}</em></div>`;}).join('');
  const back=(b.rr||[]).map(r=>`<div class="ka-it"><span class="num">${tS(r.ts).slice(0,5)}</span><span class="ka-what">↩ ${nm(r.name||'')}${r.qty>1?' ×'+r.qty:''}${r.reason?` <span class="muted">(${esc(r.reason)})</span>`:''}</span><b class="num" style="color:var(--bad)">−${fmt(r.refund)}</b></div>`).join('');
  if(!sales&&!reps&&!back) return '<div class="ka-list"><div class="muted small">Bu kun yozuv yo\'q</div></div>';
  return `<div class="ka-list">${sales?`<div class="ka-sec">🛒 Sotuvlar · ${b.ss.length} ta · ${fmt(b.ss.reduce((a,s)=>a+s.totalUzs,0))}</div>${sales}`:''}
    ${reps?`<div class="ka-sec">🔧 Servis ishlari · ${b.reps.length} ta · ${fmt(b.rep||0)}</div>${reps}`:''}
    ${back?`<div class="ka-sec">↩ Vazvratlar · −${fmt(b.back)}</div>${back}`:''}</div>`;
}
function vKunlik(){
  const d=kaDay||today(), y=ymdUz(new Date(d+'T12:00:00').getTime()-864e5), T=kaStat(d), Y=kaStat(y);
  const staff=S.users.filter(u=>u.active!==false), ids=new Set([...staff.map(u=>u.id),...Object.keys(T.by)]);
  const rows=[...ids].map((id,i)=>{const u=S.users.find(x=>x.id===id)||{name:'—',role:''}; const b=T.by[id]||{ss:[],rev:0,prof:0,qty:0,back:0,items:{}}; const yb=Y.by[id];
    return {id,u,b,yrev:yb?yb.rev+(yb.rep||0):0,col:KA_COL[(S.users.findIndex(x=>x.id===id)+8)%8]};}).sort((a,b)=>(b.b.rev+(b.b.rep||0))-(a.b.rev+(a.b.rep||0))||a.u.name.localeCompare(b.u.name));
  const maxRev=Math.max(1,...rows.map(r=>r.b.rev)), totRev=Math.max(1,T.rev);
  const hs=T.hours.slice(8,22), hmx=Math.max(1,...hs), nowH=+new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Tashkent'}).format(new Date());
  const payTot=Math.max(1,Object.values(T.pay).reduce((a,v)=>a+v,0)), PC={naqd:'#3bb273',karta:'#2f80ed',otkazma:'#9b51e0',nasiya:'#ff7a59'};
  const medal=i=>['🥇','🥈','🥉'][i]||'';
  const dl=new Date(d+'T12:00:00'); const WD=['Yakshanba','Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba'][dl.getDay()];
  return `<section class="ka">
  <div class="ka-hero">
    <div class="ka-glow"></div>
    <div class="ka-top"><div><div class="ka-eyebrow">Kunlik savdo analitikasi</div><div class="ka-date">${WD}, ${d.split('-').reverse().join('.')}${d===today()?' <span class="ka-live">● JONLI</span>':''}${S.abed&&S.abed[d]!=null?` · 🍽 ${S.abed[d]?'abed '+S.abed[d]+' kishi':"abed yo'q"}`:''}</div></div>
      <div class="ka-nav"><button type="button" data-kad="-1" aria-label="Oldingi kun">‹</button><input type="date" id="kaDay" value="${d}" max="${today()}"><button type="button" data-kad="1" aria-label="Keyingi kun" ${d>=today()?'disabled':''}>›</button></div></div>
    <div class="ka-big"><div class="ka-k">Savdo tushumi</div><div class="ka-v num">${fmt(T.rev)} <small>so'm</small></div><div class="ka-cmp">kechagiga nisbatan ${kaDelta(T.rev,Y.rev)}</div></div>
    <div class="ka-kpis">
      <div><span>Foyda</span><b class="num">${fmt(T.prof)}</b>${kaDelta(T.prof,Y.prof)}</div>
      <div><span>Cheklar</span><b class="num">${T.cnt}</b>${kaDelta(T.cnt,Y.cnt)}</div>
      <div><span>O'rtacha chek</span><b class="num">${fmt(T.avg)}</b></div>
      <div><span>Vazvrat</span><b class="num">${T.back?'−'+fmt(T.back):'0'}</b></div></div>
    <div class="ka-hours" title="Soatlar bo'yicha savdo">${hs.map((v,i)=>{const h=i+8;return `<div class="ka-h ${d===today()&&h===nowH?'now':''}" title="${h}:00 — ${fmt(v)} so'm"><i style="height:${v?Math.max(6,v/hmx*100):2}%"></i><em>${h%2===0?h:''}</em></div>`;}).join('')}</div>
    ${T.cnt?`<div class="ka-pay">${Object.entries(T.pay).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<i style="flex:${v};background:${PC[k]||'#888'}" title="${PAYN[k]||k}: ${fmt(v)}"></i>`).join('')}</div>
      <div class="ka-paylg">${Object.entries(T.pay).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span><i style="background:${PC[k]||'#888'}"></i>${PAYN[k]||k} <b class="num">${Math.round(v/payTot*100)}%</b></span>`).join('')}</div>`:''}
  </div>
  <div class="ka-team">
    ${rows.map((r,i)=>{const b=r.b, share=Math.round(Math.max(0,b.rev)/totRev*100), topI=Object.entries(b.items).sort((x,y)=>y[1]-x[1])[0], open=kaOpen===r.id, none=!b.ss.length&&!b.rep&&!b.back;
      return `<div class="ka-card ${none?'none':''} ${open?'open':''}" style="--c:${r.col}">
      <button type="button" class="ka-head" data-kaopen="${r.id}">
        <span class="ka-ava" style="background:conic-gradient(var(--c) ${share*3.6}deg, color-mix(in srgb,var(--c) 18%,transparent) 0)"><span>${esc(kaInit(r.u.name))}</span></span>
        <span class="ka-who"><b>${medal(none?9:i)} ${esc(r.u.name)}</b><small>${esc(ROLES[r.u.role]||'')}${share&&!none?` · ${share}% savdo`:''}</small></span>
        <span class="ka-sum"><b class="num">${fmt(b.rev+(b.rep||0))}</b><small>${b.rep&&b.ss.length?`<span class="muted">savdo ${fmt(b.rev)} + servis ${fmt(b.rep)}</span> `:b.rep?'<span class="muted">servis</span> ':''}${kaDelta(b.rev+(b.rep||0),r.yrev)}</small></span></button>
      <div class="ka-bar"><i style="width:${(Math.max(0,b.rev)/maxRev*100).toFixed(1)}%"></i></div>
      <div class="ka-chips">${kaAtt(r.id)}${none?'<span>Bu kun savdo yo\'q</span>':`<span>🧾 ${b.ss.length} chek</span><span>📦 ${b.qty} dona</span><span>💰 ${fmt(b.prof)}</span>${b.rep?`<span>🔧 ${b.repN} ta · ${fmt(b.rep)}</span>`:''}${b.back?`<span class="bad">↩ −${fmt(b.back)}</span>`:''}${topI?`<span title="Eng ko'p sotgani">⭐ ${esc(String(topI[0]).split('|')[0].trim().slice(0,28))}${topI[1]>1?' ×'+topI[1]:''}</span>`:''}`}</div>
      ${open?kaDetail(b):''}
    </div>`;}).join('')}
  </div>
  ${T.top.length?`<div class="ka-topp"><div class="ka-eyebrow" style="color:var(--muted)">Kun yetakchilari</div>${T.top.map((t,i)=>`<div><span class="ka-n">${i+1}</span><span class="ka-tn">${esc(String(t.name).split('|')[0].trim())}</span><span class="num muted">×${t.qty}</span><b class="num">${fmt(t.sum)}</b></div>`).join('')}</div>`:''}
  </section>`;
}

function vHisobot(){
  if(!owner()) return `<section class="panel"><div class="lock">Bu bo'lim faqat rahbar uchun.</div></section>`;
  const days=[...Array(7)].map((_,i)=>{const d=ymdUz(Date.now()-i*86400000);
    const ss=S.sales.filter(s=>dayOf(s.ts)===d), rr=S.returns.filter(r=>dayOf(r.ts)===d);
    const back=rr.reduce((a,r)=>a+r.refund,0), backCost=rr.reduce((a,r)=>a+r.costUzs,0);
    const rev=ss.reduce((a,s)=>a+s.totalUzs,0)-back, prof=ss.reduce((a,s)=>a+saleProfit(s),0)-(back-backCost);
    const rep=S.repairs.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs)===d).reduce((a,r)=>a+(+r.feeUzs||0),0);
    const exp=S.mods.expenses?S.expenses.filter(e=>dayOf(e.ts)===d).reduce((a,e)=>a+e.amountUzs,0):0;
    const vd=(S.vend||[]).filter(v=>dayOf(v.ts)===d).reduce((a,v)=>a+v.amount,0);
    return {d,cnt:ss.length,rev,prof,rep,exp,vd,net:prof+rep+vd-exp};});
  const hasV=days.some(x=>x.vd);
  const t=days[0]; const w=days.reduce((a,x)=>({rev:a.rev+x.rev,prof:a.prof+x.prof,rep:a.rep+x.rep,exp:a.exp+x.exp,net:a.net+x.net}),{rev:0,prof:0,rep:0,exp:0,net:0});
  const max=Math.max(1,...days.map(x=>Math.abs(x.net)));
  return `${vKunlik()}<section class="panel"><h2>Bugun</h2><div class="stats">
    <div class="stat"><div class="k">Savdo tushumi</div><div class="v">${fmt(t.rev)}</div></div>
    <div class="stat"><div class="k">Savdo foydasi</div><div class="v pos">${fmt(t.prof)}</div></div>
    <div class="stat"><div class="k">Remont tushumi</div><div class="v">${fmt(t.rep)}</div></div>
    ${hasV?`<div class="stat"><div class="k">Avtomatlar</div><div class="v">${fmt(t.vd)}</div></div>`:''}
    ${S.mods.expenses?`<div class="stat"><div class="k">Rasxodlar</div><div class="v">−${fmt(t.exp)}</div></div>`:''}
    <div class="stat"><div class="k">Sof foyda</div><div class="v pos">${fmt(t.net)}</div></div></div></section>
  <section class="panel"><h2>Oxirgi 7 kun <span class="muted small">· sof foyda ${fmt(w.net)} so'm</span></h2>
  <div class="tbl"><table><thead><tr><th>Sana</th><th class="r">Sotuvlar</th><th class="r">Tushum</th><th class="r">Savdo foydasi</th><th class="r">Remont</th>${hasV?'<th class="r">Avtomat</th>':''}${S.mods.expenses?'<th class="r">Rasxod</th>':''}<th style="width:28%">Sof foyda</th></tr></thead><tbody>
  ${days.map(x=>`<tr><td class="num">${x.d}</td><td class="r num">${x.cnt}</td><td class="r num">${fmt(x.rev)}</td><td class="r num">${fmt(x.prof)}</td><td class="r num">${fmt(x.rep)}</td>${hasV?`<td class="r num">${fmt(x.vd)}</td>`:''}${S.mods.expenses?`<td class="r num">${fmt(x.exp)}</td>`:''}
  <td><div style="display:flex;align-items:center;gap:8px"><div style="height:10px;border-radius:3px;background:${x.net<0?'var(--bad)':'var(--accent)'};width:${(Math.abs(x.net)/max*100).toFixed(1)}%;min-width:${x.net?2:0}px"></div><span class="num small">${fmt(x.net)}</span></div></td></tr>`).join('')}
  </tbody></table></div><p class="small muted">Savdo foydasi har bir sotuv vaqtidagi dollar kursi bo'yicha hisoblanadi.</p></section>`;
}

/* ---------- SOZLAMALAR ---------- */
function vSozlamalar(){
  return `${owner()?`<section class="panel"><h2>Firma ma'lumotlari</h2><form id="compF" class="form">
    <label>Firma nomi<input id="c_name" required value="${esc(S.company.name)}"></label>
    <label>Qisqa izoh<input id="c_sub" value="${esc(S.company.sub)}"></label>
    ${lineKeys().map(k=>{const c=lineOf(k), cu=!BASE_LINES.includes(k);return `<div class="full" style="display:grid;gap:8px;padding:12px;border:1px dashed var(--line);border-radius:10px">
      <b style="font-size:14px">${esc(LINE_NAMES[k]||lineTitle(k))} <span class="muted small" style="font-weight:400">· ${k==='servis'?'remont talonida chiqadi':'shu bo\'limdagi etiketka va chekda chiqadi'}</span>${cu?` <button type="button" class="sm ghost" data-linedel="${k}" style="color:var(--bad,#e5484d)">Bo'limni o'chirish</button>`:''}</b>
      ${cu?`<div class="form"><label>Bo'lim nomi<input id="c_${k}_title" value="${esc(c.title||'')}"></label></div>`:''}
      <div class="form"><label>Nomi (etiketka va chekda)<input id="c_${k}_brand" value="${esc(c.brand||'')}" placeholder="${esc(S.company.name)}"></label>
      <label>Telefon<input id="c_${k}_phone" value="${esc(c.phone)}" inputmode="tel"></label>
      <label>Telegram<input id="c_${k}_tg" value="${esc(c.telegram)}" placeholder="@kanal"></label>
      <label>Instagram<input id="c_${k}_ig" value="${esc(c.instagram)}" placeholder="@sahifa"></label></div></div>`;}).join('')}
    <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="c_lblprice" ${S.company.labelPrice?'checked':''} style="width:auto"> Etiketkada narx odatda ko'rsatilsin</label>
    <div class="full row"><button class="pri">Saqlash</button></div>
  </form></section>`:''}
  <section class="panel"><h2>Mavzu (rang)</h2><div class="skins">
  ${SKINS.map(([k,n,c])=>`<button class="skin ${S.skin===k?'on':''}" data-skin="${k}"><span class="sw">${c.map(x=>`<i style="background:${x}"></i>`).join('')}</span><span>${n}</span></button>`).join('')}
  </div><p class="small muted">Mavzu shu qurilmada saqlanadi.</p></section>
  <section class="panel"><h2>Dollar kursi va talon</h2>
  ${owner()?`<form id="setF" class="form">
    <label>Bugungi kurs (1$ = so'm)<input id="s_rate" type="number" min="1" value="${S.rate}" class="num"></label>
    <label>Keyingi talon raqami<input id="s_talon" type="number" min="1" value="${S.nextTalon}" class="num"></label>
    <div class="full row"><button class="pri">Saqlash</button><span class="small muted">Talon raqamini daftardagi oxirgi raqamdan keyingisiga qo'ying, keyin avtomatik davom etadi.</span></div>
  </form>`:`<div class="lock">Kurs, talon raqami va PIN faqat rahbar rejimida o'zgartiriladi. Hozirgi kurs: <b class="num">${fmt(S.rate)}</b> so'm.</div>`}
  </section>
  ${owner()?`<section class="panel"><h2>Modullar</h2><div style="display:grid;gap:10px">
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="expenses" ${S.mods.expenses?'checked':''} style="width:auto"> Kunlik rasxodlar</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="salary" ${S.mods.salary?'checked':''} style="width:auto"> Oylik va KPI hisobi</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="debts" ${S.mods.debts!==false?'checked':''} style="width:auto"> Tovar qarzlari</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="returns" ${S.mods.returns!==false?'checked':''} style="width:auto"> Vazvrat (tovarni qaytarish)</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="credit" ${S.mods.credit!==false?'checked':''} style="width:auto"> Nasiya (mijozlar qarzi)</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="stockin" ${S.mods.stockin!==false?'checked':''} style="width:auto"> Xodimlar omborga tovar qo'shishi</label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" data-mod="discount" ${S.mods.discount!==false?'checked':''} style="width:auto"> Narx tushirib berish (chegirma)</label>
    <p class="small muted" style="margin:0">O'chirilgan modul hech kimga, xodimlarga ham ko'rinmaydi. Ma'lumotlar o'chmaydi.</p></div></section>
  <section class="panel"><h2>Narx tushirish chegarasi</h2><form id="discF" class="form">
    ${lineKeys().map(k=>[k,{noutbuk:'Noutbuklar',kompyuter:'Kompyuter / qismlar',servis:'Servis'}[k]||lineTitle(k)]).map(([k,n])=>{const r=discRule(k); return `<label>${n} — 1 dona uchun ko'pi bilan<span class="row" style="flex-wrap:nowrap"><input id="ds_${k}" type="number" min="0" step="any" value="${r.v}" class="num" style="flex:1"><select id="dt_${k}" style="width:auto"><option value="pct" ${r.type==='pct'?'selected':''}>%</option><option value="uzs" ${r.type==='uzs'?'selected':''}>so'm</option><option value="usd" ${r.type==='usd'?'selected':''}>$</option></select></span></label>`;}).join('')}
    <div class="full row"><button class="pri">Saqlash</button><span class="small muted">Xodim savatda narxni shu miqdordan ortiq tushira olmaydi: foizda, so'mda yoki dollarda (0 — umuman tushira olmaydi). Rahbar uchun chegara yo'q. Har bir xodimga ruxsat "Xodimlar" → "Ruxsatlar"da beriladi.</span></div></form></section>
  <section class="panel"><h2>Soat sozlamasi</h2><form id="clkF" class="form">
    <label>Vaqt mintaqasi<select id="ck_tz">${TZS.map(([k,n])=>`<option value="${k}" ${k===CLK.tz?'selected':''}>${n}</option>`).join('')}</select></label>
    <label>Tuzatish (daqiqa, + oldinga / − orqaga)<span class="row" style="flex-wrap:nowrap"><button type="button" class="sm" data-ckadj="-60">−1 soat</button><button type="button" class="sm" data-ckadj="-1">−1</button><input id="ck_adj" type="number" step="1" value="${+CLK.adj||0}" class="num" style="width:90px"><button type="button" class="sm" data-ckadj="1">+1</button><button type="button" class="sm" data-ckadj="60">+1 soat</button></span></label>
    <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="ck_sync" ${CLK.sync?'checked':''} style="width:auto"> Server vaqti bilan moslash (telefon soati noto'g'ri bo'lsa ham to'g'ri ko'rsatadi)</label>
    <div class="full row"><button class="pri">Saqlash</button><span class="small muted">Hozir: <b class="num" id="ckPrev">${dts(nowFix())}</b> · telefon soati bilan farq: <span class="num">${Math.round(CLK.skew/1000)}</span> soniya</span></div></form></section>`:''}
  ${owner()?featPanel():''}
  ${owner()?`<section class="panel"><h2>Printerlar</h2><form id="prF" class="form">
    <label>Chek va talon printeri<input id="pr_r" value="${esc(S.printers.receipt)}"></label>
    <label>Chek qog'ozi eni (mm)<input id="pr_w" type="number" min="40" max="120" value="${esc(S.printers.receiptW)}" class="num" list="rwl"></label>
    <datalist id="rwl"><option value="80"><option value="58"><option value="57"><option value="76"></datalist>
    <label>Chek qog'ozi bo'yi (mm, 0 — rulon)<input id="pr_h" type="number" min="0" max="300" value="${+S.printers.receiptH||0}" class="num"></label>
    <div class="full row" style="gap:6px"><span class="small muted">Tayyor o'lcham:</span><button type="button" class="sm" data-ckpre="57x60">57 × 60</button><button type="button" class="sm" data-ckpre="58x0">58 rulon</button><button type="button" class="sm" data-ckpre="80x0">80 rulon</button></div>
    <label>Chekdan keyin qog'oz surish (mm)<input id="pr_feed" type="number" min="0" max="60" value="${S.printers.feedMm==null||S.printers.feedMm===''?15:+S.printers.feedMm}" class="num"></label>
    <details class="full"><summary class="small">Printer chekni o'zi kesib bersin (XP-80) — sozlash</summary><ol class="small muted" style="margin:6px 0 0;padding-left:18px">
      <li>Windows → <b>Принтеры и сканеры</b> → <b>${esc(S.printers.receipt||'XP-80')}</b> → <b>Настройки печати</b> (Printing preferences).</li>
      <li><b>Дополнительно / Advanced</b> → <b>Paper Cut</b> (Отрезка) → <b>Cut after each page</b> yoki <b>Partial cut</b> ni tanlang. "Feed lines before cut" (kesishdan oldin surish) — 3–5.</li>
      <li>Qog'oz o'lchami: <b>80 × 297</b> yoki <b>80 × Receipt</b>, chegaralar (margin) 0.</li>
      <li>Printerda pichoq bo'lmasa (XP-80 da "C" belgisi yo'q), kesmaydi — unda shu yerdagi "qog'oz surish" chekni yirtish tishigacha chiqarib beradi, qo'lda tugma bosish shart emas.</li></ol></details>
    <label>Chek va talon shrifti<select id="pr_font">${[['0.8','Juda kichik'],['0.9','Kichik'],['1','O\'rtacha'],['1.15','Katta'],['1.3','Juda katta'],['1.5','Eng katta']].map(([v,n])=>`<option value="${v}" ${String(+S.printers.receiptFont||1)===String(+v)?'selected':''}>${n}</option>`).join('')}</select></label>
    <label class="full">Chek va talon tepasiga qo'shimcha matn<textarea id="pr_ckTop" rows="2" placeholder="Masalan: manzil, ish vaqti">${esc(S.printers.ckTop||'')}</textarea></label>
    <label class="full">Sotuv cheki pastiga qo'shimcha matn<textarea id="pr_ckBottom" rows="2" placeholder="Masalan: Tovar 14 kun ichida almashtiriladi">${esc(S.printers.ckBottom||'')}</textarea></label>
    <label class="full">Talon pastiga qo'shimcha matn<textarea id="pr_tkBottom" rows="2" placeholder="Masalan: 30 kundan ortiq olib ketilmagan qurilmaga javob bermaymiz">${esc(S.printers.tkBottom||'')}</textarea></label>
    <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="pr_tkBot" ${S.printers.tkBot!==false?'checked':''} style="width:auto"> Talonga Telegram bot QR kodi va "holatini bilish" yo'riqnomasi${botName()?` (@${esc(botName())})`:' (bot nomi Sozlamalar → Telegram\'da)'}</label>
    <div class="full row"><button type="button" data-cktest>Namuna talonni ko'rish</button></div>
    <label>Etiketka va stiker printeri<input id="pr_l" value="${esc(S.printers.label)}"></label>
    <label>Etiketka eni × bo'yi (mm)<span class="row" style="flex-wrap:nowrap"><input id="pr_lw" type="number" min="20" max="120" value="${S.printers.labelW}" class="num"><span>×</span><input id="pr_lh" type="number" min="15" max="120" value="${S.printers.labelH}" class="num"></span></label>
    <label>Stiker eni × bo'yi (mm)<span class="row" style="flex-wrap:nowrap"><input id="pr_sw" type="number" min="20" max="120" value="${S.printers.stkW}" class="num"><span>×</span><input id="pr_sh" type="number" min="15" max="120" value="${S.printers.stkH}" class="num"></span></label>
    <div class="full row"><button class="pri">Saqlash</button><span class="small muted">Har qanday o'lchamni qo'lda yozishingiz mumkin. Etiketka va stiker oynasida ham o'lchamni har safar o'zgartirsa bo'ladi.</span></div></form></section>`:''}
  ${owner()?`<section class="panel"><h2>Telegram</h2><form id="tgF" class="form">
      <label>Kunlik hisobot guruhi (ID)<input id="tg_group" value="${esc(S.tg.group)}" class="num"></label>
      <label>Yuborish vaqti<input id="tg_rt" type="time" value="${esc(S.tg.reportTime)}"></label>
      <label>Zaxira baza kanali (ID)<input id="tg_ch" value="${esc(S.tg.channel)}" class="num"></label>
      <label>Zaxira vaqti<input id="tg_bt" type="time" value="${esc(S.tg.backupTime)}"></label>
      <label>Bot nomi (@...)<input id="tg_bot" value="${esc(S.tg.bot?'@'+botName():'')}" placeholder="@compmir_bot"></label>
      <label class="full">Botda boshqaruvchilar — Telegram ID (vergul bilan)<input id="tg_admins" value="${esc((S.tg.admins||[]).join(', '))}" class="num" placeholder="726304835"></label>
      <p class="full small muted" style="margin:0">Shu ID egalari botga talon raqami yoki telefonning oxirgi raqamlarini yozib, holat va narxni o'zgartira oladi. O'z ID'ingizni bilish: botga /id yozing.</p>
      <label class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="tg_profit" ${S.tg.profit?'checked':''} style="width:auto"> Guruhga sof foydani ham yuborish</label>
      <div class="full row"><button class="pri">Saqlash</button><button type="button" id="repPrev">Hisobot namunasini ko'rish</button></div>
    </form>
    <p class="note" style="margin-top:12px">Har kuni ${esc(S.tg.reportTime)} da guruhga kunlik sotuv va rasxod (rasm + matn), ${esc(S.tg.backupTime)} da kanalga butun baza fayli yuboriladi. Mijozga "Tayyor" xabari ham Telegram va SMS orqali ketadi.</p></section>`:''}
  ${owner()?`<section class="panel"><h2>Zaxira</h2><p class="small muted" style="margin-top:0">Butun baza har kuni Telegram kanalga avtomatik yuboriladi. Qo'shimcha nusxa kerak bo'lsa:</p>
    <div class="row"><button id="copyDb">Ko'rinib turgan ma'lumotlarni nusxalash (JSON)</button></div></section>`:''}`;
}

/* ---------- XODIM BLOKI ---------- */
let viewUser=null;
function userBlock(u){
  const t=today(), mon=t.slice(0,7);
  const head=`<div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">${esc(u.name)} <span class="muted small">· ${ROLES[u.role]}</span></h2></div>`;
  let ustaHtml='', sellHtml='';
  if(isUsta(u)){
    const mine=S.repairs.filter(r=>r.masterId===u.id);
    const act=mine.filter(r=>r.status!=='berildi').reverse();
    const doneMon=mine.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs).startsWith(mon));
    const ready=mine.filter(r=>r.status==='tayyor').length;
    ustaHtml=`<section class="panel">${head}<div class="stats">
      <div class="stat"><div class="k">Ishdagi qurilmalar</div><div class="v">${act.length}</div></div>
      <div class="stat"><div class="k">Tayyor, olib ketilmagan</div><div class="v">${ready}</div></div>
      <div class="stat"><div class="k">Shu oy topshirildi</div><div class="v">${doneMon.length}</div></div>
      <div class="stat"><div class="k">Shu oy ish summasi</div><div class="v">${fmt(doneMon.reduce((a,r)=>a+(+r.feeUzs||0),0))}</div></div></div></section>
    <section class="panel"><h2>Ishdagi qurilmalar</h2><div class="tbl"><table><thead><tr><th>Talon</th><th>Qurilma / muammo</th><th>Mijoz</th><th>Holati</th><th></th></tr></thead><tbody>
    ${act.map(r=>`<tr data-ts="${r.ts||0}"><td class="talonno">№${tn(r.talon)}<div class="small muted num">${dS(r.ts)}<br>${tS(r.ts)}</div></td>
      <td>${esc(r.device)}${r.model?' · '+esc(r.model):''}<div class="small muted">${esc(r.problem)}</div></td>
      <td>${esc(r.name)}<div class="small muted num">${esc(r.phone)}</div></td>
      <td><select data-st="${r.talon}" style="width:auto;padding:4px 8px" aria-label="Holati">${STATUSES.map(s=>`<option value="${s[0]}" ${s[0]===r.status?'selected':''}>${s[1]}</option>`).join('')}</select></td>
      <td><button class="sm" data-talon="${r.talon}">Talon</button></td></tr>`).join('')||'<tr><td colspan="5" class="muted">Hozir ishda qurilma yo\'q</td></tr>'}
    </tbody></table></div></section>`;
  }
  if(!isSeller(u)) return ustaHtml;
  const mine=S.sales.filter(s=>s.userId===u.id);
  const td=mine.filter(s=>dayOf(s.ts)===t), mo=mine.filter(s=>dayOf(s.ts).startsWith(mon));
  const sum=l=>l.reduce((a,s)=>a+s.totalUzs,0);
  sellHtml=`<section class="panel">${ustaHtml?'<h2>Sotuvlar</h2>':head}<div class="stats">
    <div class="stat"><div class="k">Bugun sotuvlar</div><div class="v">${td.length}</div></div>
    <div class="stat"><div class="k">Bugun tushum</div><div class="v">${fmt(sum(td))}</div></div>
    <div class="stat"><div class="k">Shu oy sotuvlar</div><div class="v">${mo.length}</div></div>
    <div class="stat"><div class="k">Shu oy tushum</div><div class="v">${fmt(sum(mo))}</div></div></div></section>
  <section class="panel"><h2>Bugungi sotuvlarim</h2>${salesTable(td)}</section>`;
  return ustaHtml+sellHtml;
}
function vMening(){
  if(me().role==='owner') return vXodimlar();
  return userBlock(me())+(S.mods.salary&&me().seeSalary?salaryCard(me()):'');
}
function vXodimlar(){
  if(!owner()) return `<section class="panel"><div class="lock">Bu bo'lim faqat rahbar uchun.</div></section>`;
  const vu=viewUser&&S.users.find(u=>u.id===viewUser);
  return `${vu?`<div class="row"><button class="sm" data-view="">← Barcha xodimlar</button></div>`+userBlock(vu):''}
  <section class="panel"><h2>Xodimlar</h2>
  <div class="tbl"><table><thead><tr><th>Ism</th><th>Lavozim</th><th class="r">Bugun</th><th class="r">Shu oy</th><th>Login</th><th></th></tr></thead><tbody>
  ${S.users.map(u=>{const mon=today().slice(0,7);let a='—',b='—';
    if(u.role==='usta_sotuvchi'){const m=S.repairs.filter(r=>r.masterId===u.id), sl=S.sales.filter(s=>s.userId===u.id);a=m.filter(r=>r.status!=='berildi').length+' ishda · '+fmt(sl.filter(s=>dayOf(s.ts)===today()).reduce((x,s)=>x+s.totalUzs,0));b=m.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs).startsWith(mon)).length+' top. · '+fmt(sl.filter(s=>dayOf(s.ts).startsWith(mon)).reduce((x,s)=>x+s.totalUzs,0));}
    if(u.role==='usta'){const m=S.repairs.filter(r=>r.masterId===u.id);a=m.filter(r=>r.status!=='berildi').length+' ishda';b=m.filter(r=>r.status==='berildi'&&r.doneTs&&dayOf(r.doneTs).startsWith(mon)).length+' topshirildi';}
    if(u.role==='sotuvchi'){const m=S.sales.filter(s=>s.userId===u.id);a=fmt(m.filter(s=>dayOf(s.ts)===today()).reduce((x,s)=>x+s.totalUzs,0));b=fmt(m.filter(s=>dayOf(s.ts).startsWith(mon)).reduce((x,s)=>x+s.totalUzs,0));}
    return `<tr><td class="who">${esc(u.name)}</td><td>${ROLES[u.role]}</td><td class="r num">${a}</td><td class="r num">${b}</td><td class="num">${esc(u.login||'')}${u.active?'':' <span class="chip bad" style="font-size:11px;padding:1px 8px">o\'chirilgan</span>'}</td>
    <td><div class="row" style="flex-wrap:nowrap">${u.role==='owner'&&u.id===S.cur?`<button class="sm" data-setpin="${u.id}">Login / parolni o'zgartirish</button>`:''}${u.role!=='owner'?`<button class="sm" data-view="${u.id}">Blokini ko'rish</button><button class="sm" data-setpin="${u.id}">Tahrirlash</button>${u.active?`<button class="sm ghost" data-active="0" data-u="${u.id}">O'chirish</button>`:`<button class="sm" data-active="1" data-u="${u.id}">Yoqish</button>`}`:''}</div></td></tr>`}).join('')}
  </tbody></table></div></section>
  ${vDavomat()}
  <section class="panel"><h2>Ruxsatlar</h2>
  <div class="tbl"><table><thead><tr><th>Xodim</th><th>Rasxod kiritish</th><th>Oyligini ko'rish</th><th>Qarz kiritish</th><th>Vazvrat</th><th>Nasiya</th><th>Omborga kirim</th><th>Narx tushirish</th><th>Bekor qilish</th></tr></thead><tbody>
  ${S.users.filter(u=>u.role!=='owner'&&u.active).map(u=>`<tr><td>${esc(u.name)}</td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canExpense" data-u="${u.id}" ${u.canExpense?'checked':''} ${S.mods.expenses?'':'disabled'} style="width:auto"> ${u.canExpense?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="seeSalary" data-u="${u.id}" ${u.seeSalary?'checked':''} ${S.mods.salary?'':'disabled'} style="width:auto"> ${u.seeSalary?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canDebt" data-u="${u.id}" ${u.canDebt?'checked':''} ${S.mods.debts!==false?'':'disabled'} style="width:auto"> ${u.canDebt?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canReturn" data-u="${u.id}" ${u.canReturn?'checked':''} ${S.mods.returns!==false?'':'disabled'} style="width:auto"> ${u.canReturn?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canCredit" data-u="${u.id}" ${u.canCredit?'checked':''} ${S.mods.credit!==false?'':'disabled'} style="width:auto"> ${u.canCredit?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canStock" data-u="${u.id}" ${u.canStock?'checked':''} ${S.mods.stockin!==false?'':'disabled'} style="width:auto"> ${u.canStock?'Yoqilgan':"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)"><input type="checkbox" data-perm="canDiscount" data-u="${u.id}" ${u.canDiscount?'checked':''} ${S.mods.discount!==false?'':'disabled'} style="width:auto"> ${u.canDiscount?`Yoqilgan`:"O'chiq"}</label></td>
    <td><label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg)" title="Sotuv, vazvrat, kirim, rasxod, nasiya to'lovini bekor qilish"><input type="checkbox" data-perm="canCancel" data-u="${u.id}" ${u.canCancel?'checked':''} style="width:auto"> ${u.canCancel?'Yoqilgan':"O'chiq"}</label></td></tr>`).join('')}
  </tbody></table></div>
  ${!S.mods.expenses||!S.mods.salary?'<p class="small muted">O\'chirilgan modullar Sozlamalarda yoqiladi.</p>':''}</section>
  ${S.mods.salary?`${vOylikQoldiq()}
  ${kbonPanel()}
  ${salaryHistory()}`:''}
  <section class="panel"><h2>Yangi xodim qo'shish</h2><form id="userF" class="form">
    <label>Ism<input id="u_name" required></label>
    <label>Lavozim<select id="u_role">${ROLE_OPTS('usta')}</select></label>
    <label>Login (istalgan so'z)<input id="u_login" required maxlength="30" autocapitalize="none" placeholder="aziz"></label>
    <label>Parol (istalgan so'z yoki raqam)<input id="u_pin" required maxlength="30" autocapitalize="none" placeholder="masalan: 7 yoki ganiyev"></label>
    <div class="full row"><button class="pri">Qo'shish</button><span class="small muted">Xodim login va parol bilan kiradi, faqat o'z blokini ko'radi.</span></div>
  </form></section>`;
}

/* ---------- Oylik qoldig'i: oy tanlash, avvalgi oylardan qolgan qarz ---------- */
const OY_N=['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
const oyNomi=m=>`${OY_N[+m.slice(5,7)-1]} ${m.slice(0,4)}`;
const prevMon=(m,n=1)=>{const d=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1-n,15));return d.toISOString().slice(0,7);};
let qMon='', PAYM={}, payMLoading=false, payMStamp=0, payMSig='';
// oylik yozuvi qo'shilsa/o'zgarsa/o'chsa eski oylar qoldig'i ham o'zgaradi — qayta yuklanadi
const paySig=()=>S.salPays.length+':'+S.salPays.reduce((a,x)=>a+x.amountUzs*(x.ts%9973+1),0);
function payMCheck(){if(!payMStamp||payMSig!==paySig()) setTimeout(()=>loadPayMonths(true),0);}
function payM(uid,mon){if(mon===today().slice(0,7)){const p=S.payroll[uid]||{};return p;} return (PAYM[mon]||{})[uid]||{};}
async function loadPayMonths(force){
  if(payMLoading||(!force&&Date.now()-payMStamp<60000)) return; payMLoading=true; payMSig=paySig();
  try{ const cur=today().slice(0,7), ms=[1,2,3,4,5,6].map(n=>prevMon(cur,n));
    const rs=await Promise.all(ms.map(m=>db.rpc('payroll',{p_month:m}).then(r=>r.data||[]).catch(()=>[])));
    ms.forEach((m,i)=>{PAYM[m]=Object.fromEntries(rs[i].map(x=>[x.user_id,x]));});
    payMStamp=Date.now(); keepScroll(render);
  } finally { payMLoading=false; }
}
const monPaid=(uid,mon)=>S.salPays.filter(x=>x.toUser===uid&&dayOf(x.ts).slice(0,7)===mon).reduce((a,x)=>a+x.amountUzs,0);
// eski ostatka: berilgan oydan oldingi oylardan qolgan summa (baza berilgan pulni avval shundan ayiradi)
const eskiOst=(uid,mon)=>Object.keys(PAYM).filter(m=>m<mon).reduce((a,m)=>a+Math.max(0,+((PAYM[m][uid]||{}).left_to_pay||0)),0);
function vOylikQoldiq(){
  const cur=today().slice(0,7), mon=qMon||cur;
  payMCheck();
  const staff=S.users.filter(u=>u.role!=='owner'&&u.active);
  const past=Object.keys(PAYM).filter(m=>m<cur&&Object.values(PAYM[m]).some(x=>+x.total>0||+x.paid>0)).sort().reverse();
  let T={tot:0,paid:0,left:0,old:0};
  const rows=staff.map(u=>{const p=payM(u.id,mon), tot=+p.total||0, paid=+p.paid||0, left=+p.left_to_pay||0, old=eskiOst(u.id,mon), cash=monPaid(u.id,mon), pc=tot?Math.min(100,paid/tot*100):0;
    T.tot+=tot;T.paid+=paid;T.left+=left;T.old+=old;
    return `<tr><td>${esc(u.name)}<div class="small muted">${u.kpi}% ${kpiLabel(u)}</div></td>
      <td class="r num">${fmt(+p.oklad||0)}</td>
      <td class="r num">${fmt(+p.kpi_sum||0)}${+p.bonus?`<div class="small muted">qo'lda: ${+p.bonus<0?'−':''}${fmt(Math.abs(+p.bonus))}</div>`:''}${+p.fixed?`<div class="small muted">qat'iy: ${fmt(+p.fixed)}</div>`:''}</td>
      <td class="r num">${fmt(tot)}</td><td class="r num">${fmt(paid)}${cash>paid?`<div class="small muted">shu oyda berildi: ${fmt(cash)}<br>eski ostatkaga: ${fmt(cash-paid)}</div>`:''}</td>
      <td style="min-width:110px"><div class="salbar"><i style="width:${pc}%;${left<0?'background:var(--bad)':''}"></i></div><div class="small muted num">${Math.round(pc)}%</div></td>
      <td class="r num"><b style="color:${left>0?'var(--warn)':left<0?'var(--bad)':'var(--ok)'}">${left<0?'−':''}${fmt(Math.abs(left))}</b>${left===0&&tot?'<div class="small" style="color:var(--ok)">✔ to\'liq</div>':''}</td>
      ${past.some(m=>m<mon)?`<td class="r num">${old?`<b style="color:var(--bad)">${fmt(old)}</b>`:'—'}</td>`:''}
      <td><div class="row" style="flex-wrap:nowrap"><button class="sm pri" data-salpay="${u.id}" data-salmon="${mon}">Oylik berish</button>${mon===cur?`<button class="sm" data-kpiadd="${u.id}" title="Qo'lda KPI qo'shish">+ KPI</button>`:''}<button class="sm" data-salchek="${u.id}" data-mon="${mon}">🧾 Chek</button>${mon===cur?`<button class="sm" data-pay="${u.id}">Sozlash</button>`:''}</div></td></tr>`;}).join('');
  const hasOld=past.some(m=>m<mon);
  const pastSum=past.map(m=>{const l=Object.values(PAYM[m]).reduce((a,x)=>a+Math.max(0,+x.left_to_pay||0),0);return {m,l};}).filter(x=>x.l>0);
  const months=[cur,...past];
  return `<section class="panel"><h2>💰 Oylik hisobi va qoldig'i <select id="qMon" style="width:auto;margin-left:auto">${months.map(m=>`<option value="${m}" ${m===mon?'selected':''}>${oyNomi(m)}${m===cur?' (shu oy)':''}</option>`).join('')}</select></h2>
  <div class="stats" style="margin-bottom:12px">
    <div class="stat"><div class="k">${oyNomi(mon)} — hisoblangan</div><div class="v num">${fmt(T.tot)}</div></div>
    <div class="stat"><div class="k">Berilgan</div><div class="v num">${fmt(T.paid)}</div></div>
    <div class="stat"><div class="k">${oyNomi(mon)} qoldig'i</div><div class="v num" style="color:${T.left>0?'var(--warn)':'var(--ok)'}">${fmt(T.left)}</div></div>
    ${pastSum.length?`<div class="stat"><div class="k">Avvalgi oylardan qolgan</div><div class="v num" style="color:var(--bad)">${fmt(pastSum.reduce((a,x)=>a+x.l,0))}</div><div class="small muted">${pastSum.map(x=>`${oyNomi(x.m)}: ${fmt(x.l)}`).join(' · ')}</div></div>`:''}
  </div>
  <div class="tbl"><table><thead><tr><th>Xodim</th><th class="r">Oklad</th><th class="r">KPI</th><th class="r">Hisoblangan</th><th class="r">Berilgan</th><th>Berildi</th><th class="r">Qoldiq</th>${hasOld?'<th class="r">Eski ostatka</th>':''}<th></th></tr></thead><tbody>
  ${rows}
  <tr style="font-weight:700"><td>Jami</td><td></td><td></td><td class="r num">${fmt(T.tot)}</td><td class="r num">${fmt(T.paid)}</td><td></td><td class="r num">${fmt(T.left)}</td>${hasOld?`<td class="r num">${fmt(T.old)}</td>`:''}<td></td></tr>
  </tbody></table></div>
  <p class="small muted">Oyni tanlab o'tgan oylar qoldig'ini ko'rasiz va o'sha oy uchun oylik berasiz (sana o'sha oyning oxirgi kuni bo'lib turadi). Berilgan pul avval eski ostatkadan ayiriladi, ortgani shu oyga o'tadi. Berilgan oylik "Oylik / avans" rasxodi bo'lib yoziladi, chek o'zi chiqadi.${payMLoading?' · yuklanmoqda…':''}</p></section>`;
}
/* ---------- NASIYA (mijozlar qarzi) ---------- */
let nFilter='faol', nSearch='';
function dueBadge(d){
  if(d.closed) return '<span class="status s-tayyor">Yopilgan</span>';
  if(!d.due) return '<span class="muted small">muddatsiz</span>';
  const n=daysTo(d.due);
  if(n<0) return `<span class="chip bad" style="font-size:12px">${-n} kun o'tdi</span>`;
  if(n===0) return `<span class="chip warn" style="font-size:12px">bugun</span>`;
  if(n<=3) return `<span class="chip warn" style="font-size:12px">${n} kun qoldi</span>`;
  return `<span class="muted small num">${dmy(d.due)}</span>`;
}
function debtItems(d){const s=S.sales.find(x=>x.id===d.saleId); return s?s.items.map(i=>esc(i.name)+' ×'+i.qty).join(', '):(d.saleId?'sotuv':'daftardan');}
function vNasiya(){
  if(!canCredit()) return `<section class="panel"><div class="lock">Nasiya bo'limi sizga yoqilmagan. Rahbardan ruxsat so'rang.</div></section>`;
  const t=today(), open=S.cdebts.filter(d=>!d.closed);
  const left=d=>d.amount-d.paid;
  const over=open.filter(d=>d.due&&d.due<t), week=open.filter(d=>d.due&&d.due>=t&&daysTo(d.due)<=7);
  const inToday=S.cpays.filter(p=>dayOf(p.ts)===t).reduce((a,p)=>a+p.amount,0);
  const q=nSearch.toLowerCase();
  let list=S.cdebts.slice();
  if(nFilter==='faol') list=list.filter(d=>!d.closed); else if(nFilter==='otgan') list=over.slice(); else if(nFilter==='hafta') list=week.slice(); else if(nFilter==='yopiq') list=list.filter(d=>d.closed);
  if(q) list=list.filter(d=>(d.name+' '+d.phone+' '+d.note).toLowerCase().includes(q));
  list.sort((a,b)=>(a.closed-b.closed)||((a.due||'9')<(b.due||'9')?-1:1));
  const cr=S.credit||{};
  return `<section class="panel"><h2>Mijozlar qarzi (nasiya)</h2><div class="stats">
    <div class="stat"><div class="k">Jami qarz</div><div class="v">${fmt(open.reduce((a,d)=>a+left(d),0))}</div></div>
    <div class="stat"><div class="k">Muddati o'tgan · ${over.length} ta</div><div class="v" style="${over.length?'color:var(--bad)':''}">${fmt(over.reduce((a,d)=>a+left(d),0))}</div></div>
    <div class="stat"><div class="k">7 kun ichida · ${week.length} ta</div><div class="v">${fmt(week.reduce((a,d)=>a+left(d),0))}</div></div>
    <div class="stat"><div class="k">Bugun undirildi</div><div class="v pos">${fmt(inToday)}</div></div></div>
    <p class="small muted" style="margin:12px 0 0">Nasiyaga sotish: <b>Sotuv</b> bo'limida to'lov turini <b>"Nasiya"</b> qiling.</p></section>
  <section class="panel"><div class="row" style="margin-bottom:10px">
    <select id="nFilter" style="width:auto"><option value="faol">Faol qarzlar</option><option value="otgan">Muddati o'tgan</option><option value="hafta">7 kun ichida</option><option value="yopiq">Yopilganlar</option><option value="hammasi">Hammasi</option></select>
    <input id="nSearch" placeholder="Ism, telefon…" value="${esc(nSearch)}" style="flex:1;min-width:160px"></div>
    <div class="tbl"><table><thead><tr><th>Mijoz</th><th>Nima olgan</th><th class="r">Summa</th><th class="r">To'langan</th><th class="r">Qoldiq</th><th>Muddat</th><th></th></tr></thead><tbody>
    ${list.map(d=>`<tr data-ts="${d.ts||0}" style="${!d.closed&&d.due&&d.due<t?'background:var(--bad-soft)':''}">
      <td class="who">${esc(d.name)}<div class="small muted num">${esc(d.phone)}</div><div class="small muted num">${dts(d.ts)}</div></td>
      <td class="small">${debtItems(d)}<div class="muted">${dayOf(d.ts)}${d.note?' · '+esc(d.note):''}</div></td>
      <td class="r num">${fmt(d.amount)}</td><td class="r num">${fmt(d.paid)}</td>
      <td class="r num"><b>${left(d)<0?'<span style="color:var(--info)">mijozga '+fmt(-left(d))+'</span>':fmt(left(d))}</b></td>
      <td>${dueBadge(d)}</td>
      <td><div class="row" style="flex-wrap:nowrap">${d.closed?'':`<button class="sm pri" data-cpay="${d.id}">To'lov</button><button class="sm" data-cdue="${d.id}">Muddat</button><button class="sm" data-cmsg="${d.id}" title="Eslatma matnini nusxalash">Eslatma</button>`}${owner()?`<button class="sm ghost" data-cdel="${d.id}" aria-label="O'chirish">✕</button>`:''}</div></td></tr>`).join('')||'<tr><td colspan="7" class="muted">Qarz yo\'q</td></tr>'}
    </tbody></table></div></section>
  <section class="panel"><h2>Daftardan eski qarzni kiritish</h2><form id="oldDebtF" class="form">
    <label>Telefon<input id="od_phone" required inputmode="tel" list="phonesO" placeholder="+998 90 123 45 67"></label>
    <datalist id="phonesO">${S.clients.map(c=>`<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</datalist>
    <label>Ism<input id="od_name" required></label>
    <label>Qarz summasi (so'm)<input id="od_sum" type="number" min="1" step="any" required class="num"></label>
    <label>To'lash muddati<input id="od_due" type="date"></label>
    <label class="full">Nima olgan / izoh<input id="od_note" placeholder="Masalan: HP noutbuk, 2026-10-15"></label>
    <div class="full row"><button class="pri">Qarzni kiritish</button></div></form></section>
  ${owner()?`<section class="panel"><h2>Nasiya sozlamalari</h2><form id="credSetF" class="form">
    <label>Odatiy muddat (kun)<input id="cs_days" type="number" min="1" max="365" value="${+(cr.days||30)}" class="num"></label>
    <label>Bir mijozga qarz chegarasi (so'm, 0 = cheklovsiz)<input id="cs_limit" type="number" min="0" step="any" value="${+(cr.limit||0)}" class="num"></label>
    <label>Muddatdan necha kun oldin eslatish<input id="cs_rem" type="number" min="0" max="30" value="${+(cr.remindDays??3)}" class="num"></label>
    <div class="full row"><button class="pri">Saqlash</button><span class="small muted">Chegara xodimlarga amal qiladi, rahbar oshira oladi. Eslatma mijozga Telegram yoki SMS orqali ketadi (bot ulangach).</span></div>
  </form></section>`:''}`;
}
function credMsg(d){const l=lineOf('servis');return `Assalomu alaykum, ${d.name}! ${S.company.name}: sizning ${fmt(d.amount-d.paid)} so'm qarzingiz${d.due?' to\'lash muddati '+dmy(d.due):''}. Tel: ${l.phone||''}`;}
function cpayModal(id){
  const d=S.cdebts.find(x=>x.id===id), l=d.amount-d.paid, hist=S.cpays.filter(p=>p.debtId===id);
  modal(`<h3>${esc(d.name)}: to'lov qabul qilish</h3>
  <p class="muted" style="margin:0">Qoldiq qarz: <b>${fmt(l)} so'm</b>${d.due?' · muddat '+dmy(d.due):''}</p>
  ${hist.length?`<div class="small">${hist.map(p=>`<div style="display:flex;justify-content:space-between"><span class="muted">${dts(p.ts)} · ${PAYN[p.pay]||p.pay}${p.note?' · '+esc(p.note):''}</span><span class="num">${fmt(p.amount)} ${cxBtn('tolov',p.id,d.name+' · '+fmt(p.amount)+" so'm",'↩')}</span></div>`).join('')}</div>`:''}
  <form id="cpayF" data-d="${d.id}" style="display:grid;gap:10px">
    <label>Summa (so'm)<input id="cp_sum" type="number" min="1" step="any" max="${l}" value="${l}" required class="num" style="font-size:20px"></label>
    <label>To'lov turi<select id="cp_pay"><option value="naqd">Naqd</option><option value="karta">Karta</option><option value="otkazma">O'tkazma</option></select></label>
    <label>Izoh<input id="cp_note"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">To'lovni qabul qilish</button></div></form>`);
}
function cpayReceipt(d, amount, pay){const c=S.company, left=d.amount-d.paid;
  modal(`<h3>To'lov cheki</h3><div class="ticket" ${tkAttr()}>
  <div class="hd"><b>${esc(c.name)}</b><br>Nasiya to'lovi</div><hr>
  <div class="kv"><span>Sana:</span><span>${dts(Date.now())}</span></div>
  <div class="kv"><span>Mijoz:</span><span>${esc(d.name)}</span></div><div class="kv"><span>Tel:</span><span>${esc(d.phone)}</span></div><hr>
  <div class="kv" style="font-weight:800"><span>TO'LANDI:</span><span>${fmt(amount)} so'm</span></div><div class="kv"><span>Turi:</span><span>${PAYN[pay]||pay}</span></div>
  <div class="kv"><span>Qolgan qarz:</span><span>${fmt(Math.max(left,0))} so'm</span></div>${left<=0?'<div class="c" style="font-weight:800;margin-top:4px">QARZ TO\'LIQ YOPILDI</div>':''}<hr>
  <div class="kv"><b>Qabul qildi:</b><b>${esc(me().name)}</b></div><hr>${contactsHtml('servis')}</div>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('ticket')}</div>`);}

/* ---------- QARZLAR (tovar qarzga olingan) — kimdan olingani bo'yicha bo'limlar ---------- */
let dFilter='ochiq', dSearch='', dSup=null;
const money=(v,cur)=>cur==='usd'?usd(v):fmt(v)+" so'm";
const supKey=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
function supGroups(){
  const g={};
  for(const d of S.debts){const k=supKey(d.supplier); const b=(g[k]=g[k]||{key:k,name:d.supplier.trim(),phone:'',items:[],open:0,usd:0,uzs:0,noSum:0,handed:0,last:0});
    b.items.push(d); if(!b.phone&&d.phone) b.phone=d.phone; if(d.ts>b.last){b.last=d.ts; b.name=d.supplier.trim();}
    if(!d.closed){b.open++; if(d.amount==null) b.noSum++; else b[d.cur]+=d.amount-d.paid; if(d.handedTs) b.handed++;}}
  return Object.values(g).sort((a,b)=>(b.open>0)-(a.open>0)||b.last-a.last);
}
function debtTalon(d){
  if(!d.talon) return '';
  const r=S.repairs.find(x=>x.talon===d.talon);
  return `<div class="small" style="margin-top:3px">🔧 <b class="num">№${tn(d.talon)}</b>${r?` · ${esc(r.name||'')} · ${esc(r.device||'')} · <span class="status s-${r.status}" style="font-size:11px;padding:1px 8px">${stName(r.status)}</span>`:''}</div>`;
}
function vQarz(){
  if(!canDebt()) return `<section class="panel"><div class="lock">Qarz kiritish sizga yoqilmagan. Rahbardan ruxsat so'rang.</div></section>`;
  const G=supGroups();
  if(dSup){const b=G.find(x=>x.key===dSup); if(b) return vQarzSup(b); dSup=null;}
  const q=dSearch.toLowerCase().trim();
  const list=G.filter(b=>!q||(b.name+' '+b.phone+' '+b.items.map(d=>d.name).join(' ')).toLowerCase().includes(q));
  const open=S.debts.filter(d=>!d.closed);
  const tUsd=open.filter(d=>d.cur==='usd'&&d.amount!=null).reduce((a,d)=>a+d.amount-d.paid,0), tUzs=open.filter(d=>d.cur==='uzs'&&d.amount!=null).reduce((a,d)=>a+d.amount-d.paid,0);
  return `<section class="panel"><div class="row" style="gap:8px;flex-wrap:wrap">
      <button type="button" class="pri" data-dnew="">➕ Qarzga tovar olish</button>
      <input id="dSearch" placeholder="Qidirish: kimdan, telefon, tovar…" value="${esc(dSearch)}" style="flex:1;min-width:180px"></div>
    <div class="stats" style="margin-top:14px">
      <div class="stat"><div class="k">Ochiq tovarlar</div><div class="v">${open.length}</div></div>
      <div class="stat"><div class="k">Dollarda qarz</div><div class="v">${usd(tUsd)}</div></div>
      <div class="stat"><div class="k">So'mda qarz</div><div class="v">${fmt(tUzs)}</div></div>
      <div class="stat"><div class="k">Summasi yozilmagan</div><div class="v">${open.filter(d=>d.amount==null).length}</div></div></div></section>
  <section class="panel"><h2>Kimlardan olingan</h2>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">
    ${list.map(b=>`<button type="button" data-dsup="${esc(b.key)}" style="text-align:left;display:block;padding:14px;border-radius:14px;border:1px solid var(--line);background:${b.open?'var(--panel)':'transparent'};opacity:${b.open?1:.65};height:auto;white-space:normal">
      <div style="font-weight:700;font-size:16px">${esc(b.name)}</div>
      ${b.phone?`<div class="small muted num">${esc(b.phone)}</div>`:''}
      <div class="small" style="margin-top:8px;line-height:1.7">${b.open?`📦 <b>${b.open}</b> ta tovar qarzda${b.handed?` · ✅ ${b.handed} ta topshirilgan`:''}<br>
        ${b.usd?`💵 <b class="num">${usd(b.usd)}</b> `:''}${b.uzs?`💵 <b class="num">${fmt(b.uzs)} so'm</b> `:''}${b.noSum?`<span class="muted">· ${b.noSum} ta summasiz</span>`:''}${!b.usd&&!b.uzs&&!b.noSum?'':''}`:'<span class="muted">✔ Hammasi berilgan</span>'}
        <br><span class="muted">Oxirgi: ${dts(b.last)}</span></div></button>`).join('')||'<p class="muted">Hali qarzga tovar olinmagan.</p>'}
    </div></section>`;
}
function vQarzSup(b){
  const today0=today();
  let list=b.items.slice().sort((x,y)=>y.ts-x.ts);
  if(dFilter==='ochiq') list=list.filter(d=>!d.closed); else if(dFilter==='berilgan') list=list.filter(d=>d.closed);
  const pays=(S.spays||[]).filter(p=>supKey(p.supplier)===b.key);
  const oldPays=S.debtPays.filter(p=>b.items.some(d=>d.id===p.debtId));
  const nHist=pays.length+oldPays.length;
  const nClosed=b.items.filter(d=>d.closed).length;
  const F=[['ochiq',`Qarzdagilar (${b.open})`],['berilgan',`Qarzi berilganlar (${nClosed})`],['hammasi','Hammasi']];
  return `<section class="panel">
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="sm" data-dback="1">← Barchasi</button>
      <div style="flex:1;min-width:160px"><h2 style="margin:0">${esc(b.name)}</h2>${b.phone?`<a class="small num" href="tel:${esc(b.phone.replace(/\s/g,''))}">${esc(b.phone)}</a>`:''}</div>
      <button type="button" class="sm" data-dhist="${esc(b.key)}" title="Berilgan qarzlar tarixi">🕘 Tarix${nHist?` (${nHist})`:''}</button>
      <button type="button" class="sm" data-dnew="${esc(b.name)}">➕ Tovar qo'shish</button>
      ${b.open?`<button type="button" class="sm pri" data-dpay="${esc(b.key)}">💵 Qarzni berish</button>`:''}</div>
    <div class="row small" style="gap:8px;margin-top:12px;flex-wrap:wrap">
      <span class="chip">📦 Qarzda: <b>${b.open}</b> ta</span>${b.usd?`<span class="chip">💵 <b class="num">${usd(b.usd)}</b></span>`:''}${b.uzs?`<span class="chip">💵 <b class="num">${fmt(b.uzs)} so'm</b></span>`:''}${b.noSum?`<span class="chip warn">${b.noSum} ta summasiz</span>`:''}${b.handed?`<span class="chip" style="background:var(--info-soft);color:var(--info)">✅ ${b.handed} ta topshirilgan</span>`:''}</div></section>
  <section class="panel">
    <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${F.map(([k,n])=>`<button type="button" class="sm ${dFilter===k?'pri':''}" data-dflt="${k}">${n}</button>`).join('')}</div>
    <div style="display:grid;gap:10px">
    ${list.map(d=>{const late=!d.closed&&d.due&&d.due<today0;
      const st=d.closed?['var(--accent-soft)','var(--ok)']:d.handedTs?['var(--info-soft)','var(--info)']:late?['var(--bad-soft)','var(--bad)']:['transparent','var(--warn)'];
      return `<div data-ts="${d.ts||0}" style="border:1px solid var(--line);border-left:5px solid ${st[1]};background:${st[0]};border-radius:12px;padding:12px 14px;${d.closed?'opacity:.85':''}">
        <div class="row" style="justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:nowrap">
          <div style="min-width:0">${d.type?`<span class="chip" style="font-size:11px;padding:1px 8px">${esc(d.type)}</span> `:''}<b style="font-size:16px">${esc(d.name)}</b> <span class="muted">× ${d.qty}</span>${d.barcode?` <span class="chip ok" style="font-size:11px;padding:1px 8px" title="Shtrix-kod ${esc(d.barcode)}">📦 omborda</span>`:''}
            <div class="small muted num" style="margin-top:2px">🗓 ${dts(d.ts)} · kiritdi: ${esc(uName(d.userId))}${d.due?` · <span style="${late?'color:var(--bad);font-weight:600':''}">muddat ${d.due}</span>`:''}</div>
            ${debtTalon(d)}${d.note?`<div class="small muted">${esc(d.note)}</div>`:''}</div>
          <div class="r num" style="white-space:nowrap;text-align:right">${d.amount==null?(d.closed?'<span class="muted small">summasiz</span>':`<button type="button" class="sm" data-damt="${d.id}">+ Summa</button>`):`<b style="font-size:16px">${money(d.amount,d.cur)}</b>${d.paid&&!d.closed?`<div class="small muted">to'langan ${money(d.paid,d.cur)}</div>`:''}`}</div></div>
        <div class="row" style="justify-content:space-between;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center">
          <div class="row" style="gap:6px;flex-wrap:wrap">${d.closed?`<span class="chip ok" style="font-size:12px">💵 Qarzi berilgan · <span class="num">${dts(d.closedTs)}</span></span>`:'<span class="chip warn" style="font-size:12px">⏳ Qarzda</span>'}
            ${d.handedTs?`<span class="chip" style="font-size:12px;background:var(--info);color:#fff">✅ Topshirildi · <span class="num">${dts(d.handedTs)}</span></span>`:''}</div>
          <div class="row" style="flex-wrap:nowrap;gap:4px">
            ${d.closed?'':`<button type="button" class="sm ${d.handedTs?'':'pri'}" data-dhand="${d.id}" title="${d.handedTs?'Topshirildi belgisini olib tashlash':'Mijoz olib ketdi / ishlatildi'}">${d.handedTs?'↩︎ Bekor':'✅ Topshirildi'}</button>`}
            ${owner()||(d.amount==null&&!d.closed)?`<button type="button" class="sm" data-damt="${d.id}" title="Tahrirlash">✎</button>`:''}
            ${owner()?`<button type="button" class="sm ghost" data-deldebt="${d.id}" aria-label="O'chirish">✕</button>`:''}</div></div></div>`;}).join('')||'<p class="muted">Bu ro\'yxatda tovar yo\'q</p>'}
    </div>
    <div class="row small" style="gap:14px;margin-top:12px;flex-wrap:wrap"><span><i style="display:inline-block;width:5px;height:12px;background:var(--warn)"></i> Qarzda</span><span><i style="display:inline-block;width:5px;height:12px;background:var(--info)"></i> Topshirilgan (mijoz olib ketgan)</span><span><i style="display:inline-block;width:5px;height:12px;background:var(--ok)"></i> Qarzi berilgan</span><span><i style="display:inline-block;width:5px;height:12px;background:var(--bad)"></i> Muddati o'tgan</span></div></section>`;
}
function debtModal(sup){
  const sups=[...new Set(S.debts.map(d=>d.supplier.trim()))];
  const reps=S.repairs.filter(r=>r.status!=='berildi').sort((a,b)=>b.talon-a.talon).slice(0,300);
  const ph=sup?(S.debts.find(d=>supKey(d.supplier)===supKey(sup)&&d.phone)||{}).phone||'':'';
  modal(`<h3>Qarzga tovar olish</h3><form id="debtF" class="form">
    <label>Kimdan (firma yoki ism)<input id="d_sup" required list="supList" value="${esc(sup||'')}" placeholder="Masalan: Muhammadyusuf Alo servis"></label>
    <datalist id="supList">${sups.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
    <label>Telefon raqami<input id="d_phone" inputmode="tel" value="${esc(ph)}" placeholder="ixtiyoriy"></label>
    <label>Tovar nomi<input id="d_name" required placeholder="Kingston A400 240GB"></label>
    <label>Soni<input id="d_qty" type="number" min="1" step="1" value="1" required class="num"></label>
    <label>Summa <span class="muted small" style="text-transform:none;letter-spacing:0">(ixtiyoriy)</span><input id="d_sum" type="number" min="0" step="any" class="num" placeholder="Bilmasangiz bo'sh qoldiring"></label>
    <label>Valyuta<select id="d_cur"><option value="usd">Dollar ($)</option><option value="uzs">So'm</option></select></label>
    <label class="full">Servis mijozi uchun bo'lsa — talon raqami <span class="muted small" style="text-transform:none;letter-spacing:0">(ixtiyoriy; mijoz qurilmasini olib ketganda "Topshirildi" o'zi qo'yiladi)</span>
      <input id="d_talon" list="talList" inputmode="numeric" placeholder="Masalan: 1250"></label>
    <datalist id="talList">${reps.map(r=>`<option value="${r.talon}">№${tn(r.talon)} · ${esc(r.name||'')} · ${esc(r.device||'')} ${esc(r.model||'')}</option>`).join('')}</datalist>
    <details class="full"><summary class="small" style="cursor:pointer">Omborga kirim qilish (shtrix-kod, bo'lim, sotish narxi), muddat</summary>
      <div class="form" style="margin-top:10px">
      <label class="full">Shtrix-kod <span class="muted small" style="text-transform:none;letter-spacing:0">(kiritilsa — tovar darhol omborga kirim bo'ladi)</span><span class="row" style="flex-wrap:nowrap"><input id="d_bar" inputmode="numeric" placeholder="Skanerlang yoki bo'sh qoldiring"><button type="button" class="sm" data-cam="d_bar" title="Kamera bilan skanerlash">📷</button><button type="button" class="sm" data-genbar="d_bar">Yaratish</button></span></label>
      <label>Bo'lim<select id="d_line">${lineOptions('kompyuter')}</select></label>
      <label>Sotish narxi (1 dona, tanlangan valyutada)<input id="d_sell" type="number" min="0" step="any" class="num" placeholder="Shtrix-kod bo'lsa kerak"></label>
      <label>Tovar turi<input id="d_type" list="typeList" placeholder="SSD, ekran…"></label>
      <datalist id="typeList">${[...new Set(S.debts.map(d=>d.type).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
      <label>To'lash muddati<input id="d_due" type="date"></label></div></details>
    <label class="full">Izoh<input id="d_note" placeholder="ixtiyoriy"></label>
    <div class="full row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Yozish</button></div></form>`);
  setTimeout(()=>document.getElementById(sup?'d_name':'d_sup')?.focus(),50);
}
function debtEditModal(id){
  const d=S.debts.find(x=>x.id===id); if(!d) return;
  const own=owner(), canSum=own||d.amount==null;
  modal(`<h3>${esc(d.name)} × ${d.qty}</h3><p class="small muted" style="margin:0">${esc(d.supplier)} · olingan ${dts(d.ts)}</p>
  <form id="damtF" data-d="${d.id}" class="form">
    ${own?`<label>Kimdan<input id="da_sup" value="${esc(d.supplier)}" required></label><label>Telefon<input id="da_phone" value="${esc(d.phone)}"></label>
      <label>Tovar nomi<input id="da_name" value="${esc(d.name)}" required></label><label>Soni<input id="da_qty" type="number" min="1" step="1" value="${d.qty}" class="num"></label>`:''}
    ${canSum?`<label>Summa<input id="da_sum" type="number" min="0" step="any" value="${d.amount??''}" class="num" placeholder="Bo'sh — summasiz"></label>
      <label>Valyuta<select id="da_cur"><option value="usd" ${d.cur==='usd'?'selected':''}>Dollar ($)</option><option value="uzs" ${d.cur==='uzs'?'selected':''}>So'm</option></select></label>`:''}
    <label>Talon raqami (servis mijozi)<input id="da_talon" list="talList2" value="${d.talon||''}" inputmode="numeric" placeholder="ixtiyoriy"></label>
    <datalist id="talList2">${S.repairs.slice(-300).reverse().map(r=>`<option value="${r.talon}">№${tn(r.talon)} · ${esc(r.name||'')} · ${esc(r.device||'')}</option>`).join('')}</datalist>
    ${own?`<label class="full">Izoh<input id="da_note" value="${esc(d.note)}"></label>`:''}
    <div class="full row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
}
function supPayModal(key){
  const b=supGroups().find(x=>x.key===key); if(!b) return;
  const items=b.items.filter(d=>!d.closed).sort((x,y)=>x.ts-y.ts);
  modal(`<h3>💵 Qarzni berish — ${esc(b.name)}</h3>
  <form id="spayF" data-k="${esc(key)}" style="display:grid;gap:10px">
    <p class="small muted" style="margin:0">Qaysi tovarlar uchun berilyapti — belgilang (belgilanganlar "Qarzi berilgan" bo'ladi):</p>
    <div style="max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:6px 10px">
      <label class="row" style="flex-wrap:nowrap;gap:8px;text-transform:none;letter-spacing:0;color:var(--fg);font-size:14px;border-bottom:1px solid var(--line);padding:6px 0"><input type="checkbox" id="sp_all" checked style="width:auto"> <b>Hammasini belgilash</b></label>
      ${items.map(d=>`<label class="row" style="flex-wrap:nowrap;gap:8px;text-transform:none;letter-spacing:0;color:var(--fg);font-size:14px;padding:6px 0;align-items:flex-start">
        <input type="checkbox" class="sp_chk" value="${d.id}" data-a="${d.amount??''}" data-c="${d.cur}" checked style="width:auto;margin-top:3px">
        <span style="flex:1">${esc(d.name)} × ${d.qty}<br><span class="small muted num">${dts(d.ts)}${d.handedTs?' · ✅ topshirilgan':''}</span></span>
        <span class="num small" style="white-space:nowrap">${d.amount==null?'<span class="muted">summasiz</span>':money(d.amount-d.paid,d.cur)}</span></label>`).join('')}
    </div>
    <div class="small" id="sp_sum"></div>
    <div class="form"><label>Berilgan summa <span class="muted small" style="text-transform:none;letter-spacing:0">(ixtiyoriy)</span><input id="sp_amt" type="number" min="0" step="any" class="num"></label>
      <label>Valyuta<select id="sp_cur"><option value="usd">Dollar ($)</option><option value="uzs">So'm</option></select></label>
      <label class="full">Izoh<input id="sp_note" placeholder="naqd, karta, tovar qaytarildi…"></label></div>
    <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Qarzni berdim</button></div></form>`);
  spRecalc(true);
}
function spRecalc(fill){
  const ch=[...document.querySelectorAll('.sp_chk')].filter(x=>x.checked);
  const s={usd:0,uzs:0}; let none=0; ch.forEach(x=>{if(x.dataset.a==='') none++; else s[x.dataset.c]+=+x.dataset.a;});
  const box=document.getElementById('sp_sum'); if(!box) return;
  box.innerHTML=`Belgilangan: <b>${ch.length}</b> ta tovar${s.usd?` · <b class="num">${usd(s.usd)}</b>`:''}${s.uzs?` · <b class="num">${fmt(s.uzs)} so'm</b>`:''}${none?` · <span class="muted">${none} ta summasiz</span>`:''}`;
  const all=document.getElementById('sp_all'); if(all) all.checked=ch.length===document.querySelectorAll('.sp_chk').length;
  if(fill){const a=document.getElementById('sp_amt'), c=document.getElementById('sp_cur');
    if(s.usd&&!s.uzs){a.value=+s.usd.toFixed(2); c.value='usd';} else if(s.uzs&&!s.usd){a.value=s.uzs; c.value='uzs';} else a.value='';}
}
function supHistModal(key){
  const b=supGroups().find(x=>x.key===key); if(!b) return;
  const pays=(S.spays||[]).filter(p=>supKey(p.supplier)===key).map(p=>({...p,kind:'new'}));
  const old=S.debtPays.filter(p=>b.items.some(d=>d.id===p.debtId)).map(p=>{const d=b.items.find(x=>x.id===p.debtId); return {id:p.id,ts:p.ts,amount:p.amount,cur:d.cur,note:p.note,items:[{name:d.name,qty:d.qty}],kind:'old'};});
  const all=[...pays,...old].sort((x,y)=>y.ts-x.ts);
  const tot={usd:0,uzs:0}; all.forEach(p=>{if(p.amount) tot[p.cur]+=p.amount;});
  modal(`<h3>🕘 ${esc(b.name)} — berilgan qarzlar</h3>
  <p class="small muted" style="margin:0">Jami berilgan: ${tot.usd?`<b class="num">${usd(tot.usd)}</b> `:''}${tot.uzs?`<b class="num">${fmt(tot.uzs)} so'm</b>`:''}${!tot.usd&&!tot.uzs?'—':''} · ${all.length} ta yozuv</p>
  <div style="display:grid;gap:8px;max-height:60vh;overflow:auto">
  ${all.map(p=>`<div style="border:1px solid var(--line);border-radius:12px;padding:10px 12px">
    <div class="row" style="justify-content:space-between;gap:8px"><b class="num">${dts(p.ts)}</b><b class="num">${p.amount?money(p.amount,p.cur):'<span class="muted">summasiz</span>'}</b></div>
    <div class="small" style="margin-top:4px">${(p.items||[]).map(i=>`• ${esc(i.name)} × ${i.qty}`).join('<br>')||'<span class="muted">tovar belgilanmagan</span>'}</div>
    <div class="small muted" style="margin-top:4px">${p.note?esc(p.note)+' · ':''}${p.userId?'berdi: '+esc(uName(p.userId)):''}</div>
    ${owner()&&p.kind==='new'?`<div class="row" style="justify-content:flex-end;margin-top:4px"><button type="button" class="sm ghost" data-spundo="${p.id}">Bekor qilish</button></div>`:''}</div>`).join('')||'<p class="muted">Hali qarz berilmagan.</p>'}
  </div><div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button></div>`);
}

/* ---------- RASXODLAR ---------- */
let eMonth=null;
function vRasxod(){
  if(!canExp()) return `<section class="panel"><div class="lock">Rasxod kiritish sizga yoqilmagan. Rahbardan ruxsat so'rang.</div></section>`;
  const mon=eMonth||today().slice(0,7);
  let list=S.expenses.filter(e=>monthOf(e.ts)===mon);
  if(!owner()) list=list.filter(e=>e.userId===S.cur);
  const tday=list.filter(e=>dayOf(e.ts)===today());
  const sum=l=>l.reduce((a,e)=>a+e.amountUzs,0);
  const byCat=Object.keys(CATS).map(k=>[k,sum(list.filter(e=>e.cat===k))]).filter(x=>x[1]>0);
  const cats=Object.entries(CATS).filter(([k])=>owner()||k!=='oylik');
  return `<section class="panel"><h2>Rasxod kiritish</h2><form id="expF" class="form">
    <label>Turi<select id="e_cat">${cats.map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select></label>
    <label>Summa (so'm)<input id="e_sum" type="number" min="1" step="any" required class="num"></label>
    ${owner()?`<label>Kimga (oylik uchun)<select id="e_to"><option value="">—</option>${S.users.filter(u=>u.role!=='owner').map(u=>`<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label>`:''}
    ${rentSel('e_rent','',true)}
    <label class="full">Izoh<input id="e_note" placeholder="Nima uchun"></label>
    <div class="full row"><button class="pri">Saqlash</button></div></form></section>
  <section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">${owner()?'Barcha rasxodlar':'Mening rasxodlarim'}</h2>
    <input id="eMonth" type="month" value="${mon}" style="width:auto"></div>
    <div class="stats"><div class="stat"><div class="k">Bugun</div><div class="v">${fmt(sum(tday))}</div></div>
    <div class="stat"><div class="k">Shu oy jami</div><div class="v">${fmt(sum(list))}</div></div>
    ${byCat.slice(0,2).map(([k,v])=>`<div class="stat"><div class="k">${CATS[k]}</div><div class="v">${fmt(v)}</div></div>`).join('')}</div>
    <div class="tbl" style="margin-top:14px"><table><thead><tr><th>Sana</th><th>Turi</th><th>Izoh</th>${owner()?'<th>Kiritgan</th>':''}<th class="r">Summa</th>${canCancel()?'<th></th>':''}</tr></thead><tbody>
    ${list.slice().reverse().map(e=>`<tr data-ts="${e.ts||0}"><td class="num small">${dts(e.ts)}</td><td>${CATS[e.cat]}${e.rentId?`<div class="small muted">→ ${esc(rentName(e.rentId))}</div>`:''}${e.toUser?`<div class="small muted">→ ${esc(uName(e.toUser))}</div>`:''}</td><td>${esc(e.note)}</td>
    ${owner()?`<td>${esc(uName(e.userId))}</td>`:''}<td class="r num">${fmt(e.amountUzs)}</td>${canCancel()?`<td><div class="row" style="flex-wrap:nowrap">${owner()?`<button class="sm" data-expedit="${e.id}" title="O'zgartirish">✎</button>`:''}${cxBtn('rasxod',e.id,(CATS[e.cat]||e.cat)+' · '+fmt(e.amountUzs)+" so'm",'✕')}</div></td>`:''}</tr>`).join('')||`<tr><td colspan="6" class="muted">Bu oyda rasxod yo'q</td></tr>`}
    </tbody></table></div></section>`;
}
function salaryCard(u){
  const p=payroll(u), old=eskiOst(u.id,today().slice(0,7));
  payMCheck();
  return `<section class="panel"><h2>Shu oy oyligim</h2><div class="stats">
    <div class="stat"><div class="k">Oklad</div><div class="v">${fmt(u.oklad)}</div></div>
    <div class="stat"><div class="k">KPI ${u.kpi}% · ${kpiLabel(u)}</div><div class="v">${fmt(p.kpiSum)}</div></div>
    <div class="stat"><div class="k">Shu oyda berilgan</div><div class="v">${fmt(monPaid(u.id,today().slice(0,7)))}</div></div>
    ${old?`<div class="stat"><div class="k">Eski ostatka</div><div class="v">${fmt(old)}</div></div>`:''}
    <div class="stat"><div class="k">Shu oy qoldig'i</div><div class="v pos">${fmt(p.left)}</div></div></div>
    <div class="row" style="margin-top:10px"><button class="sm" data-salchek="${u.id}">🧾 Oylik chekim (KPI nima uchun)</button></div></section>${salaryHistory(u.id)}`;
}
let salMon='';
function salaryHistory(uid){
  const mons=[...new Set(S.salPays.map(x=>dayOf(x.ts).slice(0,7)))].sort().reverse();
  if(!mons.includes(today().slice(0,7))) mons.unshift(today().slice(0,7));
  const m=salMon&&mons.includes(salMon)?salMon:mons[0];
  const list=S.salPays.filter(x=>(!uid||x.toUser===uid)&&dayOf(x.ts).startsWith(m));
  const tot=list.reduce((a,x)=>a+x.amountUzs,0);
  return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">${uid&&!owner()?'Menga berilgan oyliklar':'Oylik berish tarixi'}</h2>
    <div class="row"><select id="salMon" style="width:auto">${mons.map(x=>`<option value="${x}" ${x===m?'selected':''}>${x}</option>`).join('')}</select><span class="chip">Jami: <span class="num">${fmt(tot)}</span> so'm</span></div></div>
  <div class="tbl"><table><thead><tr><th>Sana va vaqt</th>${uid?'':'<th>Xodim</th>'}<th class="r">Summa</th><th>Turi</th><th>Izoh</th>${owner()?'<th>Kim berdi</th><th></th>':''}</tr></thead><tbody>
  ${list.map(x=>`<tr data-ts="${x.ts||0}"><td class="num">${dS(x.ts)} <span class="muted">${tS(x.ts)}</span></td>${uid?'':`<td>${esc(uName(x.toUser))}</td>`}
    <td class="r num"><b>${fmt(x.amountUzs)}</b></td><td>${x.pay==='karta'?'Karta':'Naqd'}</td><td class="small">${esc(x.note)}</td>
    ${owner()?`<td class="small muted">${esc(uName(x.userId))}</td><td><div class="row" style="flex-wrap:nowrap"><button class="sm" data-salchek="${x.toUser}" data-mon="${dayOf(x.ts).slice(0,7)}" title="Oylik cheki">🧾</button><button class="sm" data-expedit="${x.id}" title="O'zgartirish">✎</button><button class="sm ghost" data-saldel="${x.id}" title="O'chirish">✕</button></div></td>`:''}</tr>`).join('')||`<tr><td colspan="7" class="muted">Bu oyda oylik berilmagan</td></tr>`}
  </tbody></table></div></section>`;
}
function salPayModal(id,mon){
  const cur=today().slice(0,7); mon=mon||cur;
  const u=S.users.find(x=>x.id===id), q=payM(id,mon), p=mon===cur?payroll(u):{total:+q.total||0,paid:+q.paid||0,left:+q.left_to_pay||0};
  const old=eskiOst(id,mon), due=Math.max(0,p.left)+old;
  const dDef=mon===cur?today():new Date(Date.UTC(+mon.slice(0,4),+mon.slice(5,7),0)).toISOString().slice(0,10);
  modal(`<h3>${esc(u.name)}ga oylik berish</h3><form id="salF" data-u="${u.id}" style="display:grid;gap:10px">
  <p class="small muted" style="margin:0">${oyNomi(mon)} hisoblangan: ${fmt(p.total)} · berilgan: ${fmt(p.paid)} · qoldiq: <b>${fmt(p.left)}</b> so'm${old?`<br>Eski ostatka: <b>${fmt(old)}</b> so'm · jami: <b>${fmt(due)}</b> so'm. Berilgan pul avval eski ostatkadan ayiriladi.`:''}</p>
  <label>Summa (so'm)<input id="sp_sum" type="number" min="1" step="any" required value="${due>0?due:''}" class="num" style="font-size:20px"></label>
  <div class="row" style="flex-wrap:nowrap"><label style="flex:1">Sana<input id="sp_date" type="date" required value="${dDef}"></label><label style="flex:1">Vaqt<input id="sp_time" type="time" required value="${tS(Date.now()).slice(0,5)}"></label></div>
  <label>Turi<select id="sp_note"><option>Oylik</option><option>Avans</option><option>Bonus</option><option>KPI</option></select></label>
  <label>To'lov<select id="sp_pay"><option value="naqd">Naqd</option><option value="karta">Karta</option></select></label>
  <label>Izoh<input id="sp_extra" placeholder="ixtiyoriy"></label>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Berildi</button></div></form>`);
  setTimeout(()=>document.getElementById('sp_sum')?.select(),0);
}
/* ---------- IJARA: oylik ijara to'lovlari (to'lov = 'ijara' rasxodi, rentId bilan) ---------- */
const rentName=id=>((S.rents||[]).find(r=>r.id===id)||{name:'—'}).name;
function rentSel(id,sel,hide){
  const l=(S.rents||[]).filter(r=>r.active||r.id===sel); if(!l.length) return '';
  return `<label data-rentsel ${hide?'hidden':''}>Qaysi ijara<select id="${id}"><option value="">— tanlang —</option>${l.map(r=>`<option value="${r.id}" ${r.id===sel?'selected':''}>${esc(r.name)}</option>`).join('')}<option value="boshqa">Boshqa ijara</option></select></label>`;
}
document.addEventListener('change',e=>{if(e.target?.id==='e_cat'||e.target?.id==='ee_cat'){const l=e.target.form?.querySelector('[data-rentsel]'); if(l) l.hidden=e.target.value!=='ijara';}});
/* To'lovlar eng eski qarzdan boshlab yopiladi */
function rentCalc(r){
  const pays=(S.rentPays||[]).filter(p=>p.rentId===r.id);
  let pool=pays.reduce((a,p)=>a+p.amountUzs,0);
  const months=(S.rentCh||[]).filter(c=>c.rentId===r.id).sort((a,b)=>a.month<b.month?-1:1).map(c=>{
    const need=Math.max(c.amount-c.before,0), got=Math.min(need,pool); pool-=got;
    return {...c,paid:Math.min(c.before,c.amount)+got,left:need-got};});
  return {pays,months,left:months.reduce((a,m)=>a+m.left,0),extra:pool};
}
function vIjara(){
  if(!owner()) return `<section class="panel"><div class="lock">Ijara bo'limi faqat rahbarga ko'rinadi.</div></section>`;
  const R=(S.rents||[]).slice().sort((a,b)=>b.active-a.active||a.ts-b.ts).map(r=>({r,c:rentCalc(r)})), cur=today().slice(0,7);
  const debt=R.reduce((a,x)=>a+x.c.left,0), monthly=R.filter(x=>x.r.active).reduce((a,x)=>a+x.r.monthly,0);
  const paidNow=R.reduce((a,x)=>a+x.c.pays.filter(p=>monthOf(p.ts)===cur).reduce((b,p)=>b+p.amountUzs,0),0);
  const since=Math.min(...(S.rents||[]).map(r=>r.ts)), loose=S.expenses.filter(e=>e.cat==='ijara'&&!e.rentId&&e.ts>=since);
  return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0">Ijara to'lovlari</h2><button type="button" class="pri" data-rentedit="">➕ Ijara qo'shish</button></div>
    <div class="stats"><div class="stat"><div class="k">Jami qoldiq (qarz)</div><div class="v" ${debt?'style="color:var(--bad)"':''}>${fmt(debt)}</div></div>
    <div class="stat"><div class="k">Har oy to'lanadi</div><div class="v">${fmt(monthly)}</div></div>
    <div class="stat"><div class="k">Shu oy ichida berildi</div><div class="v">${fmt(paidNow)}</div></div></div>
    <p class="small muted" style="margin-bottom:0">Yangi oy boshlanganda ijara o'zi qo'shiladi. To'lov Rasxodlarga ham "Ijara" bo'lib yoziladi, qayta kiritish shart emas.</p></section>
  ${R.map(({r,c})=>`<section class="panel" ${r.active?'':'style="opacity:.7"'}>
    <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px"><div><h2 style="margin:0">${esc(r.name)}</h2><div class="small muted">Oyiga <b class="num">${fmt(r.monthly)}</b> so'm${r.active?'':" · to'xtatilgan"}${r.note?' · '+esc(r.note):''}</div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${c.left?`<span class="chip bad">Qarz: <b class="num">${fmt(c.left)}</b> so'm</span>`:`<span class="chip ok">✔ Qarz yo'q</span>`}${c.extra?`<span class="chip ok">Oldindan berilgan: <b class="num">${fmt(c.extra)}</b></span>`:''}
      <button type="button" class="sm pri" data-rentpay="${r.id}">💵 To'lash</button><button type="button" class="sm" data-rentedit="${r.id}" title="O'zgartirish">✎</button></div></div>
    <div class="tbl"><table><thead><tr><th>Oy</th><th class="r">Ijara</th><th class="r">To'langan</th><th class="r">Qoldi</th><th></th></tr></thead><tbody>
    ${c.months.slice().reverse().map(m=>`<tr><td>${oyNomi(m.month)}</td><td class="r num">${fmt(m.amount)}</td><td class="r num">${fmt(m.paid)}</td><td class="r num">${m.left?`<b style="color:var(--bad)">${fmt(m.left)}</b>`:'<span class="chip ok">✔</span>'}</td><td><button type="button" class="sm" data-rentmon="${r.id}" data-m="${m.month}" title="O'zgartirish">✎</button></td></tr>`).join('')||'<tr><td colspan="5" class="muted">Hali oy hisoblanmagan</td></tr>'}
    </tbody></table></div>
    <h3 style="margin:14px 0 8px">To'lovlar tarixi</h3>
    <div class="tbl"><table><thead><tr><th>Sana</th><th class="r">Summa</th><th>To'lov</th><th>Izoh</th><th>Kiritgan</th><th></th></tr></thead><tbody>
    ${c.pays.slice().reverse().map(p=>`<tr data-ts="${p.ts}"><td class="num small">${dts(p.ts)}</td><td class="r num"><b>${fmt(p.amountUzs)}</b></td><td>${p.pay==='karta'?'Karta':'Naqd'}</td><td>${esc(p.note)}</td><td class="small">${esc(uName(p.userId))}</td>
      <td><div class="row" style="flex-wrap:nowrap"><button type="button" class="sm" data-expedit="${p.id}" title="O'zgartirish">✎</button>${cxBtn('rasxod',p.id,'Ijara · '+fmt(p.amountUzs)+" so'm",'✕')}</div></td></tr>`).join('')||`<tr><td colspan="6" class="muted">Bu bo'limdan hali to'lov yozilmagan</td></tr>`}
    </tbody></table></div></section>`).join('')||`<section class="panel"><p class="muted" style="margin:0">Hali ijara qo'shilmagan.</p></section>`}
  ${loose.length?`<section class="panel"><h2>Qaysi ijara ekani belgilanmagan rasxodlar</h2><p class="small muted">Bular qoldiqdan ayrilmagan. ✎ bosib, ijarani tanlang.</p><div class="tbl"><table><tbody>
    ${loose.map(e=>`<tr><td class="num small">${dts(e.ts)}</td><td>${esc(e.note)}</td><td class="r num">${fmt(e.amountUzs)}</td><td><button type="button" class="sm" data-expedit="${e.id}" title="O'zgartirish">✎</button></td></tr>`).join('')}</tbody></table></div></section>`:''}`;
}
function rentEditModal(id){
  const r=(S.rents||[]).find(x=>x.id===id);
  modal(`<h3>${r?"Ijarani o'zgartirish":"Ijara qo'shish"}</h3><form id="rentF" data-id="${r?r.id:''}" style="display:grid;gap:10px">
  <label>Nomi<input id="rn_name" required value="${esc(r?.name||'')}" placeholder="Masalan: Bino ijarasi"></label>
  <label>Bir oylik summa (so'm)<input id="rn_sum" type="number" min="1" step="any" required class="num" value="${r?r.monthly:''}"></label>
  ${r?`<p class="small muted" style="margin:0">Yangi summa keyingi oydan hisoblanadi. Yozilgan oylarni jadvaldagi ✎ bilan o'zgartirasiz.</p>
  <label class="row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg)"><input type="checkbox" id="rn_act" ${r.active?'checked':''} style="width:auto"> Har oy hisoblansin</label>`
  :`<label>Qaysi oydan hisoblansin<input id="rn_start" type="month" required value="${today().slice(0,7)}"></label>`}
  <label>Izoh<input id="rn_note" value="${esc(r?.note||'')}" placeholder="ixtiyoriy"></label>
  <div class="row" style="justify-content:flex-end">${r?`<button type="button" class="ghost" data-rentdel="${r.id}">O'chirish</button>`:''}<button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
}
function rentPayModal(id){
  const r=S.rents.find(x=>x.id===id), c=rentCalc(r);
  modal(`<h3>${esc(r.name)}: to'lov</h3><form id="rentPayF" data-id="${r.id}" style="display:grid;gap:10px">
  <p class="small muted" style="margin:0">Qoldiq: <b>${fmt(c.left)}</b> so'm. To'lov eng eski oydan boshlab yopiladi.</p>
  <label>Summa (so'm)<input id="rp_sum" type="number" min="1" step="any" required class="num" value="${c.left||''}" style="font-size:20px"></label>
  <div class="row" style="flex-wrap:nowrap"><label style="flex:1">Sana<input id="rp_date" type="date" required value="${today()}"></label><label style="flex:1">Vaqt<input id="rp_time" type="time" required value="${tS(Date.now()).slice(0,5)}"></label></div>
  <label>To'lov<select id="rp_pay"><option value="naqd">Naqd</option><option value="karta">Karta</option></select></label>
  <label>Izoh<input id="rp_note" placeholder="ixtiyoriy"></label>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">To'landi</button></div></form>`);
  setTimeout(()=>document.getElementById('rp_sum')?.select(),0);
}
function rentMonModal(id,m){
  const c=(S.rentCh||[]).find(x=>x.rentId===id&&x.month===m); if(!c) return;
  modal(`<h3>${esc(rentName(id))}: ${oyNomi(m)}</h3><form id="rentMonF" data-id="${id}" data-m="${m}" style="display:grid;gap:10px">
  <label>Shu oy ijarasi (so'm)<input id="rm_sum" type="number" min="0" step="any" required class="num" value="${c.amount}"></label>
  <label>Bo'lim ochilguncha to'langani (so'm)<input id="rm_before" type="number" min="0" step="any" required class="num" value="${c.before}"></label>
  <p class="small muted" style="margin:0">Yangi to'lovni bu yerga yozmang, "To'lash" tugmasidan kiriting.</p>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
}

/* ---------- Qo'lda KPI, oylik cheki, rasxodni tahrirlash ---------- */
const curMon=()=>today().slice(0,7);
const kbonOf=(uid,m)=>(S.kbon||[]).filter(k=>k.userId===uid&&k.month===(m||curMon()));
function kpiModal(o={}){
  const k=o.id?(S.kbon||[]).find(x=>x.id===o.id):null;
  const uid=k?.userId||o.userId||'', staff=S.users.filter(u=>u.role!=='owner'&&u.active);
  modal(`<h3>${k?"KPI ni o'zgartirish":"Qo'lda KPI qo'shish"}</h3><form id="kpiF" data-id="${k?.id||''}" data-sale="${o.saleId||k?.saleId||''}" data-talon="${o.talon||k?.talon||''}" style="display:grid;gap:10px">
  <label>Xodim<select id="kb_u" required>${staff.map(u=>`<option value="${u.id}" ${u.id===uid?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>
  <label>Summa (so'm)<input id="kb_sum" type="number" step="any" required class="num" style="font-size:20px" value="${k?k.amount:''}" placeholder="masalan 100000"></label>
  <label>Sababi<input id="kb_reason" list="kbReasons" required value="${esc(k?.reason||o.reason||'')}" placeholder="Noutbuk sotgani uchun"></label>
  <datalist id="kbReasons"><option>Noutbuk sotgani uchun</option><option>Kompyuter yig'gani uchun</option><option>Qo'shimcha ish uchun</option><option>Bonus</option><option>Jarima</option></datalist>
  <label>Qaysi oy oyligiga<input id="kb_mon" type="month" required value="${k?.month||curMon()}"></label>
  <p class="small muted" style="margin:0">Bu summa xodimning shu oy KPI siga qo'shiladi va oylik chekida sababi bilan chiqadi. Jarima uchun minus summa yozing (masalan −50000).</p>
  <div class="row" style="justify-content:flex-end">${k?`<button type="button" class="ghost" data-kbdel="${k.id}">O'chirish</button>`:''}<button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
  setTimeout(()=>document.getElementById('kb_sum')?.focus(),0);
}
function kbonPanel(){
  const m=curMon(), L=(S.kbon||[]).filter(k=>k.month===m);
  return `<section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Qo'lda qo'yilgan KPI · ${m}</h2><button class="sm pri" data-kpiadd="">+ KPI qo'shish</button></div>
  <div class="tbl"><table><thead><tr><th>Sana</th><th>Xodim</th><th>Sababi</th><th class="r">Summa</th><th></th></tr></thead><tbody>
  ${L.map(k=>`<tr><td class="num small">${dts(k.ts)}</td><td>${esc(uName(k.userId))}</td><td>${esc(k.reason)}${k.saleId?` <span class="small muted">(sotuv №${esc(String(S.sales.find(s=>s.id===k.saleId)?.no||''))})</span>`:''}</td>
    <td class="r num"><b>${k.amount<0?'−':''}${fmt(Math.abs(k.amount))}</b></td><td><button class="sm" data-kpiedit="${k.id}" title="O'zgartirish">✎</button></td></tr>`).join('')||'<tr><td colspan="5" class="muted">Bu oyda qo\'lda KPI qo\'yilmagan. Sotuvlar ro\'yxatida har bir sotuv yonidagi "+KPI" tugmasi bilan ham qo\'yish mumkin.</td></tr>'}
  </tbody></table></div></section>`;
}
const ROLE_NM={usta:'Usta',sotuvchi:'Sotuvchi',usta_sotuvchi:'Usta va sotuvchi'};
async function salChekModal(uid,mon){
  mon=mon||curMon();
  modal(`<h3>Oylik cheki</h3><p class="muted">Hisoblanmoqda…</p>`);
  const {data:d,error}=await db.rpc('payroll_detail',{p_user:uid,p_month:mon});
  if(error){closeModal();return toast(error.message);}
  const n=x=>fmt(Math.round(+x||0)), ln=(a,b,st='')=>`<div class="kv" ${st?`style="${st}"`:''}><span>${a}</span><span>${b}</span></div>`;
  const reps=d.repairs||[], sales=d.sales||[], rets=d.returns||[], bon=d.bonuses||[], pays=d.payments||[];
  const kp=+d.kpi||0, base=+d.base||0, kpiCalc=Math.round(base*kp/100);
  const repSum=reps.reduce((a,r)=>a+(+r.amount||0),0), pct=sales.filter(x=>!(+x.fx>0)), fxs=sales.filter(x=>+x.fx>0), salT=pct.reduce((a,x)=>a+x.qty*x.price,0), salP=pct.reduce((a,x)=>a+(+x.profit||0),0);
  const tush=d.kpi_base==='tushum', cash=d.paid_month==null?+d.paid:+d.paid_month, oldL=+d.old_left||0;
  modal(`<h3>Oylik cheki · ${esc(d.name)}</h3><div class="ticket" ${tkAttr()}>
  <div class="hd"><b>${esc(S.company.name)}</b><br>OYLIK HISOBI</div><hr>
  ${ln('Xodim:','<b>'+esc(d.name)+'</b>')}${ln('Lavozim:',esc(ROLE_NM[d.role]||d.role))}${ln('Oy:',esc(mon))}${ln('Chek sanasi:',dts(Date.now()))}<hr>
  ${ln('Oklad:',n(d.oklad))}
  ${reps.length?`<hr><div><b>Servis ishlari (${reps.length} ta)</b></div>${reps.map(r=>ln(`№${tn(r.talon)} ${esc(r.device||'')}${r.shared?` <span class="small">(ulushi, jami ${n(r.fee)})</span>`:''}`,n(r.amount))).join('')}${ln('Servis jami:','<b>'+n(repSum)+'</b>')}`:''}
  ${fxs.length?`<hr><div><b>Qat'iy KPI li sotuvlar</b></div>${fxs.map(x=>ln(`№${x.no} ${esc(x.name.split('|')[0])} ×${x.qty}`,`${n(x.fx)}×${x.qty} = ${n(x.fx*x.qty)}`)).join('')}${rets.filter(x=>+x.fx>0).map(x=>ln(`Vazvrat: ${esc(x.name.split('|')[0])} ×${x.qty}`,'−'+n(x.fx*x.qty))).join('')}${ln("Qat'iy KPI jami:",'<b>'+n(d.fixed)+'</b>')}`:''}
  ${pct.length?`<hr><div><b>Sotuvlar (${pct.length} qator)</b></div>${pct.map(x=>ln(`№${x.no} ${esc(x.name)} ×${x.qty}`,n(x.qty*x.price)+(tush?'':` <span class="small">(f ${n(x.profit)})</span>`))).join('')}
    ${ln('Sotuv tushumi:',n(salT))}${tush?'':ln('Sotuv foydasi:',n(salP))}`:''}
  ${rets.filter(x=>!(+x.fx>0)).length?`${rets.filter(x=>!(+x.fx>0)).map(x=>ln(`Vazvrat: ${esc(x.name)} ×${x.qty}`,'−'+n(tush?x.refund:x.profit))).join('')}`:''}
  ${kp?`<hr>${ln(`KPI ${kp}% × ${n(base)}:`,'<b>'+n(kpiCalc)+'</b>')}`:''}
  ${bon.length?`<hr><div><b>Qo'shimcha KPI</b></div>${bon.map(b=>ln(esc(b.reason||'KPI')+` <span class="small">${dS(ms(b.ts))}</span>`,(b.amount<0?'−':'+')+n(Math.abs(b.amount)))).join('')}${ln("Qo'shimcha jami:",'<b>'+n(d.bonus)+'</b>')}`:''}
  <hr>${ln('KPI jami:',n(d.kpi_sum))}
  ${ln('HISOBLANGAN:',n(d.total)+" so'm",'font-size:13px;font-weight:800')}
  ${pays.length?`<hr><div><b>Berilganlar</b></div>${pays.map(p=>ln(`${dS(ms(p.ts))} ${esc(p.note||'Oylik')}${p.pay==='karta'?' (karta)':''}`,n(p.amount))).join('')}`:''}
  ${ln('Shu oyda berildi:',n(cash))}
  ${cash>d.paid?ln('Eski ostatkaga ketdi:',n(cash-d.paid)):cash<d.paid?ln('Boshqa oyda berildi:',n(d.paid-cash)):''}
  ${ln('SHU OY QOLDIG\'I:',n(d.left)+" so'm",'font-size:13px;font-weight:800')}
  ${oldL?ln('Eski ostatka:',n(oldL)+" so'm")+ln('JAMI QOLDIQ:',n(+d.left+oldL)+" so'm",'font-size:13px;font-weight:800'):''}<hr>
  <div style="margin-top:10px">Xodim imzosi: ____________</div><div style="margin-top:8px">Rahbar imzosi: ____________</div></div>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('ticket')}</div>`);
}
const EXP_CATS=()=>Object.entries(CATS);
function expEditModal(id){
  const e=S.expenses.find(x=>x.id===id)||S.salPays.find(x=>x.id===id)||(S.rentPays||[]).find(x=>x.id===id); if(!e) return toast('Topilmadi');
  const cat=e.cat||'oylik', staff=S.users.filter(u=>u.role!=='owner');
  modal(`<h3>Rasxodni o'zgartirish</h3><form id="expEditF" data-id="${e.id}" style="display:grid;gap:10px">
  <label>Turi<select id="ee_cat">${EXP_CATS().map(([k,t])=>`<option value="${k}" ${k===cat?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
  <label>Xodim (oylik uchun)<select id="ee_to"><option value="">—</option>${staff.map(u=>`<option value="${u.id}" ${u.id===e.toUser?'selected':''}>${esc(u.name)}</option>`).join('')}</select></label>
  ${rentSel('ee_rent',e.rentId,cat!=='ijara')}
  <label>Summa (so'm)<input id="ee_sum" type="number" min="1" step="any" required class="num" value="${e.amountUzs}" style="font-size:20px"></label>
  <div class="row" style="flex-wrap:nowrap"><label style="flex:1">Sana<input id="ee_date" type="date" required value="${dayOf(e.ts)}"></label><label style="flex:1">Vaqt<input id="ee_time" type="time" required value="${tS(e.ts).slice(0,5)}"></label></div>
  <label>To'lov<select id="ee_pay"><option value="naqd" ${e.pay!=='karta'?'selected':''}>Naqd</option><option value="karta" ${e.pay==='karta'?'selected':''}>Karta</option></select></label>
  <label>Izoh<input id="ee_note" value="${esc(e.note||'')}"></label>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
}

/* ---------- Ustaxona: talonga zapchast sotish va ishni ustalarga bo'lish ---------- */
const talonSales=t=>S.sales.filter(s=>s.talon===t);
const talonParts=t=>talonSales(t).reduce((a,s)=>a+s.totalUzs,0);
const talonWorkers=t=>(S.rworks||[]).filter(w=>w.talon===t);
function partModal(t){
  const r=S.repairs.find(x=>x.talon===t); if(!r) return;
  const sold=talonSales(t), ps=S.products.filter(p=>p.qty>0);
  modal(`<h3>Talon №${tn(t)} · zapchast sotish</h3>
  <p class="small muted" style="margin:0 0 8px">${esc(r.name)} · ${esc(r.phone)} · ${esc(r.device)} ${esc(r.model||'')}</p>
  ${sold.length?`<div class="tbl" style="margin-bottom:10px"><table><thead><tr><th>Sotuv</th><th>Tovar</th><th class="r">Summa</th><th></th></tr></thead><tbody>${sold.map(s=>`<tr><td class="num small">№${s.no}<br>${dts(s.ts)}</td><td>${s.items.map(i=>esc(i.name)+' ×'+i.qty).join('<br>')}</td><td class="r num">${fmt(s.totalUzs)}</td><td><button type="button" class="sm" data-receipt="${s.id}">Chek</button></td></tr>`).join('')}
    <tr><td colspan="2"><b>Zapchast jami</b></td><td class="r num"><b>${fmt(talonParts(t))}</b></td><td></td></tr></tbody></table></div>`:''}
  <form id="partF" data-t="${t}" style="display:grid;gap:10px">
    <label>Tovar (nomi yoki shtrix-kodi)<input id="pt_q" list="ptList" required autocomplete="off" placeholder="Qidirish yoki skanerlash…"></label>
    <datalist id="ptList">${ps.map(p=>`<option value="${esc(p.barcode||p.name)}">${esc(p.name)} · ${p.qty} dona · ${fmt(priceUzs(p))} so'm</option>`).join('')}</datalist>
    <div id="pt_info" class="small muted"></div>
    <div class="row" style="flex-wrap:nowrap"><label style="flex:1">Soni<input id="pt_qty" type="number" min="1" step="1" value="1" required class="num"></label>
      <label style="flex:2">Narxi (so'm, 1 dona)<input id="pt_price" type="number" min="0" step="any" class="num" placeholder="asl narx"></label></div>
    <label>To'lov<select id="pt_pay"><option value="naqd">Naqd</option><option value="karta">Karta</option><option value="otkazma">O'tkazma</option></select></label>
    <p class="small muted" style="margin:0">Tovar ombordan ayriladi, oddiy sotuv bo'lib yoziladi (chek, foyda, sotuvchi KPI si) va shu talonga bog'lanadi.</p>
    <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button><button class="pri">Sotish</button></div></form>`);
  setTimeout(()=>document.getElementById('pt_q')?.focus(),0);
}
function partFind(q){q=String(q||'').trim().toLowerCase(); if(!q) return null;
  return S.products.find(p=>(p.barcode||'').toLowerCase()===q)||S.products.find(p=>p.name.toLowerCase()===q)||null;}
function workModal(t){
  const r=S.repairs.find(x=>x.talon===t); if(!r) return;
  const ws=talonWorkers(t), staff=S.users.filter(u=>u.active&&(u.role!=='owner'||u.id===S.cur));
  const rows=ws.length?ws:[{userId:r.masterId||'',amount:''},{userId:'',amount:''}];
  const opt=sel=>`<option value="">— tanlang —</option>${staff.map(u=>`<option value="${u.id}" ${u.id===sel?'selected':''}>${esc(u.name)}${u.kpi?` (KPI ${u.kpi}%)`:' (KPI yo\'q)'}</option>`).join('')}`;
  const row=w=>`<div class="row wkrow" style="flex-wrap:nowrap"><select class="wk_u" style="flex:2">${opt(w.userId)}</select><input class="wk_a num" type="number" min="0" step="any" placeholder="so'm" value="${w.amount||''}" style="flex:1"></div>`;
  modal(`<h3>Talon №${tn(t)} · ishni bo'lish</h3>
  <p class="small muted" style="margin:0 0 8px">Servis narxi: <b class="num">${fmt(r.feeUzs)}</b> so'm. Kim qancha summalik ish qilganini yozing — KPI shu summadan hisoblanadi (KPI yoqilmagan xodimga yozilmaydi). Qolgan summa hech kimga KPI bo'lmaydi.</p>
  <form id="workF" data-t="${t}" style="display:grid;gap:8px"><div id="wkRows" style="display:grid;gap:8px">${rows.map(row).join('')}</div>
  <button type="button" class="sm" id="wkAdd" style="justify-self:start">+ Yana usta</button>
  <div id="wkSum" class="small"></div>
  <div class="row" style="justify-content:flex-end">${ws.length?`<button type="button" class="ghost" id="wkClear">Bo'lishni bekor qilish</button>`:''}<button type="button" data-close>Yopish</button><button class="pri">Saqlash</button></div></form>
  <template id="wkTpl">${row({})}</template>`);
  wkCalc();
}
function wkCalc(){const el=document.getElementById('wkSum'), f=document.getElementById('workF'); if(!el||!f) return;
  const r=S.repairs.find(x=>x.talon===+f.dataset.t), sum=[...document.querySelectorAll('.wk_a')].reduce((a,x)=>a+(+x.value||0),0), left=(r?.feeUzs||0)-sum;
  el.innerHTML=`Ustalarga: <b class="num">${fmt(sum)}</b> · qolgan: <b class="num" style="${left<0?'color:#e5484d':''}">${left<0?'−':''}${fmt(Math.abs(left))}</b> so'm${left<0?' — servis narxidan oshib ketdi':''}`;}

/* ---------- Tovar rasmlari va ijtimoiy tarmoqqa post ---------- */
function postCaption(p){
  const c=lineOf(p.line), w=p.warranty||warLoad(p.id,p.line), parts=String(p.name).split('|').map(x=>x.trim()).filter(Boolean);
  return [`🆕 ${parts[0]}`,...parts.slice(1).map(x=>`▫️ ${x}`),'',`💰 Narxi: ${fmt(priceUzs(p))} so'm`,
    ...(w&&+w.n>0?[`🛡 Kafolat: ${warText(w.n,w.u)}`]:[]),...(p.qty>1?[`📦 Mavjud: ${p.qty} dona`]:[]),'',
    ...(c.phone?[`📞 ${c.phone}`]:[]),[c.telegram&&`✈️ ${c.telegram}`,c.instagram&&`📷 ${c.instagram}`].filter(Boolean).join(' · ')].join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
async function shareProduct(id){
  const p=S.products.find(x=>x.id===id); if(!p) return;
  if(adWait(p)) return;
  const text=postCaption(p);
  try{await navigator.clipboard.writeText(text);}catch{}
  let files=[];
  try{files=await Promise.all([...(p.videos||[]).map(u=>[u,'v']),...(p.photos||[]).map(u=>[u,'r'])].filter(([u])=>!adInfo(u,p)?.stale).slice(0,10).map(async([u,k],i)=>{const b=await fetch(u).then(r=>r.blob());return k==='v'?new File([b],`tovar-video-${i+1}.${/webm/.test(b.type)?'webm':/quicktime/.test(b.type)?'mov':'mp4'}`,{type:b.type||'video/mp4'}):new File([b],`tovar-${i+1}.jpg`,{type:b.type||'image/jpeg'});}));}catch{files=[];}
  if(files.length&&navigator.canShare?.({files})){
    try{await navigator.share({files,text});toast("Instagram'ni tanlang — matn nusxalangan, \"Joylashtirish\" (Вставить) qiling");return;}catch(e){if(e?.name==='AbortError')return;}
  }
  files.forEach(f=>{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000);});
  const ig=String(lineOf(p.line).instagram||'').replace(/^@/,'');
  modal(`<h3>Instagram uchun post</h3><p class="small muted">${files.length?`Rasm/videolar (${files.length} ta) yuklab olindi. `:''}Matn nusxalandi. Instagram'da yangi post oching, rasmlarni tanlang va matnni joylashtiring. Telefonda bu tugma rasmni to'g'ridan-to'g'ri Instagram'ga ulashadi.</p>
  <textarea readonly style="width:100%;min-height:180px">${esc(text)}</textarea>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button><button type="button" class="pri" data-openurl="https://www.instagram.com/${esc(ig)}">Instagram'ni ochish</button></div>`);
}
/* Narx o'zgarsa reklama rasm/videolari o'zi yangilanadi: fayl shu qurilmada qayta yig'iladi va bazaga qo'yiladi.
   Rahbar qurilmasi birinchi (8 soniya), boshqa xodimlarniki faqat u bajarmagan bo'lsa (90 soniyadan keyin). */
let adT=0, adRun=false, adVid=null; const adFail=new Map();
const adStale=p=>[...new Set([...(p.videos||[]),...(p.photos||[])])].filter(u=>{const a=adInfo(u,p); return a&&a.stale&&a.fix&&(a.ext!=='mp4'||adVid!==false)&&(adFail.get(u+priceKey(p))||0)<2;});
function adsSoon(ms){ clearTimeout(adT); if(!S||OFF||!canStock()||!navigator.onLine||!S.products.some(p=>!p.offline&&adStale(p).length)) return; adT=setTimeout(adsFix,ms??(owner()?8000:90000+Math.random()*60000)); }
function adWait(p){ if(!canStock()||!navigator.onLine||!adStale(p).length) return false; adsSoon(0); toast("Reklamadagi narx yangilanyapti — bir daqiqadan keyin qayta bosing"); return true; }
async function adsFix(){
  if(adRun||!S) return; adRun=true; let done=0;
  try{
    if(adVid===null) adVid=await canFixVideo();
    for(let i=0;i<400;i++){
      const p=S?.products.find(x=>!x.offline&&adStale(x).length); if(!p||!navigator.onLine) break;
      const url=adStale(p)[0], key=priceKey(p), a=adInfo(url,p);
      try{
        const get=async u=>{const r=await fetch(u); if(!r.ok) throw new Error('fayl '+r.status); return r.blob();};
        const src=await get(a.src).catch(()=>get(url)), out=a.ext==='mp4'?await fixVideo(src,key):await fixImage(src,key);
        // Saqlashdan oldin bazadagi oxirgi holat: narx yana o'zgargan yoki boshqa qurilma ulgurgan bo'lishi mumkin
        const cur=async()=>must0(await db.from('products').select('sell_usd,sell_uzs,photos,videos').eq('id',p.id).single());
        const fresh=r=>{Object.assign(p,{sellUsd:+r.sell_usd,sellUzs:r.sell_uzs==null?null:+r.sell_uzs,photos:(r.photos||[]).filter(Boolean),videos:(r.videos||[]).filter(Boolean)}); p.photo=p.photos[0]||p.photo; return priceKey(p)===key&&[...p.videos,...p.photos].includes(url);};
        if(!fresh(await cur())) continue;
        const path=`${p.id}/reklama-${a.n}-n${key}-${Date.now().toString(36)}.${a.ext}`;
        const {error}=await db.storage.from('products').upload(path,out,{contentType:a.ext==='mp4'?'video/mp4':'image/png',cacheControl:'31536000'}); if(error) throw error;
        const nu=db.storage.from('products').getPublicUrl(path).data.publicUrl;
        if(!fresh(await cur())){storageDrop(nu); continue;}
        const f=a.ext==='mp4'?'videos':'photos', arr=p[f].map(u=>u===url?nu:u);
        must0(await db.rpc('product_set_extra',{p_id:p.id,p:{[f]:arr}}));
        p[f]=arr; if(f==='photos') p.photo=arr[0]; if(a.derived) storageDrop(url); done++;
      }catch(e){ console.warn('reklama narxi',p.name,e); if(isNetErr(e)) break; const k=url+key; adFail.set(k,(adFail.get(k)||0)+1); }
    }
  } finally { adRun=false; }
  if(done) toast(`Reklamadagi narx yangilandi (${done} ta rasm/video)`);
}
let notifMon=null;
function vBildirish(){
  if(!owner()) return `<section class="panel"><div class="lock">Bu bo'lim faqat rahbar uchun.</div></section>`;
  const m=S.month||{}; const net=+m.net||0;
  const perm=('Notification' in window)?Notification.permission:'none';
  const lvl={good:'✅',bad:'🔻',info:'ℹ️'};
  return `<section class="panel"><h2>Shu oy holati · ${today().slice(0,7)}</h2>
    <div class="stats">
      <div class="stat"><div class="k">Savdo foydasi</div><div class="v">${fmt(+m.profit||0)}</div></div>
      <div class="stat"><div class="k">Remont daromadi</div><div class="v">${fmt(+m.repair_income||0)}</div></div>
      <div class="stat"><div class="k">Rasxodlar</div><div class="v">${fmt(+m.other_expenses||0)}</div></div>
      <div class="stat"><div class="k">Oyliklar</div><div class="v">${fmt(+m.salary||0)}</div></div>
      <div class="stat"><div class="k">Sof natija</div><div class="v ${net>=0?'pos':''}" style="${net<0?'color:#e5484d':''}">${net>=0?'+':'−'}${fmt(Math.abs(net))}</div></div></div>
    <p style="margin:10px 0 0;font-weight:700;font-size:17px">${net>=0?'✅ Bu oy plyusdasiz':'🔻 Bu oy minusdasiz'}</p>
    <p class="small muted" style="margin:4px 0 0">Har kuni soat 21:05 da kunlik va oy boshidan natija, oyning oxirgi kuni esa oy yakuni bildirishnomasi keladi. Oylik berilganda ham xabar tushadi.</p>
    ${perm==='default'?'<div class="row" style="margin-top:10px"><button class="sm pri" id="notifPerm">🔔 Telefon/kompyuterga bildirishnoma chiqsin</button></div>':perm==='denied'?'<p class="small muted">Brauzer bildirishnomalari bloklangan — brauzer sozlamalaridan ruxsat bering.</p>':''}
  </section>
  <section class="panel"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Bildirishnomalar</h2>
    ${S.notifs.some(n=>!n.read)?'<button class="sm" id="notifAll">Hammasini o\'qildi</button>':''}</div>
  <div class="row" style="justify-content:flex-end;margin:0 0 6px"><button type="button" class="sm" data-torder="1">🕒 ${timeOrder==='desc'?'Yangisi tepada':'Eskisi tepada'} ⇅</button></div>
  ${(timeOrder==='desc'?S.notifs:S.notifs.slice().reverse()).map(n=>`<div style="border:1px solid var(--line,#ddd);border-left:4px solid ${n.level==='good'?'#2bb673':n.level==='bad'?'#e5484d':'#6ea6ee'};border-radius:10px;padding:10px 12px;margin-bottom:8px;${n.read?'opacity:.75':''}">
    <div class="row" style="justify-content:space-between;flex-wrap:nowrap;gap:8px"><b>${n.read?'':'● '}${esc(n.title)}</b><span class="small muted num" style="white-space:nowrap">${dts(n.ts)}</span></div>
    ${n.body?`<div class="small" style="white-space:pre-line;margin-top:4px">${esc(n.body)}</div>`:''}
    <div class="row" style="justify-content:flex-end;margin-top:6px">${n.read?'':`<button class="sm" data-nread="${n.id}">O'qildi</button>`}<button class="sm ghost" data-ndel="${n.id}">✕</button></div></div>`).join('')||'<p class="muted">Hozircha bildirishnoma yo\'q. Birinchisi bugun 21:05 da keladi.</p>'}
  </section>`;
}
function sysNotify(n){
  try{
    if(!('Notification' in window)||Notification.permission!=='granted') return;
    const o={body:n.body||'',icon:'./icon-192.png',badge:'./icon-192.png',tag:'cm-'+n.id};
    navigator.serviceWorker?.getRegistration().then(r=>r?r.showNotification(n.title,o):new Notification(n.title,o)).catch(()=>{try{new Notification(n.title,o)}catch{}});
  }catch{}
}
function kConv(){
  const el=document.getElementById('k_conv'), sv=document.getElementById('k_sell')?.value; if(!el) return;
  if(sv===''||sv==null){el.textContent='';return;}
  el.textContent=kCur==='uzs'?`≈ $${(+sv/S.rate).toFixed(2)} · narx so'mda qat'iy qoladi`:`≈ ${fmt(Math.ceil(+sv*S.rate/1000)*1000)} so'm (kurs bo'yicha)`;
}
function setKCur(c){
  const prev=kCur; kCur=c; try{localStorage.setItem('comtech_kcur',c)}catch{}
  const sel=document.getElementById('k_cur'); if(sel) sel.value=c;
  for(const id of ['k_cost','k_sell']){const i=document.getElementById(id); if(!i) continue; i.step='any';
    if(i.value!==''&&prev!==c) i.value=c==='uzs'?Math.round(+i.value*S.rate/1000)*1000:(+i.value/S.rate).toFixed(2);}
  const a=document.getElementById('k_costL'),b=document.getElementById('k_sellL'); if(a) a.textContent=`Kelish narxi (${kSym()})`; if(b) b.textContent=`Sotish narxi (${kSym()})`;
  kConv();
}
/* ---------- kamera orqali shtrix-kod skanerlash ---------- */
let camStop=null;
async function camScan(onCode){
  if(!navigator.mediaDevices?.getUserMedia) return toast('Bu qurilmada kamera ochilmadi (HTTPS va brauzer ruxsati kerak)');
  modal(`<h3>Kamera bilan skanerlash</h3>
    <div style="position:relative;border-radius:12px;overflow:hidden;background:#000;aspect-ratio:4/3">
      <video id="camV" playsinline muted style="width:100%;height:100%;object-fit:cover"></video>
      <div style="position:absolute;left:8%;right:8%;top:50%;height:2px;background:#e5484d;box-shadow:0 0 8px #e5484d"></div></div>
    <p class="small muted" id="camMsg" style="margin:8px 0">Shtrix-kodni qizil chiziq ustiga to'g'rilang…</p>
    <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button></div>`);
  const video=document.getElementById('camV'); let stream=null, done=false, ctrl=null;
  const stop=()=>{done=true; try{ctrl?.stop()}catch{} stream?.getTracks().forEach(t=>t.stop()); camStop=null;};
  camStop=stop;
  const hit=(code)=>{ if(done||!code) return; stop(); try{navigator.vibrate?.(80)}catch{} closeModal(); onCode(String(code).trim()); };
  try{
    if('BarcodeDetector' in window){
      const det=new BarcodeDetector({formats:['ean_13','ean_8','code_128','code_39','upc_a','upc_e','qr_code','itf']});
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
      video.srcObject=stream; await video.play();
      const loop=async()=>{ if(done) return; try{const r=await det.detect(video); if(r[0]) return hit(r[0].rawValue);}catch{} setTimeout(loop,150); };
      loop();
    }else{
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader=new BrowserMultiFormatReader();
      ctrl=await reader.decodeFromConstraints({video:{facingMode:{ideal:'environment'}}},video,(res)=>{ if(res) hit(res.getText()); });
    }
  }catch(e){
    stop();
    const m=document.getElementById('camMsg');
    if(m) m.textContent=e?.name==='NotAllowedError'?'Kameraga ruxsat berilmadi. Brauzer manzil satridagi 🔒 belgisidan kameraga ruxsat bering.':e?.name==='NotFoundError'?'Kamera topilmadi. USB skaner ulang yoki kodni qo\'lda yozing.':'Kamera ochilmadi: '+(e?.message||e);
  }
}
// Shtrix-kod solishtirish: boshidagi nollar va EAN-13/UPC-A farqini hisobga oladi
const codeNorm = (c) => String(c || '').trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toUpperCase();
function findByCode(c) {
  const v = String(c || '').trim(); if (!v) return null;
  return S.products.find((p) => p.barcode === v) || S.products.find((p) => codeNorm(p.barcode) === codeNorm(v)) || null;
}
// Sotuvda qidirish: nomidagi har bir so'z yoki shtrix-kod bo'yicha (raqamlar ham, masalan 5070)
function findProducts(q){
  const words = String(q||'').toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
  return S.products.filter((p) => { const h = (p.name + ' ' + p.barcode).toLowerCase(); return words.every((w) => h.includes(w)); })
    .sort((a, b) => (b.qty > 0) - (a.qty > 0) || a.name.localeCompare(b.name));
}
/* Qidiruvdagi tovar videosi: ovozsiz, o'zi aylanadi. Fayl bir marta yuklanadi va qurilmada saqlanadi
   (sw.js shu nomli keshni o'chirmaydi) — trafik tejaladi, internetsiz ham chiqadi. */
const VID_CACHE = 'compmir-video-v1', VID_CACHE_MAX = 120;
const vidMem = new Map(); let vidRun = 0; const vidWait = [];
const vidSlot = () => vidRun < 3 ? (vidRun++, Promise.resolve()) : new Promise((r) => vidWait.push(r));
const vidFree = () => { const n = vidWait.shift(); if (n) n(); else vidRun--; };
async function vidFetch(url){
  const c = await (window.caches ? caches.open(VID_CACHE) : Promise.resolve(null)).catch(() => null);
  let r = c && await c.match(url).catch(() => null);
  if (!r) {
    r = await fetch(url); if (!r.ok) throw new Error('video ' + r.status);
    if (c) { try { await c.put(url, r.clone()); const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - VID_CACHE_MAX))) await c.delete(k); } catch {} }
  }
  return URL.createObjectURL(await r.blob());
}
function vidSrc(url, wanted){
  if (!vidMem.has(url)) {
    const p = vidSlot().then(async () => { try { return wanted() ? await vidFetch(url) : null; } finally { vidFree(); } });
    vidMem.set(url, p); p.then((x) => { if (!x) vidMem.delete(url); }, () => vidMem.delete(url));
  }
  return vidMem.get(url);
}
const vidPlay = (v) => { v.play()?.catch(() => {}); };
async function vidShow(v){
  v.dataset.on = '1';
  if (v.getAttribute('src')) return vidPlay(v);
  if (v.dataset.busy) return; v.dataset.busy = '1';
  const want = () => v.isConnected && v.dataset.on === '1';
  let u = null, err = false; try { u = await vidSrc(v.dataset.v, want); } catch { err = true; }
  delete v.dataset.busy;
  if (!v.isConnected) return;
  if (err) return v.closest('.sv').classList.add('err');
  if (u) { v.src = u; if (want()) vidPlay(v); } else if (want()) vidShow(v);
}
const vidIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) vidShow(e.target); else { e.target.dataset.on = ''; e.target.pause(); }
}), { rootMargin: '40px' }) : null;
// Oxirgi qo'shilgan video va birinchi (asosiy) rasm ko'rsatiladi. Ichidagi narx eskirgan-u tuzatib bo'lmasa — ko'rsatilmaydi
const adBad = (u, p) => { const a = adInfo(u, p); return !!a && a.stale && !a.fix; };
const suggUrls = (p) => [p.videos?.findLast((u) => !adBad(u, p)), (p.photos?.length ? p.photos : [p.photo]).find((u) => u && !adInfo(u, p)?.stale)];
function suggMedia(p){
  const [v, ph] = suggUrls(p);
  if (!v && !ph) return null;
  const el = document.createElement('span'); el.className = 'sv';
  if (!v) { el.classList.add('ok', 'pic'); el.style.backgroundImage = `url("${ph}")`; return el; }
  const m = document.createElement('video');
  m.muted = m.defaultMuted = m.loop = m.playsInline = true; m.setAttribute('playsinline', ''); m.disablePictureInPicture = true; m.dataset.v = v;
  m.addEventListener('playing', () => el.classList.add('ok'));
  if (adInfo(v, p)?.stale) {   // yangi fayl tayyor bo'lguncha to'g'ri narx video ustiga jonli chiziladi
    const c = document.createElement('canvas'); c.width = 540; c.height = 960; const x = c.getContext('2d'), key = priceKey(p); let at = -1;
    const step = () => { if (!m.isConnected && at >= 0) return; if (m.readyState >= 2 && m.currentTime !== at) { at = m.currentTime; x.drawImage(m, 0, 0, 540, 960); paintPrice(x, 540, 960, key); } if (!m.paused) requestAnimationFrame(step); };
    m.addEventListener('playing', () => loadFonts().then(step, step)); m.className = 'src'; el.append(c);
  }
  m.addEventListener('error', () => { el.classList.add('err'); });
  el.append(m); return el;
}
let suggT = 0;
function showSugg(q){
  const box = document.getElementById('sugg'); if (!box) return;
  const v = String(q||'').trim(); clearTimeout(suggT);
  const drop = (el) => { const m = el.querySelector?.('video'); if (m) { vidIO?.unobserve(m); m.dataset.on = ''; m.pause(); } el.remove(); };
  if (v.length < 2 || S.products.some((p) => p.barcode === v)) { [...box.children].forEach(drop); return; }
  const list = findProducts(v).slice(0, 10);
  if (!list.length) { [...box.children].forEach(drop); box.innerHTML = `<div class="small muted" style="padding:6px 8px">"${esc(v)}" bo'yicha tovar topilmadi</div>`; return; }
  // Yozish davomida ro'yxatda qolgan qatorlar qayta yaratilmaydi — videosi uzilmay aylanaveradi
  const old = new Map([...box.children].map((el) => [el.dataset.key, el]));
  const rows = list.map((p) => {
    const key = [p.id, ...suggUrls(p), priceKey(p)].join('|');
    let b = old.get(key);
    if (b) old.delete(key);
    else {
      b = document.createElement('button'); b.type = 'button'; b.dataset.add = p.id; b.dataset.key = key;
      const m = suggMedia(p); if (m) { b.classList.add('hasv'); b.append(m); }
      b.insertAdjacentHTML('beforeend', '<span class="si"></span>');
    }
    b.querySelector('.si').innerHTML = `<span>${esc(p.name)}${condTag(p)} <span class="muted small">· ${p.qty} dona</span></span><span class="num sp">${fmt(priceUzs(p))} so'm<div class="small muted">${usd(usdP(p))}</div></span>`;
    return b;
  });
  old.forEach(drop);
  rows.forEach((b, i) => { if (box.children[i] !== b) box.insertBefore(b, box.children[i] || null); b.classList.toggle('top', i === 0); });
  suggT = setTimeout(() => rows.forEach((b) => { const m = b.querySelector('video'); if (!m || !m.isConnected) return; if (vidIO) { vidIO.unobserve(m); vidIO.observe(m); } else vidShow(m); }), 250);
}
function payModal(id){
  const u=S.users.find(x=>x.id===id), p=payroll(u);
  modal(`<h3>${esc(u.name)}: oylik sozlamasi</h3><form id="payF" data-u="${u.id}" style="display:grid;gap:10px">
  <label>Oklad (so'm/oy)<input id="p_oklad" type="number" min="0" step="any" value="${u.oklad}" class="num"></label>
  <label>KPI foizi (%)<input id="p_kpi" type="number" min="0" max="100" step="any" value="${u.kpi}" class="num"></label>
  ${isSeller(u)?`<label>KPI qaysi summadan<select id="p_base"><option value="foyda" ${u.kpiBase==='foyda'?'selected':''}>Savdo foydasidan</option><option value="tushum" ${u.kpiBase==='tushum'?'selected':''}>Savdo tushumidan</option></select></label>`:'<p class="small muted" style="margin:0">Usta KPI: o\'zi topshirgan remontlar summasidan</p>'}
  <div style="display:grid;gap:6px"><div class="small muted">QAT'IY KPI — har bir sotilgan dona uchun (bu bo'lim sotuvlari foizli KPI ga kirmaydi; 0 — o'chiq)</div>
  ${lineKeys().filter(k=>k!=='servis').map(k=>{const x=fxAll(u)[k];return `<div class="row" style="flex-wrap:nowrap;align-items:flex-end"><label style="flex:1">${esc(lineNm(k))}: so'm / dona<input data-fxk="${k}" type="number" min="0" step="any" value="${x?x.amt:''}" placeholder="0" class="num"></label>
    <label class="row" style="text-transform:none;letter-spacing:0;font-size:14px;color:var(--fg);flex-wrap:nowrap;padding-bottom:8px"><input type="checkbox" data-fxon="${k}" ${!x||x.on?'checked':''} style="width:auto"> Yoqiq</label></div>`;}).join('')}</div>
  <label>Hozir to'lash (avans/oylik, so'm)<input id="p_pay" type="number" min="0" step="any" placeholder="Qoldiq: ${fmt(p.left)}" class="num"></label>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
}

/* ---------- modal / role ---------- */
function modal(html){document.getElementById('modalRoot').innerHTML=`<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;}
function closeModal(){camStop?.();document.getElementById('modalRoot').innerHTML='';}
/* ---------- YANGI: kam qoldiq, tahlil, kafolat, kanal, avtomatlar ---------- */
const FT=()=>S.features||{};
const lowThr=p=>p.minQty!=null?p.minQty:(+(FT().minQty||{})[p.line]||0);
const isLow=p=>p.qty<lowThr(p);
let oLow=false, oZero=false;
const lineNm=k=>({noutbuk:'Noutbuklar',kompyuter:'Kompyuter / qismlar',servis:'Servis'}[k]||lineTitle(k));
function warEnd(ts,w){const d=new Date(ts); const n=+w?.n||0; if(w?.u==='kun') d.setDate(d.getDate()+n); else if(w?.u==='yil') d.setFullYear(d.getFullYear()+n); else d.setMonth(d.getMonth()+n); return d;}
const addD=(x,n)=>{const y=new Date(x+'T12:00:00Z');y.setUTCDate(y.getUTCDate()+n);return y.toISOString().slice(0,10);};

/* Tahlil */
let anPeriod='week', anFrom='', anTo='', anData=null, anKey='';
function anRange(){const t=today(), dow=(new Date(t+'T12:00:00Z').getUTCDay()+6)%7;
  if(anPeriod==='week') return [addD(t,-dow),t];
  if(anPeriod==='pweek') return [addD(t,-dow-7),addD(t,-dow-1)];
  if(anPeriod==='month') return [t.slice(0,8)+'01',t];
  if(anPeriod==='pmonth'){const e=addD(t.slice(0,8)+'01',-1); return [e.slice(0,8)+'01',e];}
  if(anPeriod==='d30') return [addD(t,-29),t];
  const f=anFrom||addD(t,-6), to=anTo||t; return f<=to?[f,to]:[to,f];}
function hbar(v,max,color){return `<div style="display:flex;align-items:center;gap:8px"><div style="height:9px;border-radius:3px;background:${color||'var(--accent)'};width:${max>0?Math.max(0,v/max*100).toFixed(1):0}%;min-width:${v>0?2:0}px"></div><span class="num small" style="white-space:nowrap">${fmt(v)}</span></div>`;}
function vTahlil(){
  if(!owner()) return `<section class="panel"><div class="lock">Bu bo'lim faqat rahbar uchun.</div></section>`;
  const [f,t]=anRange(), key=f+'|'+t;
  if(anKey!==key){anKey=key; anData=null; Promise.resolve(db.rpc('analytics',{p_from:f,p_to:t})).then(({data,error})=>{ if(anKey!==key) return; anData=error?{error:error.message}:data; if(tab==='tahlil') keepScroll(render);}, (e)=>{anData={error:String(e?.message||e)}; if(tab==='tahlil') keepScroll(render);});}
  const P=[['week','Bu hafta'],['pweek',"O'tgan hafta"],['month','Bu oy'],['pmonth',"O'tgan oy"],['d30','Oxirgi 30 kun'],['custom','Boshqa davr']];
  const head=`<section class="panel"><div class="row" style="gap:6px;flex-wrap:wrap">${P.map(([k,n])=>`<button type="button" class="sm ${anPeriod===k?'pri':''}" data-anp="${k}">${n}</button>`).join('')}</div>
    ${anPeriod==='custom'?`<div class="row" style="margin-top:10px;gap:8px"><input type="date" id="anFrom" value="${f}" style="width:auto"><span>—</span><input type="date" id="anTo" value="${t}" style="width:auto"></div>`:''}
    <p class="small muted" style="margin:8px 0 0">Davr: <b class="num">${dmy(f)} — ${dmy(t)}</b>. Har dushanba haftalik, har oyning 1-kuni oylik tahlil Telegram guruhga ham keladi.</p></section>`;
  if(!anData) return head+`<section class="panel"><p class="muted">Yuklanmoqda…</p></section>`;
  if(anData.error) return head+`<section class="panel"><div class="lock">${esc(anData.error)}</div></section>`;
  const a=anData, T=a.totals||{}, days=a.days||[];
  const mx=Math.max(1,...days.map(d=>Math.max(+d.revenue,+d.repair+(+d.vend||0),+d.expenses)));
  const W=['Du','Se','Cho','Pa','Ju','Sha','Ya'];
  const lab=d=>days.length<=7?W[(new Date(d+'T12:00:00Z').getUTCDay()+6)%7]:d.slice(8,10);
  const chart=`<div style="display:flex;align-items:flex-end;gap:${days.length>20?2:6}px;height:190px;padding:8px 0;border-bottom:1px solid var(--line)">
    ${days.map(d=>`<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%" title="${dmy(d.d)}\nSotuv: ${fmt(d.revenue)}\nRemont: ${fmt(d.repair)}${+d.vend?`\nAvtomat: ${fmt(d.vend)}`:''}\nRasxod: ${fmt(d.expenses)}">
      <div style="display:flex;align-items:flex-end;gap:1px;width:100%;height:100%;justify-content:center">
        <div style="flex:1;max-width:16px;background:#2bb673;border-radius:3px 3px 0 0;height:${(+d.revenue/mx*100).toFixed(1)}%"></div>
        <div style="flex:1;max-width:16px;background:#6ea6ee;border-radius:3px 3px 0 0;height:${((+d.repair+(+d.vend||0))/mx*100).toFixed(1)}%"></div>
        <div style="flex:1;max-width:16px;background:#f07d81;border-radius:3px 3px 0 0;height:${(+d.expenses/mx*100).toFixed(1)}%"></div></div></div>`).join('')}</div>
    <div style="display:flex;gap:${days.length>20?2:6}px">${days.map(d=>`<div class="small muted num" style="flex:1;min-width:0;text-align:center;overflow:hidden">${lab(d.d)}</div>`).join('')}</div>
    <div class="row small" style="gap:14px;margin-top:6px"><span><i style="display:inline-block;width:10px;height:10px;background:#2bb673;border-radius:2px"></i> Sotuv</span><span><i style="display:inline-block;width:10px;height:10px;background:#6ea6ee;border-radius:2px"></i> Remont${+T.vend?' + avtomat':''}</span><span><i style="display:inline-block;width:10px;height:10px;background:#f07d81;border-radius:2px"></i> Rasxod</span></div>`;
  const med=i=>['🥇','🥈','🥉'][i]||(i+1)+'.';
  const prodRows=(list)=>list.map((x,i)=>`<tr><td>${med(i)}</td><td>${esc(x.name)}<div><span class="chip" style="font-size:11px;padding:1px 8px">${esc(lineNm(x.line))}</span></div></td><td class="r num">${x.qty}</td><td class="r num">${fmt(x.revenue)}</td><td class="r num">${fmt(x.profit)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">Bu davrda sotuv yo\'q</td></tr>';
  const lmx=Math.max(1,...(a.lines||[]).map(x=>+x.revenue)), smx=Math.max(1,...(a.sellers||[]).map(x=>+x.revenue)), mmx=Math.max(1,...(a.masters||[]).map(x=>+x.income));
  const ec=Object.entries(a.exp_cats||{}).sort((x,y)=>y[1]-x[1]), emx=Math.max(1,...ec.map(x=>+x[1]));
  return head+`<section class="panel"><div class="stats">
      <div class="stat"><div class="k">Savdo tushumi</div><div class="v">${fmt(T.revenue)}</div><div class="small muted">${T.sales||0} ta chek</div></div>
      <div class="stat"><div class="k">Savdo foydasi</div><div class="v pos">${fmt(T.profit)}</div></div>
      <div class="stat"><div class="k">Remont</div><div class="v">${fmt(T.repair)}</div><div class="small muted">qabul ${a.repairs_in||0} ta</div></div>
      ${+T.vend?`<div class="stat"><div class="k">Avtomatlar</div><div class="v">${fmt(T.vend)}</div></div>`:''}
      <div class="stat"><div class="k">Rasxod</div><div class="v">−${fmt(T.expenses)}</div></div>
      <div class="stat"><div class="k">Sof foyda</div><div class="v ${+T.net>=0?'pos':''}" style="${+T.net<0?'color:#e5484d':''}">${fmt(T.net)}</div></div></div>
    <div style="margin-top:14px">${chart}</div></section>
  <section class="panel"><h2>Eng ko'p sotilgan tovarlar</h2><div class="tbl"><table><thead><tr><th></th><th>Tovar</th><th class="r">Soni</th><th class="r">Tushum</th><th class="r">Foyda</th></tr></thead><tbody>${prodRows(a.top||[])}</tbody></table></div></section>
  <section class="panel"><h2>Eng foydali tovarlar</h2><div class="tbl"><table><thead><tr><th></th><th>Tovar</th><th class="r">Soni</th><th class="r">Tushum</th><th class="r">Foyda</th></tr></thead><tbody>${prodRows(a.top_profit||[])}</tbody></table></div></section>
  <section class="panel"><h2>Bo'limlar</h2><div class="tbl"><table><thead><tr><th>Bo'lim</th><th class="r">Soni</th><th style="width:40%">Tushum</th><th class="r">Foyda</th></tr></thead><tbody>
    ${(a.lines||[]).map((x,i)=>`<tr><td>${i===0?'🏆 ':''}${esc(lineNm(x.line))}</td><td class="r num">${x.qty}</td><td>${hbar(+x.revenue,lmx)}</td><td class="r num">${fmt(x.profit)}</td></tr>`).join('')||'<tr><td colspan="4" class="muted">—</td></tr>'}</tbody></table></div></section>
  <section class="panel"><h2>Sotuvchilar</h2><div class="tbl"><table><thead><tr><th>Xodim</th><th class="r">Cheklar</th><th class="r">Dona</th><th style="width:40%">Tushum</th><th class="r">Foyda</th></tr></thead><tbody>
    ${(a.sellers||[]).map((x,i)=>`<tr><td>${med(i)} ${esc(x.name||'—')}</td><td class="r num">${x.sales}</td><td class="r num">${x.qty}</td><td>${hbar(+x.revenue,smx)}</td><td class="r num">${fmt(x.profit)}</td></tr>`).join('')||'<tr><td colspan="5" class="muted">—</td></tr>'}</tbody></table></div></section>
  <section class="panel"><h2>Ustalar</h2><div class="tbl"><table><thead><tr><th>Usta</th><th class="r">Topshirilgan</th><th style="width:45%">Summa</th></tr></thead><tbody>
    ${(a.masters||[]).map((x,i)=>`<tr><td>${med(i)} ${esc(x.name)}</td><td class="r num">${x.cnt}</td><td>${hbar(+x.income,mmx,'#6ea6ee')}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">Bu davrda topshirilgan remont yo\'q</td></tr>'}</tbody></table></div></section>
  ${ec.length?`<section class="panel"><h2>Rasxodlar turi bo'yicha</h2><div class="tbl"><table><tbody>${ec.map(([k,v])=>`<tr><td>${esc(CATS[k]||k)}</td><td style="width:60%">${hbar(+v,emx,'#f07d81')}</td></tr>`).join('')}</tbody></table></div></section>`:''}`;
}

/* Kafolat bazasi */
let wQuery='', wData=null, wLoading=false;
async function warSearch(q){wQuery=q.trim(); if(!wQuery) return; wLoading=true; wData=null; keepScroll(render);
  try{wData=await must(db.rpc('warranty_lookup',{p_code:wQuery}));}catch(e){wData={error:e?.message||String(e)};}
  wLoading=false; if(tab==='kafolat') keepScroll(render);}
function warBadge(ts,w){const n=+w?.n||0; if(!n) return `<span class="chip">Kafolatsiz</span>`;
  const end=warEnd(ts,w), left=Math.ceil((end-nowFix())/864e5);
  return left>=0?`<span class="chip ok">✅ Kafolat amalda · ${left} kun qoldi</span>`:`<span class="chip bad">❌ Kafolat tugagan (${-left} kun oldin)</span>`;}
function vKafolat(){
  const d=wData;
  const res=wLoading?'<section class="panel"><p class="muted">Qidirilmoqda…</p></section>':!d?'':d.error?`<section class="panel"><div class="lock">${esc(d.error)}</div></section>`:
   (!d.sales.length&&!d.products.length&&!d.repairs.length)?`<section class="panel"><p class="muted">“${esc(wQuery)}” bo'yicha hech narsa topilmadi.</p></section>`:
   `${d.sales.length?`<section class="panel"><h2>Sotilgan (${d.sales.length})</h2>${d.sales.map(s=>{const ts=ms(s.ts), w=s.warranty;return `<div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px">
      <div class="row" style="justify-content:space-between;gap:8px"><b>${esc(s.name)}</b>${s.returned>=s.qty?'<span class="chip warn">↩️ Qaytarilgan</span>':warBadge(ts,w)}</div>
      <div class="small" style="margin-top:6px;line-height:1.7">🗓 Sotilgan: <b class="num">${dts(ts)}</b> · chek №${s.no}<br>
      🛡 Kafolat: <b>${warText(w?.n,w?.u)||"yo'q"}</b>${+w?.n?` · <b class="num">${dS(warEnd(ts,w))}</b> gacha`:''}<br>
      👤 Mijoz: ${s.client_name?esc(s.client_name)+' · ':''}<span class="num">${esc(s.client_phone||'— (yozilmagan)')}</span><br>
      🧑‍💼 Sotuvchi: ${esc(s.seller||'—')} · ${s.qty} dona × ${fmt(s.price_uzs)} so'm${s.returned?` · qaytarilgan: ${s.returned}`:''}</div></div>`;}).join('')}</section>`:''}
   ${d.products.length&&!d.sales.length?`<section class="panel"><h2>Ombordagi tovar</h2>${d.products.map(p=>`<p style="margin:0 0 6px"><b>${esc(p.name)}</b><br><span class="small muted">Hali sotilmagan · omborda ${p.qty} dona · kafolat ${warText(p.warranty?.n,p.warranty?.u)||"yo'q"}</span></p>`).join('')}</section>`:''}
   ${d.repairs.length?`<section class="panel"><h2>Remontga kelgan (seriya bo'yicha)</h2>${d.repairs.map(r=>`<p style="margin:0 0 8px"><b>№${tn(r.talon)}</b> · ${esc(r.device)} ${esc(r.model||'')} · <span class="status s-${r.status}">${stName(r.status)}</span><br><span class="small muted">${dts(ms(r.ts))} · ${esc(r.client_name)} ${esc(r.client_phone)} · ${esc(r.problem)}</span></p>`).join('')}</section>`:''}`;
  return `<section class="panel"><h2>Kafolatni tekshirish</h2>
    <form id="warF" class="row" style="flex-wrap:nowrap;gap:6px"><input id="w_q" value="${esc(wQuery)}" placeholder="Shtrix-kod yoki seriya raqami" autocomplete="off" style="flex:1;min-width:0"><button type="button" class="sm" data-cam="w_q" title="Kamera bilan skanerlash">📷</button><button class="pri">Qidirish</button></form>
    <p class="small muted" style="margin:8px 0 0">Tovar etiketkasidagi shtrix-kodni skanerlang (USB skaner yoki 📷): kimga, qachon sotilgani va kafolat qachon tugashi chiqadi. Remontga kelgan qurilma seriya raqami bo'yicha ham topiladi.</p></section>${res}`;
}

/* Tovar: rasm, kafolat, kam qoldiq chegarasi, kanalga joylash */
async function uploadPhoto(file,pid){
  const url=URL.createObjectURL(file);
  const img=await new Promise((res,rej)=>{const i=new Image(); i.onload=()=>res(i); i.onerror=()=>rej(new Error("Rasmni o'qib bo'lmadi")); i.src=url;});
  const k=Math.min(1,1280/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url);
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',0.85));
  const path=`${pid}/${Date.now()}.jpg`;
  const {error}=await db.storage.from('products').upload(path,blob,{contentType:'image/jpeg'}); if(error) throw error;
  return db.storage.from('products').getPublicUrl(path).data.publicUrl;
}
const VID_MAX=3, VID_MB=20;
function vidCheck(file){
  if(!file) return;
  if(!/^video\//.test(file.type||'')&&!/\.(mp4|mov|webm|m4v)$/i.test(file.name||'')) throw new Error(`"${file.name}" video emas`);
  if(file.size>VID_MB*1024*1024) throw new Error(`"${file.name}" ${(file.size/1048576).toFixed(1)} MB — video ${VID_MB} MB dan oshmasin (Telegram kanal shunchagacha qabul qiladi). Telefonda qisqaroq yoki sifatini pasaytirib saqlang.`);
}
async function uploadVideo(file,pid){
  vidCheck(file);
  if(!navigator.onLine) throw new Error("📴 Video yuklash uchun internet kerak");
  const ext=(/\.(mp4|mov|webm|m4v)$/i.exec(file.name||'')?.[1]||'mp4').toLowerCase(), type=file.type||(ext==='webm'?'video/webm':ext==='mov'?'video/quicktime':'video/mp4');
  const path=`${pid}/v${Date.now()}.${ext==='m4v'?'mp4':ext}`;
  const {error}=await db.storage.from('products').upload(path,file,{contentType:type,cacheControl:'31536000'}); if(error) throw error;
  return db.storage.from('products').getPublicUrl(path).data.publicUrl;
}
/* Ochiq URL dan papkadagi fayl yo'lini topib o'chiradi (xato bo'lsa jim — ro'yxatdan baribir olib tashlangan) */
function storageDrop(url){
  const m=/\/storage\/v1\/object\/public\/products\/(.+)$/.exec(String(url||'')); if(!m) return;
  db.storage.from('products').remove([decodeURIComponent(m[1])]).catch(()=>{});
}
function pExtraModal(id){
  const p=S.products.find(x=>x.id===id); if(!p) return;
  const w=p.warranty||warLoad(p.id,p.line), ch=(FT().channels||{})[p.line]||'', last=(S.chPosts||[]).find(c=>c.productId===id);
  modal(`<h3>${esc(p.name)}</h3><form id="pxF" data-p="${id}" class="form">
    <div class="full"><div class="small muted" style="margin-bottom:6px">RASMLAR (${(p.photos||[]).length}/10) — birinchisi asosiy; Telegram kanalga albom bo'lib ketadi</div>
      <div class="phgal" id="pxGal">${(p.photos||[]).map((u,i)=>`<div class="ph ${i?'':'main'}" style="background-image:url('${esc(u)}')"><button type="button" class="phx" data-phdel="${id}" data-i="${i}" title="O'chirish">✕</button>${i?`<button type="button" class="phm" data-phmain="${id}" data-i="${i}" title="Asosiy qilish">★</button>`:''}</div>`).join('')||'<span class="small muted">Hali rasm yo\'q</span>'}</div>
      <label style="margin-top:8px">Rasm qo'shish (bir nechtasini tanlash mumkin)<input id="px_file" type="file" accept="image/*" multiple><span class="small muted" style="text-transform:none;letter-spacing:0">Telefonda kamera bilan suratga olish mumkin. "Saqlash" bosilganda yuklanadi.</span></label><div id="px_prev" class="phgal"></div></div>
    <div class="full"><div class="small muted" style="margin-bottom:6px">VIDEOLAR (${(p.videos||[]).length}/${VID_MAX}) — mp4, Instagram story (1080×1920) ham bo'ladi; ${VID_MB} MB gacha. Telegram kanalga rasmlar bilan birga ketadi</div>
      <div class="vidgal" id="pxVid">${(p.videos||[]).map((u,i)=>`<div class="vd"><video src="${esc(u)}" controls playsinline preload="metadata"></video><div class="row" style="gap:6px;justify-content:center"><label class="btnlike sm" title="Boshqa video bilan almashtirish">↻ Almashtirish<input type="file" accept="video/*" data-vrep="${id}" data-i="${i}" hidden></label><button type="button" class="sm" data-vdel="${id}" data-i="${i}" title="O'chirish">✕ O'chirish</button></div></div>`).join('')||'<span class="small muted">Hali video yo\'q</span>'}</div>
      ${(p.videos||[]).length<VID_MAX?`<label style="margin-top:8px">Video qo'shish<input id="px_vid" type="file" accept="video/*" ${VID_MAX-(p.videos||[]).length>1?'multiple':''}><span class="small muted" style="text-transform:none;letter-spacing:0">Telefonda kamera bilan olish ham mumkin. "Saqlash" bosilganda yuklanadi. Internet kerak.</span></label><div id="px_vprev" class="vidgal"></div>`:''}</div>
    <label>Holati<select id="px_cond">${condOpts(p.cond)}</select></label>
    ${warFields('px',w)}
    <label>Kam qolganda ogohlantirish: shundan kam bo'lsa<input id="px_min" type="number" min="0" step="1" value="${p.minQty??''}" placeholder="Bo'lim bo'yicha: ${+(FT().minQty||{})[p.line]||0}" class="num"><span class="small muted" style="text-transform:none;letter-spacing:0">0 — bu tovar uchun ogohlantirmaslik</span></label>
    <div class="full row" style="justify-content:space-between;gap:8px"><span class="row" style="gap:8px">${ch?`<button type="button" data-chpost="${id}">📢 Telegram: ${esc(ch)}</button>`:`<span class="small muted">Bu bo'lim uchun Telegram kanal yozilmagan${owner()?' (Sozlamalar → Avtomatik xabarlar va kanallar)':''}</span>`}<button type="button" data-share="${id}" title="Rasm va tayyor matn — Instagram yoki boshqa ilovaga">📷 Instagram'ga post</button></span>
      <span class="row"><button type="button" data-close>Yopish</button><button class="pri">Saqlash</button></span></div>
    ${last?`<p class="small muted full" style="margin:0">Kanalga oxirgi joylash: ${last.postedTs?dts(last.postedTs)+' ✅':last.error?'❌ '+esc(last.error):'navbatda — 5 daqiqa ichida joylanadi'}</p>`:''}</form>`);
}

/* Davomat: Telegram orqali keldi/ketdi — oy bo'yicha ishlagan soat */
let davMon='';
function vDavomat(){
  const mon=davMon||today().slice(0,7), hm=t=>t?new Date(t).toLocaleTimeString('ru-RU',{timeZone:'Asia/Tashkent',hour:'2-digit',minute:'2-digit'}):'';
  const mins=t=>{const d=new Date(new Date(t).toLocaleString('en-US',{timeZone:'Asia/Tashkent'}));return d.getHours()*60+d.getMinutes();};
  const hmm=m=>m==null?'—':`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.round(m%60)).padStart(2,'0')}`;
  const dur=m=>`${Math.floor(m/60)} soat ${Math.round(m%60)} daq`;
  const users=S.users.filter(u=>u.active);
  const rows=users.map(u=>{const L=(S.att||[]).filter(a=>a.user_id===u.id&&a.day.startsWith(mon)), t=(S.att||[]).find(a=>a.user_id===u.id&&a.day===today());
    const full=L.filter(a=>!a.off&&a.came_at&&a.left_at), min=full.reduce((x,a)=>x+Math.max(0,(Date.parse(a.left_at)-Date.parse(a.came_at))/60000),0);
    const came=L.filter(a=>a.came_at).map(a=>mins(a.came_at)), left=L.filter(a=>a.left_at).map(a=>mins(a.left_at)), avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
    return `<tr><td class="who">${esc(u.name)}</td>
      <td>${t?t.off?'🏖 yo\'q':`${hm(t.came_at)||'?'} – ${hm(t.left_at)||'…'}`:'—'}</td>
      <td class="r num">${full.length}</td><td class="r num"><b>${dur(min)}</b></td><td class="r num">${hmm(avg(came))}</td><td class="r num">${hmm(avg(left))}</td>
      <td class="r num">${L.filter(a=>a.off).length||''}</td><td class="r num">${L.filter(a=>!a.off&&a.came_at&&!a.left_at&&a.day!==today()).length||''}</td>
      <td><input data-tgid="${u.id}" value="${esc(u.tgId||'')}" placeholder="Telegram ID" inputmode="numeric" style="width:130px;padding:6px 8px" class="num"></td></tr>`;}).join('');
  const months=[...new Set([today().slice(0,7),...(S.att||[]).map(a=>a.day.slice(0,7))])].sort().reverse();
  return `<section class="panel"><h2>🕘 Davomat · ishlagan vaqt <select id="davMon" style="width:auto;margin-left:auto">${months.map(m=>`<option ${m===mon?'selected':''}>${m}</option>`).join('')}</select></h2>
  <div class="tbl"><table><thead><tr><th>Xodim</th><th>Bugun</th><th class="r">To'liq kun</th><th class="r">Ishlagan</th><th class="r">O'rt. keldi</th><th class="r">O'rt. ketdi</th><th class="r">Yo'q</th><th class="r">Ketish yozilmagan</th><th>Telegram ID</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p class="small muted" style="margin:8px 0 0">Guruhda 09:30 va 13:00 da "nechida keldingiz?", 19:00 da "nechida ketyapsiz?" so'raladi (har kimga alohida). Xodim o'zi istalgan vaqtda <b>/kelish</b>, <b>/ketish</b>, <b>/davomat</b> yozishi mumkin. Telegram ID'ni xodim botga /id yozib biladi.</p></section>`;
}
/* Sozlamalar: avtomatik xabarlar va kanallar */
function featPanel(){
  const f=FT(), sl=lineKeys().filter(k=>k!=='servis'), ck='class="full row" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--fg);flex-wrap:nowrap;align-items:flex-start"';
  return `<section class="panel"><h2>Avtomatik xabarlar va kanallar</h2><form id="featF" class="form">
    <label ${ck}><input type="checkbox" id="ft_low" ${f.lowStock!==false?'checked':''} style="width:auto"> Tovar kam qolganda Telegram guruhga va "Bildirishnoma"ga xabar ("buyurtma qilish kerak")</label>
    ${sl.map(k=>`<label>${esc(lineNm(k))}: shundan kam qolsa<input id="ft_min_${k}" type="number" min="0" step="1" value="${+(f.minQty||{})[k]||0}" class="num"></label>`).join('')}
    <p class="full small muted" style="margin:0">0 — bu bo'lim uchun ogohlantirish yo'q (masalan, har biri bittadan bo'lgan noutbuklar). Har bir tovarga alohida chegara: Ombor → 📷 tugmasi.</p>
    <label ${ck}><input type="checkbox" id="ft_diag" ${f.diagAsk!==false?'checked':''} style="width:auto"> Ustaxona nazorati: qabul qilingan qurilmalar bo'yicha guruhga "Diagnostika qildingizmi?" so'rovi (javob bo'lmasa har 30 daqiqada qayta)</label>
    <label>So'rov vaqti: dan<input id="ft_askFrom" type="time" value="${esc(f.askFrom||'09:00')}"></label>
    <label>gacha<input id="ft_askTo" type="time" value="${esc(f.askTo||'20:00')}"></label>
    <label ${ck}><input type="checkbox" id="ft_lunch" ${f.lunchAsk!==false?'checked':''} style="width:auto"> Har kuni guruhga "🍽 Bugun abedga necha kishi?" (javob bo'lmaguncha har 30 daqiqada)</label>
    <label>Abed so'rovi soat<input id="ft_lunchFrom" type="time" value="${esc(f.lunchFrom||'11:00')}"></label>
    <label ${ck}><input type="checkbox" id="ft_att" ${f.attendAsk!==false?'checked':''} style="width:auto"> Davomat: guruhda har bir xodimga alohida "soat nechida keldingiz?" va "nechida ketyapsiz?" (xodim shaxsiy Telegramiga bugungi vaqti va oy jami keladi)</label>
    ${(()=>{const sl=f.attSlots||[['09:30','keldi'],['13:00','keldi'],['19:00','ketdi']];return `<label>1-so'rov (keldi)<input id="ft_s1" type="time" value="${esc(sl[0]?.[0]||'09:30')}"></label><label>2-so'rov (keldi)<input id="ft_s2" type="time" value="${esc(sl[1]?.[0]||'13:00')}"></label><label>3-so'rov (ketdi)<input id="ft_s3" type="time" value="${esc(sl[2]?.[0]||'19:00')}"></label>`;})()}
    <label ${ck}><input type="checkbox" id="ft_week" ${f.weekly!==false?'checked':''} style="width:auto"> Har dushanba 09:00 da haftalik tahlil (guruhga va shu yerga)</label>
    <label ${ck}><input type="checkbox" id="ft_month" ${f.monthly!==false?'checked':''} style="width:auto"> Har oyning 1-kuni 09:00 da oylik tahlil</label>
    <label ${ck}><input type="checkbox" id="ft_post" ${f.autoPost?'checked':''} style="width:auto"> Kirim qilingan yangi tovar Telegram kanalga avtomatik joylansin (rasm, narx, kafolat bilan)</label>
    ${sl.map(k=>`<label>${esc(lineNm(k))} kanali<input id="ft_ch_${k}" value="${esc((f.channels||{})[k]||'')}" placeholder="@kanal_nomi"></label>`).join('')}
    <p class="full note" style="margin:0">Kanalga joylash uchun botni kanalga <b>administrator</b> qilib qo'shing (Kanal → Administratorlar → Admin qo'shish → botni toping → "Xabar joylash" ruxsati). Kirimdan keyin 10 daqiqa kutiladi — shu vaqtda Ombor → 📷 orqali rasm qo'shib ulgurasiz. Qo'lda ham joylash mumkin.</p>
    <h3 class="full" style="margin:6px 0 0">Odatiy kafolat muddati</h3>
    ${lineKeys().map(k=>{const w=(f.warranty||{})[k]||warDefault(k);return `<label>${esc(lineNm(k))}<span class="row" style="flex-wrap:nowrap"><input id="ft_wn_${k}" type="number" min="0" max="999" value="${+w.n||0}" class="num" style="width:90px"><select id="ft_wu_${k}" style="width:auto">${Object.keys(WAR_U).map(u=>`<option value="${u}" ${u===w.u?'selected':''}>${WAR_U[u]}</option>`).join('')}</select></span></label>`;}).join('')}
    <p class="full small muted" style="margin:0">Sotilgan har bir tovarga sotuv paytida kafolat yoziladi: tovarning o'zidagi muddat (etiketkada tanlangan), bo'lmasa shu odatiy muddat.</p>
    <div class="full row"><button class="pri">Saqlash</button></div></form></section>`;
}

/* ---------- render & events ---------- */
const views={tahlil:vTahlil,kafolat:vKafolat,nasiya:vNasiya,qarz:vQarz,rasxod:vRasxod,ijara:vIjara,mening:vMening,xodimlar:vXodimlar,sotuv:vSotuv,ombor:vOmbor,ustaxona:vUstaxona,mijozlar:vMijozlar,hisobot:vHisobot,sozlamalar:vSozlamalar,bildirish:vBildirish};
function render(){
  header();
  document.getElementById('main').innerHTML=views[tab]();
  const rf=document.getElementById('rFilter'); if(rf) rf.value=rFilter;
  const df=document.getElementById('dFilter'); if(df) df.value=dFilter;
  const nf=document.getElementById('nFilter'); if(nf) nf.value=nFilter;
  const ps=document.getElementById('pay'); if(ps&&[...ps.options].some(o=>o.value===payMode)) ps.value=payMode; else payMode='naqd';
  enhanceTables();
}
/* ---------- Jadval ustunlari bo'yicha saralash (sarlavhani bosish: o'sish / kamayish) ---------- */
const SORT_KEY='comtech_sort';
let sortState=(()=>{try{localStorage.removeItem(SORT_KEY);return JSON.parse(sessionStorage.getItem(SORT_KEY))||{};}catch{return {};}})();
function sortSave(){try{sessionStorage.setItem(SORT_KEY,JSON.stringify(sortState));}catch{}}
function cellKey(td){
  if(!td) return '';
  if(td.dataset.sort!=null) return td.dataset.sort;
  const sel=td.querySelector('select'); if(sel) return sel.options[sel.selectedIndex]?.text||'';
  const inp=td.querySelector('input'); if(inp) return inp.value;
  for(const n of td.childNodes){const t=n.textContent.trim(); if(t) return t;}
  return '';
}
function sortVal(s){
  s=String(s).trim();
  const d=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/);
  if(d) return [0,+(d[3]+d[2].padStart(2,'0')+d[1].padStart(2,'0')+(d[4]||'0').padStart(2,'0')+(d[5]||'00'))];
  const n=s.replace(/^[№#]\s*/,'').replace(/[\s\u00a0]/g,'').match(/^[-−]?\d+(?:[.,]\d+)?/);
  if(n) return [0,parseFloat(n[0].replace('−','-').replace(',','.'))];
  return [1,s.toLowerCase()];
}
// Vaqt bo'yicha tartib: barcha bo'limlarda "yangisi tepada" yoki "eskisi tepada"
let timeOrder=(()=>{try{return localStorage.getItem('comtech_torder')||'desc'}catch{return 'desc'}})();
function rowTimeKey(r){
  if(r.dataset&&r.dataset.ts&&+r.dataset.ts) return String(+r.dataset.ts).padStart(15,'0');
  if(r.closest('table')?.querySelector('tr[data-ts]')) return null;
  const t=r.textContent||''; const d=t.match(/(\d{2})\.(\d{2})\.(\d{4})/), h=t.match(/(?:^|[^\d])(\d{2}):(\d{2})(?::(\d{2}))?(?!\d)/);
  if(!d&&!h) return null;
  return (d?d[3]+d[2]+d[1]:'00000000')+(h?h[1]+h[2]+(h[3]||'00'):'000000');
}
function applyTimeOrder(tbl){
  const body=tbl.tBodies[0]; const rows=[...body.rows]; if(rows.length<2) return;
  const keyed=rows.map((r,ix)=>({r,ix,k:rowTimeKey(r)}));
  if(keyed.filter(x=>x.k).length<Math.max(2,rows.length*0.6)) return;
  keyed.sort((a,b)=>{const x=a.k||'',y=b.k||''; const c=x<y?-1:x>y?1:0; return (timeOrder==='desc'?-c:c)||a.ix-b.ix;});
  const f=document.createDocumentFragment(); keyed.forEach(o=>f.appendChild(o.r)); body.appendChild(f);
}
const FOLD_KEY='comtech_fold';
let foldState=(()=>{try{return JSON.parse(localStorage.getItem(FOLD_KEY))||{};}catch{return {};}})();
function foldSave(){try{localStorage.setItem(FOLD_KEY,JSON.stringify(foldState));}catch{}}
function hText(h){const c=h.cloneNode(true); c.querySelectorAll('select,option,button,input').forEach(x=>x.remove()); return c.textContent;}
function foldTitle(wrap,tbl){
  let el=wrap; while(el&&el.id!=='main'){
    let p=el.previousElementSibling;
    while(p){ if(/^H[1-4]$/.test(p.tagName)) return hText(p); const h=p.querySelector?.(':scope > h2, :scope > h3, :scope > div > h2'); if(h&&!p.querySelector('table')) return hText(h); if(p.querySelector?.('table')) break; p=p.previousElementSibling; }
    if(p) break; el=el.parentElement;
  }
  const sh=wrap.closest('section')?.querySelector('h2'); if(sh&&wrap.closest('section').querySelectorAll('table').length===1) return hText(sh);
  const hs=[...(tbl.tHead?.rows[0]?.cells||[])].map(c=>c.textContent.trim()).filter(Boolean).slice(0,3);
  return hs.length?hs.join(' · '):'Jadval';
}
function foldTable(tbl,i){
  const wrap=tbl.closest('.tbl')||tbl; if(wrap.closest('.fold-body')) return;
  const title=(foldTitle(wrap,tbl)||'Jadval').replace(/\s+/g,' ').trim().slice(0,60);
  const key=tab+'|'+title.replace(/[\d\s.,·()$]+/g,' ').trim(), shut=!!foldState[key];
  const n=[...(tbl.tBodies[0]?.rows||[])].filter(r=>!r.querySelector('td[colspan]')||r.cells.length>1).length;
  const bar=document.createElement('button'); bar.type='button'; bar.className='fold-bar'+(shut?' shut':'');
  bar.setAttribute('aria-expanded',String(!shut));
  bar.innerHTML=`<span class="fold-ic">▾</span><span class="fold-t">${esc(title)}</span><span class="fold-n">${n} ta</span><span class="fold-h">${shut?'Ochish':'Yig\'ish'}</span>`;
  const body=document.createElement('div'); body.className='fold-body'+(shut?' shut':'');
  const inner=document.createElement('div'); inner.className='fold-in';
  wrap.parentNode.insertBefore(bar,wrap); wrap.parentNode.insertBefore(body,wrap); body.appendChild(inner); inner.appendChild(wrap);
  bar.onclick=()=>{const s=!body.classList.contains('shut'); body.classList.toggle('shut',s); bar.classList.toggle('shut',s);
    bar.setAttribute('aria-expanded',String(!s)); bar.querySelector('.fold-h').textContent=s?'Ochish':'Yig\'ish';
    if(s) foldState[key]=1; else delete foldState[key]; foldSave();};
}
function enhanceTables(){
  document.querySelectorAll('#main table').forEach((tbl,i)=>{
    try{foldTable(tbl,i);}catch(e){console.warn('fold',e);}
    const head=tbl.tHead?.rows[0], body=tbl.tBodies[0]; if(!head||!body) return;
    const sec=tbl.closest('section'); const id=tab+'|'+(sec?.querySelector('h2')?.textContent.trim().slice(0,40)||'')+'|'+i;
    const timed=[...body.rows].filter(r=>rowTimeKey(r)).length>=Math.max(1,body.rows.length*0.6);
    const wrap=tbl.closest('.tbl')||tbl;
    if(timed&&!wrap.previousElementSibling?.classList?.contains('tord')){
      const bar=document.createElement('div'); bar.className='tord row'; bar.style.cssText='justify-content:flex-end;margin:0 0 6px';
      bar.innerHTML=`<button type="button" class="sm" data-torder="1" title="Vaqt bo'yicha tartibni almashtirish">🕒 ${timeOrder==='desc'?'Yangisi tepada':'Eskisi tepada'} ⇅</button>`;
      wrap.parentNode.insertBefore(bar,wrap);
    }
    if(timed&&!sortState[id]) applyTimeOrder(tbl);
    const ths=[...head.cells];
    ths.forEach((th,ci)=>{
      if(!th.textContent.trim()) return;
      th.classList.add('srt'); th.title='Saralash';
      th.onclick=()=>{const st=sortState[id]; sortState[id]={c:ci,d:st&&st.c===ci?-st.d:1}; sortSave(); applySort(tbl,id);};
    });
    applySort(tbl,id);
  });
}
function applySort(tbl,id){
  const st=sortState[id], head=tbl.tHead.rows[0], body=tbl.tBodies[0];
  [...head.cells].forEach((th,ci)=>{th.dataset.dir=st&&st.c===ci?(st.d>0?'asc':'desc'):'';});
  if(!st) return;
  const rows=[...body.rows]; if(rows.some(r=>r.querySelector('td[colspan]'))&&rows.length<2) return;
  const keyed=rows.map((r,ix)=>({r,ix,k:sortVal(cellKey(r.cells[st.c]))}));
  keyed.sort((a,b)=>{const x=a.k,y=b.k; if(x[0]!==y[0]) return (x[0]-y[0])*st.d;
    const c=x[0]?x[1].localeCompare(y[1],'uz',{numeric:true}):x[1]-y[1]; return (c||a.ix-b.ix)*st.d;});
  const f=document.createDocumentFragment(); keyed.forEach(o=>f.appendChild(o.r)); body.appendChild(f);
}
function route(){const h=location.hash.slice(1); if(views[h]) tab=h; render(); if(tab==='sotuv') setTimeout(()=>document.getElementById('scanIn')?.focus(),0);}
window.addEventListener('hashchange',route);


/* ================== BAZA BILAN ISHLASH (Supabase) ================== */
const CFG_KEY = 'comtech_cfg';
function getCfg() {
  if (window.COMTECH_CONFIG?.url) return window.COMTECH_CONFIG;
  try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch { return null; }
}
let db = null;
const DOMAIN = 'comtech.app';
// Login istalgan matn bo'lishi mumkin: lotin bo'lmasa, emailga xavfsiz ko'rinishda o'giriladi
const normLogin = (l) => String(l || '').trim().toLowerCase();
function loginToEmail(l) {
  l = normLogin(l);
  if (l.includes('@')) return l;
  if (/^[a-z0-9._-]{1,40}$/.test(l)) return `${l}@${DOMAIN}`;
  return 'x' + [...new TextEncoder().encode(l)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 60) + '@' + DOMAIN;
}
// Supabase kamida 6 belgi talab qiladi: qisqa PIN ichkarida uzaytiriladi (server bilan bir xil)
const pinPw = (pin) => `ct#${String(pin).trim()}#pin`;
const sinceIso = () => new Date(Date.now() - 62 * 864e5).toISOString();
const ms = (t) => (t ? Date.parse(t) : null);
const one = (x) => (Array.isArray(x) ? x[0] : x);

async function must(p) { const { data, error } = await p; if (error) throw error; return data; }
async function allRows(q) {
  const out = [];
  for (let f = 0; ; f += 1000) { const d = await must(q().range(f, f + 999)); out.push(...d); if (d.length < 1000) return out; }
}

function mapReturn(r) {
  const it = one(r.sale_items) || {}, c = one(it.sale_item_costs);
  return { id: r.id, ts: ms(r.created_at), saleId: r.sale_id, saleNo: one(r.sales)?.no, itemId: r.item_id, qty: r.qty, refund: +r.refund_uzs,
    costUzs: c ? +c.cost_usd * +c.rate * r.qty : 0, toDebt: !!r.to_debt, cash: r.cash_uzs == null ? (r.to_debt ? 0 : +r.refund_uzs) : +r.cash_uzs, userId: r.user_id, reason: r.reason || '', name: it.name || '' };
}
// 62 kundan eski kunlarni so'ralganda yuklash
async function loadDay(d) {
  if (d >= ymdUz(Date.now() - 60 * 864e5)) return;
  const a = new Date(d + 'T00:00:00').toISOString(), b = new Date(d + 'T23:59:59').toISOString();
  const [ss, rr] = await Promise.all([
    must(db.from('sales').select('*, sale_items(*, sale_item_costs(*))').gte('created_at', a).lte('created_at', b).order('created_at')),
    must(db.from('sale_returns').select('*, sale_items(name, sale_item_costs(cost_usd, rate)), sales(no)').gte('created_at', a).lte('created_at', b)),
  ]);
  extraSales[d] = ss.map((s) => ({ id: s.id, no: s.no, ts: ms(s.created_at), enteredTs: ms(s.entered_at), userId: s.user_id, talon: s.repair_talon || null, pay: s.pay, totalUzs: +s.total_uzs, rate: +s.rate || 0,
    items: (s.sale_items || []).map((i) => { const c = one(i.sale_item_costs); return { id: i.id, name: i.name, line: i.line, cond: i.cond || '', qty: i.qty, priceUzs: +i.price_uzs, listUzs: +(i.list_price_uzs || i.price_uzs), costUsd: +(c?.cost_usd || 0), rate: +(c?.rate || s.rate) }; }) }));
  extraReturns[d] = rr.map(mapReturn);
}
async function refresh() {
  const uid = (await db.auth.getUser()).data.user?.id;
  const since = sinceIso();
  const [st, profs, pays, prods, costs, cls, reps, sales, exps, pr, debts, rets, cdebts] = await Promise.all([
    must(db.from('settings').select('*').eq('id', 1).single()),
    must(db.from('profiles').select('*').order('created_at')),
    must(db.from('staff_pay').select('*')),
    allRows(() => db.from('products').select('*').order('name')),
    must(db.from('product_costs').select('*')),
    allRows(() => db.from('clients').select('phone,name,tg_chat_id').order('created_at')),
    allRows(() => db.from('repairs').select('*').order('talon')),
    allRows(() => db.from('sales').select('*, sale_items(*, sale_item_costs(*))').gte('created_at', since).order('created_at')),
    allRows(() => db.from('expenses').select('*').gte('created_at', since).order('created_at')),
    db.rpc('payroll', { p_month: today().slice(0, 7) }),
    allRows(() => db.from('supplier_debts').select('*').or(`closed.eq.false,created_at.gte.${since}`).order('created_at')),
    allRows(() => db.from('sale_returns').select('*, sale_items(name, sale_item_costs(cost_usd, rate)), sales(no)').gte('created_at', since).order('created_at')),
    allRows(() => db.from('customer_debts').select('*').or(`closed.eq.false,created_at.gte.${since}`).order('created_at')),
  ]);
  const cdIds = cdebts.map((d) => d.id);
  const cpays = cdIds.length ? await must(db.from('customer_payments').select('*').in('debt_id', cdIds).order('created_at')) : [];
  const debtIds = debts.map((d) => d.id);
  const dpays = debtIds.length ? await must(db.from('debt_payments').select('*').in('debt_id', debtIds).order('created_at')) : [];
  const isOwn = profs.some((p) => p.id === uid && p.role === 'owner');
  const soft = (pr) => Promise.resolve(pr).then((r) => (r.error ? [] : r.data || []), () => []);
  const canCx = profs.some((p) => p.id === uid && (p.role === 'owner' || p.can_cancel));
  const [salPays, notifs, monthR, moves, vendDevs, vendInc, chPosts, spays, kbon, rworks, attRows, dasks, clog, rents, rentCh, rentPays] = await Promise.all([
    soft(db.from('expenses').select('*').eq('cat', 'oylik').order('created_at', { ascending: false }).limit(1000)),
    isOwn ? soft(db.from('notifications').select('*').order('created_at', { ascending: false }).limit(150)) : Promise.resolve([]),
    isOwn ? Promise.resolve(db.rpc('month_summary', { p_month: today().slice(0, 7) })).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
    canCx ? soft(db.from('stock_moves').select('*').order('created_at', { ascending: false }).limit(300)) : Promise.resolve([]),
    isOwn ? soft(db.from('vend_devices').select('*').order('created_at')) : Promise.resolve([]),
    isOwn ? soft(db.from('vend_income').select('id,created_at,device_id,amount_uzs').gte('created_at', since).order('created_at').limit(20000)) : Promise.resolve([]),
    soft(db.from('channel_posts').select('id,created_at,product_id,posted_at,error').order('created_at', { ascending: false }).limit(300)),
    soft(db.from('supplier_payments').select('*').order('created_at', { ascending: false }).limit(2000)),
    soft(db.from('kpi_bonus').select('*').order('created_at', { ascending: false }).limit(2000)),
    soft(db.from('repair_workers').select('*')),
    soft(db.from('attendance').select('*').gte('day', since.slice(0, 10))),
    soft(db.from('daily_asks').select('day,kind,answer').eq('kind', 'abed').gte('day', since.slice(0, 10))),
    canCx ? soft(db.from('cancel_log').select('id,created_at,kind,ref,summary,amount_uzs,reason,user_id').order('created_at', { ascending: false }).limit(300)) : Promise.resolve([]),
    soft(db.from('rents').select('*').order('created_at')),
    isOwn ? soft(db.from('rent_charges').select('*').order('month').limit(5000)) : Promise.resolve([]),
    isOwn ? soft(allRows(() => db.from('expenses').select('*').not('rent_id', 'is', null).order('created_at')).then((data) => ({ data }))) : Promise.resolve([]),
  ]);
  if (S?.notifs && isOwn) {
    const known = new Set(S.notifs.map((n) => n.id + ':' + n.ts));
    const fresh = notifs.filter((n) => !n.read && !known.has(n.id + ':' + ms(n.created_at)));
    for (const n of fresh.slice(0, 3)) { sysNotify({ id: n.id, title: n.title, body: n.body }); toast('🔔 ' + n.title); }
  }
  const payMap = Object.fromEntries(pays.map((p) => [p.user_id, p]));
  const costMap = Object.fromEntries(costs.map((c) => [c.product_id, +c.cost_usd]));
  S = {
    cur: uid, skin: S?.skin || (() => { try { return localStorage.getItem('comtech_skin2') || 'aurora'; } catch { return 'aurora'; } })(),
    company: st.company, rate: +st.rate, rateDate: st.rate_date, nextTalon: st.next_talon,
    mods: st.mods, tg: st.tg, printers: st.printers, features: st.features || {},
    users: profs.map((p) => ({
      id: p.id, name: p.name, login: p.login, role: p.role, active: p.active,
      canExpense: p.can_expense, seeSalary: p.see_salary, canDebt: p.can_debt, canReturn: p.can_return, canCredit: p.can_credit, canStock: p.can_stock, canDiscount: p.can_discount, canCancel: !!p.can_cancel, tgId: p.tg_id || '',
      oklad: +(payMap[p.id]?.oklad || 0), kpi: +(payMap[p.id]?.kpi || 0), kpiBase: payMap[p.id]?.kpi_base || 'foyda', fixedKpi: payMap[p.id]?.fixed_kpi || {},
    })),
    products: prods.map((p) => ({ id: p.id, name: p.name, barcode: p.barcode, line: p.line, cond: p.cond === 'bu' ? 'bu' : 'yangi', qty: p.qty, sellUsd: +p.sell_usd, sellUzs: p.sell_uzs == null ? null : +p.sell_uzs, lastIn: ms(p.last_in || p.created_at), costUsd: costMap[p.id] ?? 0,
      warranty: p.warranty && typeof p.warranty === 'object' ? p.warranty : null, photo: p.photo || '', photos: Array.isArray(p.photos) && p.photos.length ? p.photos.filter(Boolean) : (p.photo ? [p.photo] : []), videos: Array.isArray(p.videos) ? p.videos.filter(Boolean) : [], minQty: p.min_qty == null ? null : +p.min_qty })),
    clients: cls.map((c) => ({ phone: c.phone, name: c.name, tg: !!c.tg_chat_id })),
    repairs: reps.map((r) => ({
      talon: r.talon, ts: ms(r.created_at), phone: r.client_phone, phone2: r.client_phone2 || '', phoneOld: r.client_phone_old || '', name: r.client_name, device: r.device, model: r.model || '',
      serial: r.serial || '', problem: r.problem, acc: r.accessories || '', status: r.status, feeUzs: +r.fee_uzs,
      masterId: r.master_id, acceptedBy: r.accepted_by, doneTs: ms(r.done_at), pickupTs: ms(r.pickup_at), refusedTs: ms(r.refused_at),
    })),
    sales: sales.map((s) => ({
      id: s.id, no: s.no, ts: ms(s.created_at), enteredTs: ms(s.entered_at), userId: s.user_id, pay: s.pay, totalUzs: +s.total_uzs, rate: +s.rate || 0,
      items: (s.sale_items || []).map((i) => { const c = one(i.sale_item_costs); return { id: i.id, name: i.name, line: i.line, cond: i.cond || '', qty: i.qty, priceUzs: +i.price_uzs, listUzs: +(i.list_price_uzs || i.price_uzs), costUsd: +(c?.cost_usd || 0), rate: +(c?.rate || s.rate) }; }),
    })),
    expenses: exps.map((e) => ({ id: e.id, ts: ms(e.created_at), userId: e.user_id, cat: e.cat, amountUzs: +e.amount_uzs, note: e.note || '', toUser: e.to_user, rentId: e.rent_id || null, pay: e.pay || 'naqd' })),
    payroll: Object.fromEntries((pr.data || []).map((x) => [x.user_id, x])),
    debts: debts.map((d) => ({ id: d.id, ts: ms(d.created_at), userId: d.user_id, supplier: d.supplier, phone: d.phone || '', type: d.item_type || '',
      name: d.item_name, qty: d.qty, amount: d.amount == null ? null : +d.amount, cur: d.currency, due: d.due_date, note: d.note || '', paid: +d.paid, closed: d.closed, barcode: d.barcode || '', productId: d.product_id,
      talon: d.repair_talon || null, handedTs: ms(d.handed_at), closedTs: ms(d.closed_at || (d.closed ? d.created_at : null)) })),
    spays: spays.map((p) => ({ id: p.id, ts: ms(p.created_at), userId: p.user_id, supplier: p.supplier, amount: p.amount == null ? null : +p.amount, cur: p.currency, note: p.note || '', items: p.items || [] })),
    returns: rets.map(mapReturn),
    credit: st.credit || { days: 30, limit: 0, remindDays: 3 },
    discount: st.discount || { noutbuk: 5, kompyuter: 5, servis: 10 },
    clock: st.clock || { tz: 'Asia/Tashkent', adj: 0, sync: true },
    cdebts: cdebts.map((d) => ({ id: d.id, ts: ms(d.created_at), saleId: d.sale_id, phone: d.client_phone, name: d.client_name, amount: +d.amount_uzs, paid: +d.paid_uzs,
      due: d.due_date, note: d.note || '', userId: d.user_id, closed: d.closed })),
    cpays: cpays.map((p) => ({ id: p.id, debtId: p.debt_id, ts: ms(p.created_at), amount: +p.amount_uzs, pay: p.pay, note: p.note || '' })),
    salPays: salPays.map((e) => ({ id: e.id, ts: ms(e.created_at), userId: e.user_id, toUser: e.to_user, amountUzs: +e.amount_uzs, note: e.note || '', pay: e.pay || 'naqd' })),
    rents: rents.map((r) => ({ id: r.id, ts: ms(r.created_at), name: r.name, monthly: +r.monthly_uzs, start: r.start_month, note: r.note || '', active: r.active })),
    rentCh: rentCh.map((c) => ({ rentId: c.rent_id, month: c.month.slice(0, 7), amount: +c.amount_uzs, before: +c.paid_before })),
    rentPays: rentPays.map((e) => ({ id: e.id, ts: ms(e.created_at), userId: e.user_id, cat: e.cat, amountUzs: +e.amount_uzs, note: e.note || '', toUser: null, rentId: e.rent_id, pay: e.pay || 'naqd' })),
    notifs: notifs.map((n) => ({ id: n.id, ts: ms(n.created_at), kind: n.kind, level: n.level, title: n.title, body: n.body || '', read: n.read })),
    month: monthR?.data || null,
    clog: clog.map((c) => ({ id: c.id, ts: ms(c.created_at), kind: c.kind, ref: c.ref || '', summary: c.summary || '', amount: c.amount_uzs == null ? null : +c.amount_uzs, reason: c.reason || '', userId: c.user_id })),
    moves: moves.map((m) => ({ id: m.id, ts: ms(m.created_at), productId: m.product_id, delta: m.delta, reason: m.reason, userId: m.user_id, ref: m.ref || '' })),
    vendDevices: vendDevs.map((d) => ({ id: d.id, name: d.name, active: d.active, lastSeen: ms(d.last_seen) })),
    vend: vendInc.map((v) => ({ id: v.id, ts: ms(v.created_at), deviceId: v.device_id, amount: +v.amount_uzs })),
    chPosts: chPosts.map((c) => ({ id: c.id, ts: ms(c.created_at), productId: c.product_id, postedTs: ms(c.posted_at), error: c.error || '' })),
    kbon: kbon.map((k) => ({ id: k.id, ts: ms(k.created_at), month: k.month, userId: k.user_id, amount: +k.amount, reason: k.reason || '', saleId: k.sale_id, talon: k.talon })),
    rworks: rworks.map((w) => ({ talon: w.talon, userId: w.user_id, amount: +w.amount })),
    att: attRows, abed: Object.fromEntries(dasks.filter((d) => d.answer).map((d) => [d.day, +d.answer.n || 0])),
    debtPays: dpays.map((x) => ({ id: x.id, debtId: x.debt_id, ts: ms(x.created_at), amount: +x.amount, note: x.note || '' })),
  };
  Object.assign(CLK, { tz: S.clock.tz || 'Asia/Tashkent', adj: +S.clock.adj || 0, sync: S.clock.sync !== false });
  if (!syncClock._t || Date.now() - syncClock._t > 10 * 60000) syncClock();
  saveCache(); applyPending(S); adsSoon();
  if (OFF) { OFF = false; setTimeout(() => { subscribe(); netBar(); flushOps(); }, 0); }
  applySkin();
}
async function syncClock() {
  syncClock._t = Date.now();
  try { const t0 = Date.now(); const { data, error } = await db.rpc('server_now'); const t1 = Date.now();
    if (!error && data) CLK.skew = new Date(data).getTime() - (t0 + t1) / 2; } catch {}
}

/* ---------- jonli yangilanish: boshqa qurilmada o'zgarsa ---------- */
let rtTimer = null, pendingRender = false;
const busy = () => !!document.querySelector('.modal-bg') || (document.activeElement && document.activeElement.closest?.('#main form'));
async function liveUpdate() {
  try { await refresh(); } catch (e) { return; }
  if (busy()) { pendingRender = true; return; }
  keepScroll(render);
}
function keepScroll(fn) { const y = window.scrollY; fn(); window.scrollTo(0, y); }
document.addEventListener('toggle',e=>{if(e.target?.classList?.contains('rdone')) rDoneOpen=e.target.open;},true);
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !busy()) { pendingRender = false; keepScroll(render); } }, 400));
document.addEventListener('visibilitychange', () => { if (!document.hidden && db && S && !busy()) { clearTimeout(rtTimer); rtTimer = setTimeout(liveUpdate, 300); } });
function subscribe() {
  if (subscribe._on) return; subscribe._on = true;
  db.channel('comtech-live')
    .on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(rtTimer); rtTimer = setTimeout(liveUpdate, 700); })
    .subscribe();
}

/* ---------- chop etish (brauzer orqali termoprinterga) ---------- */
function printHtml(inner, wmm, hmm) {
  const css = [...document.querySelectorAll('style')].map((s) => s.outerHTML).join('');
  const fonts = document.querySelector('link[href*="fonts.googleapis"]')?.outerHTML || '';
  const doc = (body) => `<!doctype html><html><head><meta charset="utf-8"><title> </title>${fonts}${css}
    <style>@page{size:${wmm}mm ${hmm ? hmm + 'mm' : 'auto'};margin:0}
    html,body{background:#fff!important;margin:0;padding:0}:root{padding:0!important}
    .ticket,.label,.stk{box-shadow:none!important;border-top:0!important;border-bottom:0!important;margin:0!important;max-width:none!important}
    .label,.stk{break-after:page;border-radius:0;border-color:transparent}.pg{break-after:page}</style></head><body>${body}</body></html>`;
  // Android ilovasi ichida — telefonning chop etish xizmati orqali
  if (window.CompmirAndroid?.print) { try { window.CompmirAndroid.print(doc(inner), wmm | 0, hmm | 0); } catch (e) { toast('Chop etib bo\'lmadi'); } return; }
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument.open();
  f.contentDocument.write(doc(inner));
  f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Chop etib bo\'lmadi'); } setTimeout(() => f.remove(), 60000); }, 600);
}
const printBtn = (what) => `<button type="button" class="pri" data-print="${what}">Chop etish</button>`;

/* ---------- kirish ekrani ---------- */
function showSetup() {
  document.getElementById('gate').innerHTML = `<form id="cfgF" class="gate-card">
    <div class="gate-mark">COMPMIR</div><h1>Bazaga ulash</h1>
    <p class="muted small">Bir marta kiritiladi. Supabase → Project Settings → API bo'limidan oling.</p>
    <label>Project URL<input id="cf_url" required placeholder="https://xxxx.supabase.co"></label>
    <label>Anon (public) key<input id="cf_key" required placeholder="eyJ... yoki sb_publishable_..."></label>
    <button class="pri">Saqlash</button></form>`;
  document.getElementById('gate').hidden = false;
}
function showLogin(err) {
  document.getElementById('gate').innerHTML = `<form id="loginF" class="gate-card">
    <div class="gate-mark">${S?.company ? brandHtml() : 'COMPMIR'}</div><h1>Tizimga kirish</h1>
    <label>Login<input id="li_login" required autocomplete="username" autocapitalize="none" placeholder="masalan: aziz"></label>
    <label>PIN yoki parol<input id="li_pin" type="password" required autocomplete="current-password"></label>
    ${err ? `<p class="small" style="color:var(--bad);margin:0">${esc(err)}</p>` : ''}
    <button class="pri">Kirish</button></form>`;
  document.getElementById('gate').hidden = false;
  setTimeout(() => document.getElementById('li_login')?.focus(), 0);
}
async function enter() {
  // Internet yo'q bo'lsa — qurilmadagi oxirgi nusxa bilan ochiladi (amallar navbatga yoziladi)
  if (!navigator.onLine && await offlineEnter()) return;
  let session = null;
  try { ({ data: { session } } = await withTimeout(db.auth.getSession(), 12000)); }
  catch (e) { if (await offlineEnter()) return; }
  if (!session) return (!navigator.onLine && await offlineEnter()) || showLogin(navigator.onLine ? '' : "Internet yo'q. Birinchi kirish uchun internet kerak.");
  const pq = await withTimeout(db.from('profiles').select('id,active').eq('id', session.user.id).maybeSingle(), 15000).catch((e) => ({ error: e }));
  if (pq.error && isNetErr(pq.error)) return (await offlineEnter(session.user.id)) || showLogin("Internet yo'q. Birinchi kirish uchun internet kerak.");
  let prof = pq.data;
  if (!prof) { await db.rpc('claim_owner', { p_name: 'Rahbar' }); prof = (await db.from('profiles').select('id,active').eq('id', session.user.id).maybeSingle()).data; }
  if (!prof || !prof.active) { await db.auth.signOut(); return showLogin('Bu hisobga ruxsat berilmagan. Rahbarga murojaat qiling.'); }
  try { await refresh(); } catch (e) {
    if (isNetErr(e) && await offlineEnter(session.user.id)) return;
    try { const { data } = await db.auth.refreshSession(); if (data?.session) await refresh(); else throw e; }
    catch (e2) { return showLogin(/permission denied/i.test(e.message) ? 'Sessiya uzildi. Qaytadan kiring (qurilma soatini ham tekshiring).' : 'Bazadan o\'qib bo\'lmadi: ' + e.message); }
  }
  document.getElementById('gate').hidden = true;
  if (!location.hash) tab = owner() ? 'xodimlar' : 'mening';
  route(); subscribe(); netBar(); flushOps();
}

/* ---------- harakatlar ---------- */
async function act(fn, okMsg) {
  // Amal yozilib, faqat ro'yxatni yangilash uzilsa — bu xato emas (aks holda "internet yo'q" chiqib, odam qayta bosib yuboradi)
  try { const r = await fn(); await refresh().catch(() => {}); keepScroll(render); if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return r; }
  catch (e) {
    // Sessiya uzilgan bo'lsa (masalan, qurilma soati tufayli) — bir marta yangilab ko'ramiz, bo'lmasa qayta kirishni so'raymiz
    if (/permission denied|JWT|not authorized/i.test(e?.message || '') && !act._retry) {
      const { data } = await db.auth.refreshSession().catch(() => ({ data: {} }));
      if (data?.session) { act._retry = true; try { return await act(fn, okMsg); } finally { act._retry = false; } }
      closeModal(); toast('Sessiya tugadi — qayta kiring'); return showLogin('Sessiya tugadi. Login va parolni qayta kiriting.');
    }
    toast(isNetErr(e) ? "📴 Internet yo'q — bu amal uchun internet kerak. Sotuv, kirim, talon va rasxod internetsiz ham saqlanadi" : (e?.message || String(e))); if (e && typeof e === 'object') e._shown = true; throw e;
  }
}
/* Pul yozuvi bir marta tushsin: kalit (id) forma ochilganda beriladi. Javob kelmay qayta bosilsa ham o'sha id ketadi, baza ikkinchisini qabul qilmaydi */
async function insertOnce(form, table, row) {
  const id = form._opId || (form._opId = uuid4());
  const { error } = await db.from(table).insert({ ...row, id });
  if (error) {
    if (error.code !== '23505' || !String(error.message).includes(table + '_pkey')) throw error;
    const old = await must(db.from(table).select('*').eq('id', id).maybeSingle()), k = 'amount_uzs' in row ? 'amount_uzs' : 'amount';
    if (old && +old[k] !== +row[k]) { refresh().then(() => keepScroll(render)).catch(() => {}); throw new Error(`Oldingi urinishda ${fmt(+old[k])} so'm yozilib bo'lgan — ro'yxatdan tekshiring`); }
  }
  form._opId = null;
}
function uuid4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
async function adminUsers(body) {
  const { data, error } = await db.functions.invoke('admin-users', { body });
  if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch {} throw new Error(m); }
  if (data?.error) throw new Error(data.error);
  return data;
}
const settingsUpd = (patch) => must(db.from('settings').update(patch).eq('id', 1));

function accountModal() {
  const u = me();
  modal(`<h3>${esc(u.name)}</h3><p class="muted" style="margin:0">${ROLES[u.role]} · login: <b class="num">${esc(u.login || '')}</b></p>
  <p class="small muted" style="margin:0">Boshqa xodim kirishi uchun chiqing.</p>
  <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button><button class="pri" id="logoutBtn">Chiqish</button></div>`);
}

// Saqlanayotgan forma ikkinchi marta yuborilmaydi (internet sekin bo'lsa tugma qayta bosiladi). Skaner formasi bundan mustasno
const formBusy = new Set();
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const form = e.target;
  if (form.id === 'scanF') return onSubmit(e);
  const key = form.id + JSON.stringify({ ...form.dataset });
  if (formBusy.has(key)) return toast('Saqlanmoqda, kuting…');
  const btns = [...form.querySelectorAll('button:not([type="button"])')].filter((b) => !b.disabled);
  formBusy.add(key); btns.forEach((b) => { b.disabled = true; });
  try { await onSubmit(e); } finally { formBusy.delete(key); btns.forEach((b) => { b.disabled = false; }); }
});
async function onSubmit(e) {
  const id = e.target.id; const v = (x) => document.getElementById(x)?.value?.trim() ?? '';
  try {
    if (id === 'cfgF') {
      const cfg = { url: v('cf_url').replace(/\/+$/, ''), key: v('cf_key') };
      try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
      return boot();
    }
    if (id === 'loginF') {
      const email = loginToEmail(v('li_login'));
      const raw = document.getElementById('li_pin').value;
      let { error } = await db.auth.signInWithPassword({ email, password: pinPw(raw) });
      if (error && raw.length >= 6) ({ error } = await db.auth.signInWithPassword({ email, password: raw }));
      if (error) return showLogin('Login yoki PIN noto\'g\'ri');
      return enter();
    }
    if (id === 'scanF') {
      const val = v('scanIn'); if (!val) return;
      let p = findByCode(val);
      if (!p && /^[\dA-Za-z-]{4,}$/.test(val)) {   // telefonda ro'yxat eskirgan bo'lishi mumkin — bazadan to'g'ridan-to'g'ri tekshiramiz
        try { await refresh(); p = findByCode(val); } catch {}
      }
      if (p) { document.getElementById('scanIn') && (document.getElementById('scanIn').value = ''); showSugg(''); return addToCart(p); }
      const m = findProducts(val);
      if (m.length === 1) { document.getElementById('scanIn').value = ''; showSugg(''); return addToCart(m[0]); }
      showSugg(val);
      return toast(m.length ? `${m.length} ta tovar topildi — pastdagi ro'yxatdan tanlang` : 'Bunday tovar omborda yo\'q');
    }
    if (id === 'kirimF') {
      const q = +v('k_qty'), name = v('k_name'), kc = v('k_cond') || 'yangi', ex = findByCode(v('k_bar'));
      if (ex && (ex.cond || 'yangi') !== kc) return toast(`Bu shtrix-kod ${isBU(ex) ? 'B/U' : 'Yangi'} tovarga tegishli. ${kc === 'bu' ? 'B/U' : 'Yangi'} tovar uchun "Yaratish" bilan yangi shtrix-kod bering (yoki "Nusxa — yangi tovar").`);
      await runOp('stock_in', { p_barcode: v('k_bar'), p_name: name, p_line: v('k_line'), p_qty: q, p_cost: v('k_cost') === '' ? null : (kCur === 'uzs' ? Math.round(+v('k_cost') / S.rate * 100) / 100 : +v('k_cost')), p_sell: v('k_sell') === '' || kCur === 'uzs' ? null : +v('k_sell'), p_sell_uzs: v('k_sell') !== '' && kCur === 'uzs' ? +v('k_sell') : null, cond: kc }, `${name}${kc === 'bu' ? ' (B/U)' : ''}: +${q} dona`);
      kSuggOff = '';
    }
    if (id === 'qabulF') {
      if (qabulBusy) return toast('Talon yozilmoqda, kuting…');
      const p = { phone: v('r_phone').replace(/\s/g, ''), name: v('r_name'), device: v('r_dev'), model: v('r_model'), serial: v('r_serial'),
        problem: v('r_prob'), accessories: v('r_acc'), fee_uzs: +v('r_fee') || 0, master_id: v('r_master'), phone2: v('r_phone2'), client_key: qabulKey };
      const t0 = poolFree()[0]; if (t0) p.talon = t0;
      const btn = e.target.querySelector('button.pri'); qabulBusy = true;
      if (btn) { btn.disabled = true; btn.textContent = 'Yozilmoqda…'; }
      try {
        const { r, queued } = await runOp('repair', p);
        qabulKey = newKey();
        if (queued) { if (p.talon) { toast(`📴 Internet yo'q — talon №${tn(p.talon)} saqlandi, internet kelganda bazaga o'zi yoziladi`); showTalon(p.talon); } else toast("📴 Internet yo'q — talon navbatga qo'yildi. Talon raqami internet kelganda chiqadi"); }
        else { toast(`Talon №${tn(r.talon)} berildi`); showTalon(r.talon); }
        topUpTalons(true);
      } catch (err) { /* xabar ko'rsatildi */ }
      finally { qabulBusy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Qabul qilish va talon chiqarish'; } }
    }
    if (id === 'rEditF') {
      const t = +e.target.dataset.t, phone = v('re_phone').replace(/[\s-]/g, ''), name = v('re_name').trim();
      await act(async () => {
        if (phone !== '+998000000000') await must(db.from('clients').upsert({ phone, name }, { onConflict: 'phone' }));
        else if (!S.clients.some((c) => c.phone === phone)) await must(db.from('clients').insert({ phone, name: 'Telefon yozilmagan' }));
        await must(db.from('repairs').update({ client_phone: phone, client_phone2: v('re_phone2').replace(/[\s-]/g, '') || null, client_name: name, device: v('re_dev'), model: v('re_model') || null,
          serial: v('re_serial') || null, accessories: v('re_acc') || null, problem: v('re_prob') }).eq('talon', t));
      }, `Talon №${tn(t)} saqlandi`);
      closeModal();
    }
    if (id === 'userF') {
      const role = v('u_role');
      await act(async () => { const r = await adminUsers({ action: 'create', name: v('u_name'), login: v('u_login'), role: role === 'usta_sotuvchi' ? 'sotuvchi' : role, pin: v('u_pin') });
        if (role === 'usta_sotuvchi' && r?.id) await db.rpc('owner_set_role', { p_user: r.id, p_role: role }).then(must0); return r; }, 'Xodim qo\'shildi');
    }
    if (id === 'pinSetF') {
      const uid0 = e.target.dataset.u, oldRole = S.users.find((x) => x.id === uid0)?.role, newRole = document.getElementById('ps_role')?.value || '';
      await act(async () => { await adminUsers({ action: 'update', user_id: uid0, name: v('ps_name'), login: v('ps_login'), pin: v('ps_pin') });
        if (newRole && newRole !== oldRole) await db.rpc('owner_set_role', { p_user: uid0, p_role: newRole }).then(must0); }, 'Xodim ma\'lumotlari saqlandi');
      closeModal();
    }
    if (id === 'expF') {
      const to = v('e_to');
      if (v('e_cat') === 'oylik' && !to) return toast('Oylik uchun xodimni tanlang');
      const rent = v('e_cat') === 'ijara' ? v('e_rent') : '';
      if (v('e_cat') === 'ijara' && document.getElementById('e_rent') && !rent) return toast('Qaysi ijara ekanini tanlang');
      await runOp('expense', { cat: v('e_cat'), amount_uzs: +v('e_sum'), note: v('e_note'), to_user: to || null, rent_id: rent && rent !== 'boshqa' ? rent : null }, 'Rasxod saqlandi');
    }
    if (id === 'kpiF') {
      const d = e.target.dataset, sum = Math.round(+v('kb_sum') || 0);
      if (!sum) return toast('Summani kiriting');
      const row = { user_id: v('kb_u'), amount: sum, reason: v('kb_reason'), month: v('kb_mon') || curMon(), sale_id: d.sale || null, talon: d.talon ? +d.talon : null };
      await act(() => d.id ? must(db.from('kpi_bonus').update(row).eq('id', d.id)) : insertOnce(e.target, 'kpi_bonus', row), `${uName(row.user_id)}: KPI ${d.id ? "o'zgartirildi" : "qo'shildi"}`);
      closeModal();
    }
    if (id === 'rentF') {
      const rid = e.target.dataset.id, row = { name: v('rn_name'), monthly_uzs: +v('rn_sum'), note: v('rn_note') || null };
      await act(() => must(rid ? db.from('rents').update({ ...row, active: document.getElementById('rn_act').checked }).eq('id', rid)
        : db.from('rents').insert({ ...row, start_month: v('rn_start') + '-01' })), rid ? "Ijara o'zgartirildi" : "Ijara qo'shildi");
      closeModal();
    }
    if (id === 'rentPayF') {
      const at = uzToDate(v('rp_date'), v('rp_time') || '12:00');
      await act(() => insertOnce(e.target, 'expenses', ({ user_id: S.cur, cat: 'ijara', rent_id: e.target.dataset.id, amount_uzs: +v('rp_sum'), note: v('rp_note') || null, pay: v('rp_pay'), created_at: at.toISOString() })), "Ijara to'lovi yozildi");
      closeModal();
    }
    if (id === 'rentMonF') {
      await act(() => must(db.from('rent_charges').update({ amount_uzs: +v('rm_sum'), paid_before: +v('rm_before') }).eq('rent_id', e.target.dataset.id).eq('month', e.target.dataset.m + '-01')), 'Saqlandi');
      closeModal();
    }
    if (id === 'expEditF') {
      const cat = v('ee_cat'), to = v('ee_to');
      if (cat === 'oylik' && !to) return toast('Oylik uchun xodimni tanlang');
      const at = uzToDate(v('ee_date'), v('ee_time') || '12:00');
      await act(() => must(db.from('expenses').update({ cat, ...(document.getElementById('ee_rent') ? { rent_id: cat === 'ijara' && v('ee_rent') && v('ee_rent') !== 'boshqa' ? v('ee_rent') : null } : {}), to_user: cat === 'oylik' ? to : null, amount_uzs: +v('ee_sum'), note: v('ee_note'), pay: v('ee_pay'), created_at: at.toISOString() }).eq('id', e.target.dataset.id)), "Rasxod o'zgartirildi");
      closeModal();
    }
    if (id === 'partF') {
      const t = +e.target.dataset.t, r = S.repairs.find((x) => x.talon === t), pr = partFind(v('pt_q')), qty = Math.max(1, Math.round(+v('pt_qty') || 1));
      if (!pr) return toast("Tovar topilmadi — ro'yxatdan tanlang yoki shtrix-kodni skanerlang");
      if (pr.qty < qty) return toast(`Omborda faqat ${pr.qty} dona bor`);
      const btn = e.target.querySelector('button.pri'); if (btn) btn.disabled = true;
      try {
        const res = await act(() => must(db.rpc('make_sale', { p_items: [{ product_id: pr.id, qty, ...(v('pt_price') !== '' ? { price: Math.round(+v('pt_price')) } : {}) }], p_pay: v('pt_pay'), p_client: r?.phone || null, p_client_name: r?.name || null })));
        if (res?.id) { await db.rpc('sale_link_talon', { p_sale: res.id, p_talon: t }); await refresh(); render(); }
        toast(`№${tn(t)} talonga sotildi: ${pr.name.split('|')[0]} ×${qty}`);
        partModal(t);
      } catch { if (btn && document.body.contains(btn)) btn.disabled = false; }
    }
    if (id === 'workF') {
      const t = +e.target.dataset.t, items = [...document.querySelectorAll('#wkRows .wkrow')].map((x) => ({ user_id: x.querySelector('.wk_u').value, amount: +x.querySelector('.wk_a').value || 0 })).filter((x) => x.user_id && x.amount > 0);
      if (!items.length) return toast("Kamida bitta usta va summani yozing");
      await act(() => db.rpc('repair_set_workers', { p_talon: t, p_items: items }).then(must0), "Ish bo'lindi — KPI shunga qarab hisoblanadi");
      closeModal();
    }
    if (id === 'salF') {
      const uidv = e.target.dataset.u, sum = +v('sp_sum') || 0;
      if (sum <= 0) return toast('Summani kiriting');
      const at = uzToDate(v('sp_date'), v('sp_time') || '12:00');
      const note = [v('sp_note'), v('sp_extra')].filter(Boolean).join(' · ');
      await act(() => insertOnce(e.target, 'expenses', ({ user_id: S.cur, cat: 'oylik', amount_uzs: sum, to_user: uidv, note, pay: v('sp_pay'), created_at: at.toISOString() })),
        `${uName(uidv)}: ${fmt(sum)} so'm berildi`);
      closeModal(); payMStamp = 0; loadPayMonths(true); await salChekModal(uidv, dayOf(at.getTime()).slice(0, 7));
    }
    if (id === 'payF') {
      const uidv = e.target.dataset.u, pay = +v('p_pay') || 0;
      await act(async () => {
        const fixed_kpi = Object.fromEntries([...document.querySelectorAll('[data-fxk]')].map((x) => { const k = x.dataset.fxk, on = document.querySelector(`[data-fxon="${k}"]`)?.checked !== false; return [on ? k : k + '_off', Math.round(+x.value || 0)]; }).filter(([, a]) => a > 0));
        await must(db.from('staff_pay').upsert({ user_id: uidv, oklad: +v('p_oklad') || 0, kpi: +v('p_kpi') || 0, kpi_base: v('p_base') || 'foyda', fixed_kpi }));
        if (pay > 0) await insertOnce(e.target, 'expenses', ({ user_id: S.cur, cat: 'oylik', amount_uzs: pay, to_user: uidv, note: 'Oylik' }));
      }, pay > 0 ? `${fmt(pay)} so'm to'landi` : 'Saqlandi');
      closeModal();
    }
    if (id === 'compF') {
      const lines = {}; for (const k of lineKeys()) { const old = S.company.lines[k] || {}; lines[k] = { ...old, brand: v(`c_${k}_brand`), phone: v(`c_${k}_phone`), telegram: v(`c_${k}_tg`), instagram: v(`c_${k}_ig`) }; if (!BASE_LINES.includes(k)) lines[k].title = v(`c_${k}_title`) || old.title || k; }
      await act(() => settingsUpd({ company: { ...S.company, name: v('c_name'), sub: v('c_sub'), labelPrice: document.getElementById('c_lblprice').checked, lines } }), 'Firma ma\'lumotlari saqlandi');
    }
    if (id === 'prF') {
      const [lw, lh] = dims(v('pr_lw') + 'x' + v('pr_lh')), [sw, sh] = dims(v('pr_sw') + 'x' + v('pr_sh'));
      await act(() => settingsUpd({ printers: { receipt: v('pr_r') || 'WP230', ...S.printers, receiptW: String(Math.min(120, Math.max(40, +v('pr_w') || 80))), receiptH: String(Math.min(300, Math.max(0, Math.round(+v('pr_h') || 0)))), receiptFont: v('pr_font') || '1', feedMm: String(Math.min(60, Math.max(0, Math.round(+v('pr_feed') || 0)))),
        ckTop: v('pr_ckTop'), ckBottom: v('pr_ckBottom'), tkBottom: v('pr_tkBottom'), tkBot: document.getElementById('pr_tkBot').checked, label: v('pr_l') || 'XP-365B', labelW: lw, labelH: lh, stkW: sw, stkH: sh } }), 'Printer sozlamalari saqlandi');
    }
    if (id === 'tgF') {
      await act(() => settingsUpd({ tg: { ...S.tg, bot: v('tg_bot').replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').trim(), admins: v('tg_admins').split(/[\s,;]+/).map((x) => x.trim()).filter((x) => /^\d+$/.test(x)), group: v('tg_group'), channel: v('tg_ch'), reportTime: v('tg_rt') || '21:00', backupTime: v('tg_bt') || '00:00', profit: document.getElementById('tg_profit').checked } }), 'Telegram sozlamalari saqlandi');
    }
    if (id === 'rateF') {
      const nr = +v('rf_rate'); if (!(nr > 0)) return toast("Kursni to'g'ri kiriting");
      await act(() => settingsUpd({ rate: nr, rate_date: today() }), `Kurs saqlandi: 1$ = ${fmt(nr)} so'm`); closeModal();
    }
    if (id === 'setF') {
      const nr = +v('s_rate'), nt = +v('s_talon'), patch = {};
      if (nr > 0) { patch.rate = nr; patch.rate_date = today(); }
      if (nt > 0) patch.next_talon = nt;
      await act(() => settingsUpd(patch), 'Saqlandi. Narxlar yangi kurs bo\'yicha hisoblanadi');
    }
    if (id === 'retF') {
      const it = +v('rt_item'), qty = +v('rt_qty'), d = v('rt_date');
      await act(async () => {
        const r = await must(db.rpc('make_return', { p_item: it, p_qty: qty, p_reason: v('rt_reason'), p_date: d && d !== today() ? d : null }));
        for (const k of Object.keys(extraSales)) { delete extraSales[k]; delete extraReturns[k]; }
        if (histDay) await loadDay(histDay);
        return r;
      }, (r) => r.to_debt ? `Vazvrat: qarz ${fmt(r.refund_uzs)} so'mga kamaydi${+r.cash_uzs ? ', mijozga naqd ' + fmt(r.cash_uzs) + " so'm" : ''}` : `Vazvrat qilindi: ${fmt(r.refund_uzs)} so'm qaytariladi`);
      closeModal();
    }
    if (id === 'cpayF') {
      const did = e.target.dataset.d, amt = +v('cp_sum'), pm = v('cp_pay');
      await act(() => insertOnce(e.target, 'customer_payments', ({ debt_id: did, user_id: S.cur, amount_uzs: amt, pay: pm, note: v('cp_note') })), `To'lov qabul qilindi: ${fmt(amt)} so'm`);
      const d = S.cdebts.find((x) => x.id === did); if (d) cpayReceipt(d, amt, pm); else closeModal();
    }
    if (id === 'cdueF') {
      await act(() => must(db.from('customer_debts').update({ due_date: v('cd_due') || null, note: v('cd_note') }).eq('id', e.target.dataset.d)), 'Muddat saqlandi');
      closeModal();
    }
    if (id === 'oldDebtF') {
      const ph = v('od_phone').replace(/\s/g, ''), nm = v('od_name');
      await act(async () => {
        await must(db.from('clients').upsert({ phone: ph, name: nm }, { onConflict: 'phone' }));
        await insertOnce(e.target, 'customer_debts', ({ user_id: S.cur, client_phone: ph, client_name: nm, amount_uzs: +v('od_sum'), due_date: v('od_due') || null, note: v('od_note') }));
      }, 'Eski qarz kiritildi');
    }
    if (id === 'lineAddF') {
      const title = v('la_title'); if (!title) return toast("Bo'lim nomini yozing");
      if (lineKeys().some((k) => lineTitle(k).toLowerCase() === title.toLowerCase())) return toast('Bunday bo\'lim bor');
      const key = 'b' + Date.now().toString(36);
      const lines = { ...S.company.lines, [key]: { title, brand: v('la_brand'), phone: v('la_phone'), telegram: v('la_tg'), instagram: v('la_ig'), custom: true } };
      await act(() => settingsUpd({ company: { ...S.company, lines } }), `"${title}" bo'limi yaratildi`);
      if (!S.company.lines[key]) S.company.lines = lines;
      const ctx = lineAddCtx; lineAddCtx = null; closeModal();
      if (ctx?.back) { document.getElementById('modalRoot').innerHTML = ctx.back; for (const [i, val] of ctx.form || []) { const el = i && document.getElementById(i); if (el) el.value = val; } }
      for (const [i, val] of ctx?.main || []) { const el = document.getElementById(i); if (el && el.type !== 'file') el.value = val; }
      const sel = ctx && document.getElementById(ctx.target);
      if (sel) { sel.innerHTML = lineOptions(key); sel.value = key; }
      return;
    }
    if (id === 'warF') return warSearch(v('w_q'));
    if (id === 'featF') {
      const f = { ...(S.features || {}) }, sl = lineKeys().filter((k) => k !== 'servis');
      f.lowStock = document.getElementById('ft_low').checked; f.weekly = document.getElementById('ft_week').checked; f.monthly = document.getElementById('ft_month').checked; f.autoPost = document.getElementById('ft_post').checked;
      f.diagAsk = document.getElementById('ft_diag').checked; f.lunchAsk = document.getElementById('ft_lunch').checked; f.lunchFrom = v('ft_lunchFrom') || '11:00'; f.attendAsk = document.getElementById('ft_att').checked; f.attSlots = [[v('ft_s1') || '09:30', 'keldi'], [v('ft_s2') || '13:00', 'keldi'], [v('ft_s3') || '19:00', 'ketdi']].filter(([t]) => t); f.askFrom = v('ft_askFrom') || '09:00'; f.askTo = v('ft_askTo') || '20:00';
      f.minQty = Object.fromEntries(sl.map((k) => [k, Math.max(0, Math.round(+v('ft_min_' + k) || 0))]).filter(([, n]) => n > 0));
      f.channels = Object.fromEntries(sl.map((k) => { let c = v('ft_ch_' + k).replace(/^https?:\/\/t\.me\//, ''); if (c && !/^-?\d+$/.test(c) && !c.startsWith('@')) c = '@' + c; return [k, c]; }).filter(([, c]) => c));
      f.warranty = Object.fromEntries(lineKeys().map((k) => [k, { n: Math.max(0, Math.round(+v('ft_wn_' + k) || 0)), u: v('ft_wu_' + k) || 'oy' }]));
      await act(() => settingsUpd({ features: f }), 'Saqlandi');
    }
    if (id === 'pxF') {
      const pid = e.target.dataset.p, files = [...(document.getElementById('px_file').files || [])], vids = [...(document.getElementById('px_vid')?.files || [])], file = files[0] || vids[0], btn = e.target.querySelector('button.pri');
      const body = { warranty: { n: Math.max(0, Math.round(+v('px_wn') || 0)), u: v('px_wu') || 'oy' }, min_qty: v('px_min') === '' ? '' : String(Math.max(0, Math.round(+v('px_min')))), cond: v('px_cond') || 'yangi' };
      if (btn) { btn.disabled = true; btn.textContent = vids.length ? 'Video yuklanmoqda…' : file ? 'Rasm yuklanmoqda…' : 'Saqlanmoqda…'; }
      try {
        if (files.length) { const cur = [...(S.products.find((x) => x.id === pid)?.photos || [])]; for (const f of files.slice(0, Math.max(0, 10 - cur.length))) cur.push(await uploadPhoto(f, pid)); body.photos = cur; }
        if (vids.length) {
          if (S.products.find((x) => x.id === pid)?.offline) throw new Error('Tovar hali serverga yetib bormagan — internet kelgach video qo\'shing');
          const cur = [...(S.products.find((x) => x.id === pid)?.videos || [])], add = vids.slice(0, Math.max(0, VID_MAX - cur.length));
          add.forEach(vidCheck);
          for (const [k, f] of add.entries()) { if (btn) btn.textContent = `Video yuklanmoqda… ${k + 1}/${add.length}`; cur.push(await uploadVideo(f, pid)); }
          body.videos = cur;
        }
        await act(() => db.rpc('product_set_extra', { p_id: pid, p: body }).then(must0), 'Saqlandi');
        warSave(pid, body.warranty.n, body.warranty.u); pExtraModal(pid);
      } finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.textContent = 'Saqlash'; } }
    }
    if (id === 'peditF') {
      const pid = e.target.dataset.p || null, cc = v('pe_ccur'), sc = v('pe_scur'), cost = v('pe_cost'), sell = v('pe_sell');
      const body = { id: pid, name: v('pe_name').trim(), barcode: v('pe_bar').trim(), line: v('pe_line'), qty: Math.max(0, Math.round(+v('pe_qty') || 0)),
        cost_usd: cost === '' ? null : (cc === 'uzs' ? Math.round(+cost / S.rate * 100) / 100 : +cost) };
      if (sell !== '') { if (sc === 'uzs') body.sell_uzs = Math.round(+sell); else { body.sell_usd = +sell; body.sell_uzs = null; } }
      const pc = v('pe_cond'), oldC = pid ? (S.products.find((x) => x.id === pid)?.cond || 'yangi') : 'yangi';
      await act(() => db.rpc('owner_product_save', { p: body }).then(must0).then((nid) => (pc !== oldC && (nid || pid) ? db.rpc('product_set_extra', { p_id: nid || pid, p: { cond: pc } }).then(must0) : null)), 'Tovar saqlandi');
      closeModal();
    }
    if (id === 'seditF') {
      const ts = uzToDate(v('se_d'), v('se_t') || '12:00:00');
      await act(() => db.rpc('owner_sale_edit', { p_sale: e.target.dataset.s, p_pay: document.getElementById('se_pay').disabled ? null : v('se_pay'), p_ts: ts.toISOString() }).then(must0), 'Sotuv yangilandi');
      for (const k of Object.keys(extraSales)) delete extraSales[k];
      saleEditModal(e.target.dataset.s);
    }
    if (e.target.classList?.contains('sitemF')) {
      const f = e.target, sid = document.getElementById('seditF')?.dataset.s;
      await act(() => db.rpc('owner_sale_item_edit', { p_item: +f.dataset.i, p_qty: Math.round(+f.querySelector('[name=q]').value || 1), p_price: Math.round(+f.querySelector('[name=p]').value || 0) }).then(must0), 'Sotuv qatori yangilandi');
      for (const k of Object.keys(extraSales)) delete extraSales[k];
      if (sid) saleEditModal(sid);
    }
    if (id === 'mvF') { await act(() => db.rpc('owner_move_edit', { p_id: +e.target.dataset.m, p_delta: Math.round(+v('mv_d') || 0) }).then(must0), 'Ombor harakati yangilandi'); closeModal(); }
    if (id === 'clkF') {
      await act(() => settingsUpd({ clock: { tz: v('ck_tz'), adj: Math.round(+v('ck_adj') || 0), sync: document.getElementById('ck_sync').checked } }), 'Soat sozlamasi saqlandi');
    }
    if (id === 'discF') {
      const d = {}; for (const k of lineKeys()) { const tp = v('dt_' + k), val = Math.max(0, +v('ds_' + k) || 0); d[k] = { type: tp, v: tp === 'pct' ? Math.min(100, val) : val }; }
      await act(() => settingsUpd({ discount: d }), 'Narx tushirish chegarasi saqlandi');
    }
    if (id === 'credSetF') {
      await act(() => settingsUpd({ credit: { days: +v('cs_days') || 30, limit: +v('cs_limit') || 0, remindDays: +v('cs_rem') || 0 } }), 'Nasiya sozlamalari saqlandi');
    }
    if (id === 'debtF') {
      const bar = v('d_bar').trim(), q = +v('d_qty') || 1, sup = v('d_sup').trim();
      const r = await act(() => db.rpc('debt_stock_in', { p: { supplier: sup, phone: v('d_phone'), type: v('d_type'), name: v('d_name'), line: v('d_line'),
        qty: q, amount: v('d_sum'), currency: v('d_cur'), due: v('d_due'), note: v('d_note'), barcode: bar, sell: v('d_sell'), talon: v('d_talon') } }).then(must0),
        bar ? `Qarz yozildi va omborga +${q} dona kirim qilindi` : 'Qarz yozildi');
      if (r) { closeModal(); dSup = supKey(sup); dFilter = 'ochiq'; render(); }
    }
    if (id === 'damtF') {
      const did = e.target.dataset.d, p = {};
      const val = (x) => document.getElementById(x);
      if (val('da_sum')) { p.amount = v('da_sum'); p.currency = v('da_cur'); }
      p.talon = v('da_talon');
      if (val('da_sup')) Object.assign(p, { supplier: v('da_sup'), phone: v('da_phone'), name: v('da_name'), qty: v('da_qty'), note: v('da_note') });
      const ok = await act(() => db.rpc('debt_update', { p_id: did, p }).then(must0).then(() => true), 'Saqlandi');
      if (ok) closeModal();
    }
    if (id === 'spayF') {
      const key = e.target.dataset.k, b = supGroups().find((x) => x.key === key);
      const items = [...document.querySelectorAll('.sp_chk')].filter((x) => x.checked).map((x) => x.value);
      const ok = await act(() => db.rpc('supplier_pay', { p_supplier: b.name, p_items: items, p_amount: v('sp_amt') === '' ? null : +v('sp_amt'), p_currency: v('sp_cur'), p_note: v('sp_note') }).then(must0).then(() => true), "Qarz berildi — tarixga yozildi");
      if (ok) closeModal();
    }
    if (id === 'impClF') {
      const rows = v('imp_txt').split('\n').map((l) => l.split(/[;,\t]/).map((x) => x.trim())).filter((r) => r[0] && r[1]);
      const list = rows.map(([phone, name]) => ({ phone: phone.replace(/\s/g, ''), name }));
      if (!list.length) return toast('Har qatorda: telefon; ism');
      await act(() => must(db.from('clients').upsert(list, { onConflict: 'phone' })), `${list.length} ta mijoz qo'shildi`);
    }
  } catch (err) { if (!err?._shown) toast(err?.message || String(err)); }
}
const must0 = (r) => { if (r.error) throw r.error; return r.data; };

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'scanIn') {
    showSugg(t.value);
  }
  if (t.classList?.contains('wk_a')) wkCalc();
  if (t.id === 'pt_q') {
    const pr = partFind(t.value), info = document.getElementById('pt_info');
    if (info) info.innerHTML = pr ? `<b>${esc(pr.name)}</b> · omborda ${pr.qty} dona · narxi <b class="num">${fmt(priceUzs(pr))}</b> so'm` : '';
    const pe = document.getElementById('pt_price'); if (pe && pr) pe.placeholder = String(priceUzs(pr));
  }
  const keep = (id, set) => { if (t.id !== id) return; set(t.value); const pos = t.selectionStart; render(); const n = document.getElementById(id); n.focus(); n.setSelectionRange(pos, pos); };
  keep('oSearch', (x) => (oSearch = x)); keep('cSearch', (x) => (cSearch = x)); keep('rSearch', (x) => (rSearch = x)); keep('dSearch', (x) => (dSearch = x)); keep('nSearch', (x) => (nSearch = x));
  if (t.id === 'ns_phone') { nas.phone = t.value; const c = S.clients.find((c) => c.phone === t.value.replace(/\s/g, '')); if (c) { nas.name = c.name; const n = document.getElementById('ns_name'); if (n) n.value = c.name; } }
  if (t.id === 'ns_name') nas.name = t.value;
  if (t.id === 'ns_pre') nas.prepaid = t.value;
  if (t.id === 'ns_due') nas.due = t.value;
  if (t.id === 'ns_note') nas.note = t.value;
  if (t.id === 'od_phone') { const c = S.clients.find((c) => c.phone === t.value.replace(/\s/g, '')); if (c) document.getElementById('od_name').value = c.name; }
  if (t.id === 'r_phone') { const c = S.clients.find((c) => c.phone === t.value.replace(/\s/g, '')); if (c) document.getElementById('r_name').value = c.name; }
  if (t.id === 'k_sell') kConv();
  if (t.id === 'k_cond') kSuggBox();
  if (t.id === 'k_name') { if (kSuggOff && kSuggOff !== t.value.trim()) kSuggOff = ''; clearTimeout(kSuggBox._t); kSuggBox._t = setTimeout(kSuggBox, 150); }
  if (t.id === 'd_bar') {
    const p = findByCode(t.value), h = document.getElementById('d_hint');
    if (p) { document.getElementById('d_name').value = p.name; document.getElementById('d_line').value = p.line || 'kompyuter'; if (h) h.textContent = `Mavjud tovar: omborda ${p.qty} dona. Sotish narxini bo'sh qoldirsangiz eski narx (${fmt(priceUzs(p))} so'm) qoladi.`; }
    else if (h) h.textContent = t.value.trim() ? "Yangi tovar: sotish narxini kiriting — omborga qo'shiladi." : "Shtrix-kod kiritilsa tovar omborga qo'shiladi va sotuvda skanerlanadi; sotilganda ombordan o'zi ayriladi.";
  }
  if (t.id === 'k_bar') {
    const p = findByCode(t.value);
    if (p) { k_name.value = p.name; k_line.value = p.line || 'kompyuter'; const kc = document.getElementById('k_cond'); if (kc) kc.value = p.cond || 'yangi'; if (owner()) { if (p.sellUzs && kCur !== 'uzs') setKCur('uzs'); k_cost.value = kCur === 'uzs' ? Math.round(p.costUsd * S.rate / 1000) * 1000 : p.costUsd; k_sell.value = kCur === 'uzs' ? priceUzs(p) : p.sellUsd; kConv(); } k_hint.textContent = p.qty > 0 ? `Mavjud tovar: omborda ${p.qty} dona` : 'Tugagan tovar (0 dona) — kirimdan keyin yana omborda ko\'rinadi'; kSuggOff = p.name.trim(); kSuggBox(); }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target.id === 'k_bar' || e.target.id === 'd_bar')) {
    e.preventDefault();
    const code = e.target.value.trim(); if (!code) return;
    e.target.dispatchEvent(new Event('input', { bubbles: true }));
    const ex = S.products.some((p) => p.barcode === code), pre = e.target.id === 'd_bar' ? 'd_' : 'k_';
    (document.getElementById(pre + (ex ? 'qty' : 'name')))?.focus();
  }
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  try {
    if (t.id === 'rFilter') { rFilter = t.value; render(); }
    if (t.id === 'eMonth') { eMonth = t.value; render(); }
    if (t.id === 'dFilter') { dFilter = t.value; render(); }
    if (t.id === 'sp_all') { document.querySelectorAll('.sp_chk').forEach((x) => (x.checked = t.checked)); spRecalc(true); }
    if (t.classList?.contains('sp_chk')) spRecalc(true);
    if (t.id === 'nFilter') { nFilter = t.value; render(); }
    if (t.id === 'salMon') { salMon = t.value; keepScroll(render); }
    if (t.id === 'k_cur') setKCur(t.value);
    if (t.id === 'mvFilter') { mvFilter = t.value; keepScroll(render); }
    if (t.id === 'anFrom' || t.id === 'anTo') { anFrom = document.getElementById('anFrom').value; anTo = document.getElementById('anTo').value; keepScroll(render); }
    if (t.id === 'px_vid') { const box = document.getElementById('px_vprev'); try { [...t.files].forEach(vidCheck); if (box) box.innerHTML = [...t.files].map((f) => `<div class="vd" style="opacity:.75" title="Saqlash bosilganda yuklanadi"><video src="${URL.createObjectURL(f)}" muted playsinline preload="metadata"></video><div class="small muted">${esc(f.name)} · ${(f.size / 1048576).toFixed(1)} MB</div></div>`).join(''); } catch (er) { t.value = ''; if (box) box.innerHTML = ''; toast(er.message); } }
    if (t.dataset.vrep) {
      const pid = t.dataset.vrep, i = +t.dataset.i, f = t.files?.[0], pr = S.products.find((x) => x.id === pid); if (!f || !pr) return;
      const lab = t.closest('label'); if (lab) lab.firstChild.textContent = 'Yuklanmoqda… ';
      try {
        const old = (pr.videos || [])[i], url = await uploadVideo(f, pid), vv = [...(pr.videos || [])]; vv[i] = url;
        await act(() => db.rpc('product_set_extra', { p_id: pid, p: { videos: vv } }).then(must0), 'Video almashtirildi'); storageDrop(old); pExtraModal(pid);
      } catch (er) { if (!er?._shown) toast(er?.message || String(er)); if (lab && document.body.contains(lab)) lab.firstChild.textContent = '↻ Almashtirish'; }
    }
    if (t.id === 'px_file') { const box = document.getElementById('px_prev'); if (box) box.innerHTML = [...t.files].map((f) => `<div class="ph" style="background-image:url('${URL.createObjectURL(f)}');opacity:.7" title="Saqlash bosilganda yuklanadi"></div>`).join(''); }
    if (t.id === 'ck_tz' || t.id === 'ck_adj' || t.id === 'ck_sync') { CLK.tz = document.getElementById('ck_tz').value; CLK.adj = +document.getElementById('ck_adj').value || 0; CLK.sync = document.getElementById('ck_sync').checked; const pv = document.getElementById('ckPrev'); if (pv) pv.textContent = dts(nowFix()); }
    if (t.dataset.cp != null || t.dataset.cd != null || t.dataset.cu != null) {
      const i = +(t.dataset.cp ?? t.dataset.cd ?? t.dataset.cu), c = cart[i]; if (!c) return;
      const lp = c.listUzs || c.priceUzs, mn = minPrice({ ...c, listUzs: lp }); let val;
      if (t.dataset.cp != null) { val = Math.round(+t.value || 0); c.dv = ''; }
      else {
        c.du = document.querySelector(`[data-cu="${i}"]`).value; c.dv = document.querySelector(`[data-cd="${i}"]`).value;
        const dv = +c.dv || 0, amt = c.du === 'uzs' ? dv : c.du === 'usd' ? dv * S.rate : lp * dv / 100;
        val = Math.round((lp - amt) / 100) * 100;
      }
      if (val > lp) { val = lp; toast("Asl narxdan yuqori qo'yib bo'lmaydi"); }
      if (val < mn) { val = mn; c.dv = ''; toast(`Chegara: ko'pi bilan ${discLim(c.line)} — eng kam narx ${fmt(mn)} so'm`); }
      c.priceUzs = val; render();
    }
    if (t.id === 'pay') { payMode = t.value; render(); }
    if (t.id === 'ns_phone' || t.id === 'ns_pre') keepScroll(render);
    if (t.id === 'saleDate') { saleDate = t.value && t.value <= today() ? t.value : today(); render(); }
    if (t.id === 'qMon') { qMon = t.value; keepScroll(render); }
    if (t.id === 'davMon') { davMon = t.value; keepScroll(render); }
    if (t.dataset.tgid) { const v = t.value.replace(/\D/g, ''); await act(() => must(db.from('profiles').update({ tg_id: v ? Number(v) : null }).eq('id', t.dataset.tgid)), v ? 'Telegram ID saqlandi' : "Telegram ID o'chirildi"); }
    if (t.id === 'kaDay') { const d = t.value && t.value <= today() ? t.value : today(); await loadDay(d); kaDay = d; kaOpen = null; keepScroll(render); }
    if (t.id === 'histDay') { const d = t.value && t.value <= today() ? t.value : today(); await loadDay(d); histDay = d; render(); }
    if (t.id === 'rt_item') { const o = t.selectedOptions[0]; const q = document.getElementById('rt_qty'); q.max = o.dataset.left; if (+q.value > +o.dataset.left) q.value = o.dataset.left; }
    if (t.id && t.id.startsWith('sk_')) { drawStickers(t.id === 'sk_size'); if (t.id === 'sk_wn' || t.id === 'sk_wu') { const n = document.getElementById('sk_wn').value, u = document.getElementById('sk_wu').value; if (stkCtx.pid) warSave(stkCtx.pid, n, u); else if (stkCtx.line === 'servis') warSave('servis', n, u); } }
    if (['lb_size', 'lb_w', 'lb_h', 'lb_n', 'lb_price', 'lb_wn', 'lb_wu', 'lb_noct'].includes(t.id)) drawLabels(t.id === 'lb_size');
    if (t.dataset.perm) {
      const col = { canExpense: 'can_expense', seeSalary: 'see_salary', canDebt: 'can_debt', canReturn: 'can_return', canCredit: 'can_credit', canStock: 'can_stock', canDiscount: 'can_discount', canCancel: 'can_cancel' }[t.dataset.perm];
      await act(() => must(db.from('profiles').update({ [col]: t.checked }).eq('id', t.dataset.u)), t.checked ? 'Ruxsat yoqildi' : "Ruxsat o'chirildi");
    }
    if (t.dataset.mod) await act(() => settingsUpd({ mods: { ...S.mods, [t.dataset.mod]: t.checked } }), t.checked ? 'Modul yoqildi' : "Modul o'chirildi");
    if (t.dataset.st) {
      const talon = +t.dataset.st, st = t.value;
      await act(() => must(db.from('repairs').update({ status: st, ...(st === 'tayyor' ? { notified_at: null } : {}) }).eq('talon', talon)),
        st === 'tayyor' ? `№${talon} tayyor. Mijozga 5 daqiqa ichida xabar ketadi` : `№${talon}: ${stName(st)}`);
    }
    if (t.dataset.fee) await act(() => must(db.from('repairs').update({ fee_uzs: +t.value || 0 }).eq('talon', +t.dataset.fee)), 'Narx saqlandi');
  } catch {}
});

function drawLabels(fromSel) {
  const sh = document.getElementById('lbSheet'); if (!sh) return;
  const pr = S.products.find((x) => x.id === sh.dataset.p);
  const n = Math.min(200, Math.max(1, +document.getElementById('lb_n').value || 1));
  const war = { n: +document.getElementById('lb_wn')?.value || 0, u: document.getElementById('lb_wu')?.value || 'oy', noct: !!document.getElementById('lb_noct')?.checked };
  warSave(pr.id, war.n, war.u);
  sh.innerHTML = labelHtml(pr, readSize('lb', fromSel), document.getElementById('lb_price').checked, war);
  fitBox(sh.firstElementChild, sh.querySelector('.ln'));
  const one = sh.firstElementChild.outerHTML;
  sh.innerHTML = Array(Math.min(n, 24)).fill(one).join('') +
    (n > 24 ? `<p class="small muted" style="width:100%;text-align:center;margin:0">… jami ${n} ta</p>` : '');
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button,[data-close]');
  if (e.target.classList.contains('modal-bg')) { closeModal(); return; }
  if (!b) return;
  try {
    if (b.id === 'roleBtn') accountModal();
    if (b.id === 'rateChip') {
      if (!owner()) return toast("Kursni faqat rahbar o'zgartiradi");
      modal(`<h3>Bugungi dollar kursi</h3><form id="rateF" style="display:grid;gap:10px">
        <label>1 $ = necha so'm<input id="rf_rate" type="number" min="1" step="1" required value="${S.rate}" class="num" style="font-size:22px"></label>
        <p class="small muted" style="margin:0">Saqlangach, barcha tovarlarning so'mdagi narxi yangi kurs bo'yicha hisoblanadi.</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
      setTimeout(() => { const i = document.getElementById('rf_rate'); i?.focus(); i?.select(); }, 0);
    }
    if (b.id === 'logoutBtn') { try { localStorage.removeItem(LAST_UID); } catch {} await db.auth.signOut(); closeModal(); cart = []; location.hash = ''; showLogin(); }
    if (b.dataset.pay) payModal(b.dataset.pay);
    if (b.dataset.salpay) salPayModal(b.dataset.salpay, b.dataset.salmon);
    if (b.dataset.cam) {
      const target = b.dataset.cam;
      camScan((code) => {
        const el = document.getElementById(target); if (!el) return;
        el.value = code;
        if (target === 'scanIn') document.getElementById('scanF').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        else if (target === 'w_q') warSearch(code);
        else { el.dispatchEvent(new Event('input', { bubbles: true })); const ex = S.products.some((p) => p.barcode === code); (document.getElementById(target === 'd_bar' ? (ex ? 'd_qty' : 'd_name') : (ex ? 'k_qty' : 'k_name')))?.focus(); }
      });
    }
    if ('kpiadd' in b.dataset) kpiModal({ userId: b.dataset.kpiadd });
    if (b.dataset.kpiedit) kpiModal({ id: b.dataset.kpiedit });
    if (b.dataset.kpisale) {
      const sl = S.sales.find((x) => x.id === b.dataset.kpisale), ex = (S.kbon || []).find((k) => k.saleId === b.dataset.kpisale);
      if (ex) kpiModal({ id: ex.id });
      else if (sl) kpiModal({ userId: sl.userId, saleId: sl.id, reason: `Sotuv №${sl.no}: ` + sl.items.map((i) => i.name.split('|')[0].trim()).join(', ') });
    }
    if (b.dataset.kbdel) { await act(() => must(db.from('kpi_bonus').delete().eq('id', b.dataset.kbdel)), "KPI o'chirildi"); closeModal(); }
    if (b.dataset.salchek) await salChekModal(b.dataset.salchek, b.dataset.mon);
    if (b.dataset.expedit) expEditModal(b.dataset.expedit);
    if (b.dataset.rpart) partModal(+b.dataset.rpart);
    if (b.dataset.rwork) workModal(+b.dataset.rwork);
    if (b.id === 'wkAdd') { document.getElementById('wkRows').insertAdjacentHTML('beforeend', document.getElementById('wkTpl').innerHTML); wkCalc(); }
    if (b.id === 'wkClear') { const t = +document.getElementById('workF').dataset.t; await act(() => db.rpc('repair_set_workers', { p_talon: t, p_items: [] }).then(must0), "Bo'lish bekor qilindi"); closeModal(); }
    if (b.dataset.phdel || b.dataset.phmain) {
      const pid = b.dataset.phdel || b.dataset.phmain, i = +b.dataset.i, pr = S.products.find((x) => x.id === pid); if (!pr) return;
      const ph = [...(pr.photos || [])];
      if (b.dataset.phdel) ph.splice(i, 1); else ph.unshift(...ph.splice(i, 1));
      await act(() => db.rpc('product_set_extra', { p_id: pid, p: { photos: ph } }).then(must0), b.dataset.phdel ? "Rasm o'chirildi" : 'Asosiy rasm almashtirildi');
      pExtraModal(pid);
    }
    if (b.dataset.vdel) {
      const pid = b.dataset.vdel, i = +b.dataset.i, pr = S.products.find((x) => x.id === pid); if (!pr) return;
      if (!confirm("Video o'chirilsinmi?")) return;
      const vv = [...(pr.videos || [])], [old] = vv.splice(i, 1);
      await act(() => db.rpc('product_set_extra', { p_id: pid, p: { videos: vv } }).then(must0), "Video o'chirildi"); storageDrop(old);
      pExtraModal(pid);
    }
    if (b.dataset.share) await shareProduct(b.dataset.share);
    if (b.dataset.openurl) window.open(b.dataset.openurl, '_blank', 'noopener');
    if (b.dataset.fxtog) {
      const u = S.users.find((x) => x.id === b.dataset.fxtog), k = b.dataset.k, f = { ...(u?.fixedKpi || {}) };
      if (!u) return;
      if (+f[k] > 0) { f[k + '_off'] = f[k]; delete f[k]; } else if (+f[k + '_off'] > 0) { f[k] = f[k + '_off']; delete f[k + '_off']; }
      await act(() => must(db.from('staff_pay').upsert({ user_id: u.id, oklad: u.oklad, kpi: u.kpi, kpi_base: u.kpiBase, fixed_kpi: f })), `${u.name}: ${lineNm(k)} KPI ${+f[k] > 0 ? 'yoqildi' : "o'chirildi"}`);
    }
    if (b.dataset.saldel) {
      const x = S.salPays.find((y) => String(y.id) === b.dataset.saldel);
      modal(`<h3>Oylik yozuvini o'chirish</h3><p>${esc(uName(x?.toUser))}: ${fmt(x?.amountUzs || 0)} so'm, ${x ? dts(x.ts) : ''}. O'chirilsinmi?</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Yo'q</button><button class="pri" data-saldelyes="${b.dataset.saldel}">Ha, o'chirish</button></div>`);
    }
    if (b.dataset.saldelyes) { await act(() => must(db.from('expenses').delete().eq('id', b.dataset.saldelyes)), "O'chirildi"); closeModal(); }
    if (b.id === 'bellChip') location.hash = 'bildirish';
    if (b.id === 'notifPerm' && 'Notification' in window) { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Bildirishnomalar yoqildi' : 'Ruxsat berilmadi'); render(); }
    if (b.id === 'notifAll') await act(() => must(db.from('notifications').update({ read: true }).eq('read', false)), 'Hammasi o\'qildi');
    if (b.dataset.nread) await act(() => must(db.from('notifications').update({ read: true }).eq('id', b.dataset.nread)));
    if (b.dataset.ndel) await act(() => must(db.from('notifications').delete().eq('id', b.dataset.ndel)));
    if (b.dataset.label) labelModal(b.dataset.label);
    if (b.id === 'repPrev') reportModal();
    if (b.dataset.stk) {
      const k = b.dataset.stk;
      if (k[0] === 'r') { const r = S.repairs.find((x) => x.talon == k.slice(1)); stickerModal({ line: 'servis', ref: '№' + tn(r.talon), war: warLoad('servis', 'servis'), from: r.doneTs || Date.now() }); }
      else { const p = S.products.find((x) => x.id === k.slice(1)); stickerModal({ line: p.line, war: warLoad(p.id, p.line), pid: p.id, name: (isBU(p) ? 'B/U · ' : '') + p.name }); }
    }
    if (b.dataset.rold || b.dataset.rold2) {
      const r = S.repairs.find((x) => x.talon === +(b.dataset.rold || b.dataset.rold2));
      if (r) { if (b.dataset.rold) document.getElementById('re_phone').value = r.phoneOld; else document.getElementById('re_phone2').value = r.phoneOld; toast("Saqlash tugmasini bosing"); }
    }
    if (b.dataset.lineadd) {
      const tgt = b.dataset.lineadd, sv = lineOf('servis');
      const ov = document.getElementById('modalRoot').innerHTML.trim() ? document.getElementById('modalRoot').innerHTML : '';
      lineAddCtx = { target: tgt, back: ov, form: ov ? [...document.querySelectorAll('#modalRoot input,#modalRoot select,#modalRoot textarea')].map((x) => [x.id, x.value]) : null,
        main: [...document.querySelectorAll('#main input,#main select,#main textarea')].filter((x) => x.id).map((x) => [x.id, x.value]) };
      modal(`<h3>Yangi bo'lim yaratish</h3><form id="lineAddF" style="display:grid;gap:10px">
        <label>Bo'lim nomi<input id="la_title" required placeholder="Masalan: Monitorlar, Printerlar, Telefonlar"></label>
        <label>Etiketka/chekdagi nom (brend)<input id="la_brand" value="${esc(sv.brand || S.company.name)}"></label>
        <label>Telefon<input id="la_phone" value="${esc(sv.phone || '')}" inputmode="tel"></label>
        <label>Telegram<input id="la_tg" value="${esc(sv.telegram || '')}"></label>
        <label>Instagram<input id="la_ig" value="${esc(sv.instagram || '')}"></label>
        <p class="small muted" style="margin:0">Telegram, Instagram va telefon COMPMIR (servis) bilan bir xil qo'yildi — xohlasangiz o'zgartiring. Keyin Sozlamalar → Firma ma'lumotlarida tahrirlanadi.</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Yaratish</button></div></form>`);
      setTimeout(() => document.getElementById('la_title')?.focus(), 0);
    }
    if (b.dataset.linedel) {
      const k = b.dataset.linedel, n = S.products.filter((p) => p.line === k).length;
      if (n) return toast(`Bu bo'limda ${n} ta tovar bor — avval ularni boshqa bo'limga o'tkazing`);
      const lines = { ...S.company.lines }; delete lines[k];
      await act(() => settingsUpd({ company: { ...S.company, lines } }), "Bo'lim o'chirildi");
    }
    if (b.dataset.torder) {
      timeOrder = timeOrder === 'desc' ? 'asc' : 'desc'; try { localStorage.setItem('comtech_torder', timeOrder); } catch {}
      for (const k of Object.keys(sortState)) if (k.startsWith(tab + '|')) delete sortState[k];
      try { sortSave(); } catch {}
      keepScroll(render); toast(timeOrder === 'desc' ? 'Yangilari tepada' : 'Eskilari tepada');
    }
    if (b.dataset.pedit) productEditModal(b.dataset.pedit);
    if (b.dataset.pextra) pExtraModal(b.dataset.pextra);
    if (b.dataset.kad) { const d = ymdUz(new Date((kaDay || today()) + 'T12:00:00').getTime() + (+b.dataset.kad) * 864e5); if (d <= today()) { await loadDay(d); kaDay = d; kaOpen = null; keepScroll(render); } }
    if (b.dataset.kaopen) { kaOpen = kaOpen === b.dataset.kaopen ? null : b.dataset.kaopen; keepScroll(render); }
    if (b.dataset.olow) { oLow = !oLow; keepScroll(render); }
    if (b.dataset.ocond !== undefined) { oCond = b.dataset.ocond; keepScroll(render); }
    if (b.dataset.oline !== undefined) { oLine = b.dataset.oline; keepScroll(render); }
    if (b.dataset.anp) { anPeriod = b.dataset.anp; keepScroll(render); }
    if (b.dataset.chpost) { const id = b.dataset.chpost, cp = S.products.find((x) => x.id === id); if (cp && adWait(cp)) return; await act(() => db.rpc('channel_post_now', { p_product: id }).then(must0), 'Navbatga qo\'yildi — 5 daqiqa ichida kanalga joylanadi'); pExtraModal(id); }
    if (b.dataset.copy) { const el = document.getElementById(b.dataset.copy); try { await navigator.clipboard.writeText(el.value); toast('Nusxalandi'); } catch { el.select(); document.execCommand('copy'); toast('Nusxalandi'); } }
    if (b.dataset.pdel) modal(`<h3>Tovarni o'chirish</h3><p>${esc(S.products.find((p) => p.id === b.dataset.pdel)?.name || '')} butunlay o'chirilsinmi? Sotuvlar tarixida nomi saqlanib qoladi.</p><div class="row" style="justify-content:flex-end"><button type="button" data-close>Yo'q</button><button class="pri" data-pdelyes="${b.dataset.pdel}">Ha, o'chirish</button></div>`);
    if (b.dataset.pdelyes) { await act(() => db.rpc('owner_product_delete', { p_id: b.dataset.pdelyes }).then(must0), "Tovar o'chirildi"); closeModal(); }
    if (b.dataset.sedit) saleEditModal(b.dataset.sedit);
    if (b.dataset.sdel) cancelModal('sotuv', b.dataset.sdel, 'Sotuv');
    if (b.dataset.cx) cancelModal(b.dataset.cx, b.dataset.cid, b.dataset.cl);
    if (b.dataset.cxyes) {
      const [fn, arg] = CX_RPC[b.dataset.cxyes], id = b.dataset.cid, reason = (document.getElementById('cx_reason')?.value || '').trim();
      const ok = await act(() => db.rpc(fn, { [arg]: b.dataset.cxyes === 'kirim' ? +id : id, p_reason: reason || null }).then(must0), 'Bekor qilindi — tarixda saqlandi');
      if (ok !== false) { for (const k of Object.keys(extraSales)) delete extraSales[k]; for (const k of Object.keys(extraReturns)) delete extraReturns[k]; }
      closeModal();
    }
    if (b.dataset.sdelyes) { await act(() => db.rpc('owner_sale_delete', { p_sale: b.dataset.sdelyes }).then(must0), 'Sotuv bekor qilindi'); for (const k of Object.keys(extraSales)) delete extraSales[k]; closeModal(); }
    if (b.dataset.mvedit) {
      const m = S.moves.find((x) => String(x.id) === b.dataset.mvedit);
      modal(`<h3>Ombor harakatini o'zgartirish</h3><p class="small muted">${esc(S.products.find((p) => p.id === m.productId)?.name || '')} · ${dts(m.ts)} · ${MV_N[m.reason] || m.reason}</p>
        <form id="mvF" data-m="${m.id}" style="display:grid;gap:10px"><label>Soni (+ kirim, − chiqim; 0 — yozuvni o'chirish)<input id="mv_d" type="number" step="1" value="${m.delta}" class="num" style="font-size:20px"></label>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
    }
    if (b.dataset.ckadj) { const i = document.getElementById('ck_adj'); i.value = (+i.value || 0) + (+b.dataset.ckadj); CLK.adj = +i.value; const pv = document.getElementById('ckPrev'); if (pv) pv.textContent = dts(nowFix()); }
    if (b.dataset.war) {
      const pre = b.dataset.war, n = document.getElementById(pre + '_wn'), u = document.getElementById(pre + '_wu');
      if (n && u) { n.value = b.dataset.wn; u.value = b.dataset.wu; if (pre === 'lb') drawLabels(); else if (pre === 'sk') { drawStickers(); if (stkCtx.pid) warSave(stkCtx.pid, n.value, u.value); else if (stkCtx.line === 'servis') warSave('servis', n.value, u.value); } }
    }
    if (b.dataset.genbar) { const el = document.getElementById(b.dataset.genbar); if (el) { el.value = genBarcode(); el.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('d_name')?.focus(); } }
    if (b.dataset.kuse || b.dataset.kcopy) { const p = S.products.find((x) => x.id === (b.dataset.kuse || b.dataset.kcopy)); if (p) kFill(p, !!b.dataset.kuse); }
    if (b.dataset.ksoff) { kSuggOff = document.getElementById('k_name')?.value.trim() || ''; document.getElementById('k_sugg').innerHTML = ''; }
    if (b.dataset.ozero) { oZero = !oZero; keepScroll(render); }
    if (b.id === 'genBar') { document.getElementById('k_bar').value = genBarcode(); document.getElementById('k_name').focus(); }
    if (b.dataset.dnew !== undefined) debtModal(b.dataset.dnew);
    if (b.dataset.dsup) { dSup = b.dataset.dsup; dFilter = 'ochiq'; window.scrollTo(0, 0); render(); }
    if (b.dataset.dback) { dSup = null; render(); }
    if (b.dataset.dflt) { dFilter = b.dataset.dflt; keepScroll(render); }
    if (b.dataset.dpay) supPayModal(b.dataset.dpay);
    if (b.dataset.dhist) supHistModal(b.dataset.dhist);
    if (b.dataset.damt) debtEditModal(b.dataset.damt);
    if (b.dataset.dhand) { const d = S.debts.find((x) => x.id === b.dataset.dhand); await act(() => db.rpc('debt_update', { p_id: d.id, p: { handed: !d.handedTs } }).then(must0), d.handedTs ? 'Belgi olib tashlandi' : 'Topshirildi deb belgilandi'); }
    if (b.dataset.spundo) { const id = b.dataset.spundo; modal(`<h3>To'lov bekor qilinsinmi?</h3><p class="muted" style="margin:0">Belgilangan tovarlar yana "Qarzda" bo'ladi.</p><div class="row" style="justify-content:flex-end"><button type="button" data-close>Yo'q</button><button class="pri" data-spundoyes="${id}">Ha, bekor qilish</button></div>`); }
    if (b.dataset.spundoyes) { await act(() => db.rpc('supplier_pay_undo', { p_id: b.dataset.spundoyes }).then(must0), "To'lov bekor qilindi"); closeModal(); }
    if (b.id === 'credChip') { nFilter = 'otgan'; location.hash = 'nasiya'; }
    if (b.dataset.cpay) cpayModal(b.dataset.cpay);
    if (b.dataset.cdue) {
      const d = S.cdebts.find((x) => x.id === b.dataset.cdue);
      modal(`<h3>${esc(d.name)}: muddatni o'zgartirish</h3><form id="cdueF" data-d="${d.id}" style="display:grid;gap:10px">
        <label>Yangi muddat<input id="cd_due" type="date" value="${d.due || ''}"></label>
        <label>Izoh<input id="cd_note" value="${esc(d.note)}"></label>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
    }
    if (b.dataset.cmsg) {
      const d = S.cdebts.find((x) => x.id === b.dataset.cmsg), txt = credMsg(d);
      try { await navigator.clipboard.writeText(txt); toast('Eslatma matni nusxalandi: Telegram yoki SMS ga joylang'); }
      catch { modal(`<h3>Eslatma matni</h3><textarea style="min-height:110px">${esc(txt)}</textarea><div class="row" style="justify-content:flex-end"><button type="button" data-close class="pri">Yopish</button></div>`); }
    }
    if (b.dataset.cdel) {
      const d = S.cdebts.find((x) => x.id === b.dataset.cdel);
      modal(`<h3>Nasiya o'chirilsinmi?</h3><p class="muted" style="margin:0">${esc(d.name)} · ${fmt(d.amount - d.paid)} so'm qoldiq. To'lovlar tarixi ham o'chadi.</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri" data-cdelyes="${d.id}">Ha, o'chirish</button></div>`);
    }
    if (b.dataset.cdelyes) { await act(() => must(db.from('customer_debts').delete().eq('id', b.dataset.cdelyes)), "Nasiya o'chirildi"); closeModal(); }
    if (b.dataset.return) returnModal(b.dataset.return);
    if (b.dataset.receipt) { const sl = [...S.sales, ...Object.values(extraSales).flat()].find((x) => x.id === b.dataset.receipt); if (sl) receiptModal(sl); }
    if (b.dataset.rentedit !== undefined) rentEditModal(b.dataset.rentedit);
    if (b.dataset.rentpay) rentPayModal(b.dataset.rentpay);
    if (b.dataset.rentmon) rentMonModal(b.dataset.rentmon, b.dataset.m);
    if (b.dataset.rentdel) {
      modal(`<h3>Ijara o'chirilsinmi?</h3><p class="muted" style="margin:0">${esc(rentName(b.dataset.rentdel))}. Oylar hisobi o'chadi, berilgan to'lovlar Rasxodlarda qoladi.</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri" data-rentdelyes="${b.dataset.rentdel}">Ha, o'chirish</button></div>`);
    }
    if (b.dataset.rentdelyes) { await act(() => must(db.from('rents').delete().eq('id', b.dataset.rentdelyes)), "Ijara o'chirildi"); closeModal(); }
    if (b.dataset.deldebt) {
      const d = S.debts.find((x) => x.id === b.dataset.deldebt);
      modal(`<h3>Qarz o'chirilsinmi?</h3><p class="muted" style="margin:0">${esc(d.supplier)} · ${esc(d.name)}. To'lovlar tarixi ham o'chadi.</p>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri" data-deldebtyes="${d.id}">Ha, o'chirish</button></div>`);
    }
    if (b.dataset.deldebtyes) { await act(() => must(db.from('supplier_debts').delete().eq('id', b.dataset.deldebtyes)), "Qarz o'chirildi"); closeModal(); }
    if (b.dataset.skin) { S.skin = b.dataset.skin; try { localStorage.setItem('comtech_skin2', S.skin); } catch {} applySkin(); render(); }
    if (b.dataset.view !== undefined) { viewUser = b.dataset.view || null; render(); window.scrollTo(0, 0); }
    if (b.dataset.active) await act(() => adminUsers({ action: 'set_active', user_id: b.dataset.u, active: b.dataset.active === '1' }), b.dataset.active === '1' ? 'Xodim yoqildi' : "Xodim o'chirildi");
    if (b.dataset.setpin) {
      const u = S.users.find((x) => x.id === b.dataset.setpin);
      modal(`<h3>${esc(u.name)}: tahrirlash</h3><form id="pinSetF" data-u="${u.id}" style="display:grid;gap:10px">
        <label>Ism<input id="ps_name" required value="${esc(u.name)}"></label>
        <label>Login<input id="ps_login" required maxlength="30" autocapitalize="none" value="${esc(u.login || '')}"></label>
        ${u.role==='owner'?'':`<label>Lavozim<select id="ps_role">${ROLE_OPTS(u.role)}</select></label>`}
        <label>Yangi parol (bo'sh qolsa, eskisi qoladi)<input id="ps_pin" maxlength="30" autocapitalize="none" placeholder="istalgan so'z yoki raqam"></label>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Bekor qilish</button><button class="pri">Saqlash</button></div></form>`);
    }
    if (b.hasAttribute('data-close')) closeModal();
    if (b.dataset.add) { const p = S.products.find((p) => p.id === b.dataset.add); document.getElementById('scanIn').value = ''; showSugg(''); addToCart(p); }
    if (b.dataset.q !== undefined) {
      const c = cart[+b.dataset.q]; const p = S.products.find((p) => p.id === c.id); const n = c.qty + +b.dataset.d;
      if (n > p.qty) return toast(`Omborda faqat ${p.qty} dona bor`);
      if (n < 1) cart.splice(+b.dataset.q, 1); else c.qty = n; render();
    }
    if (b.dataset.rm !== undefined) { cart.splice(+b.dataset.rm, 1); render(); }
    if (b.id === 'sellBtn') {
      b.disabled = true;
      const pm = document.getElementById('pay').value;
      if (pm === 'nasiya' && (!nas.phone.trim() || !nas.name.trim())) { b.disabled = false; return toast("Nasiya uchun mijozning telefoni va ismini yozing"); }
      const args = { p_items: cart.map((c) => (c.listUzs && c.priceUzs !== c.listUzs ? { product_id: c.id, qty: c.qty, price: c.priceUzs } : { product_id: c.id, qty: c.qty })), p_pay: pm, p_date: saleDate && saleDate !== today() ? saleDate : null };
      if (pm === 'nasiya') Object.assign(args, { p_client: nas.phone, p_client_name: nas.name.trim(), p_prepaid: +nas.prepaid || 0, p_due: nas.due || null, p_note: nas.note });
      let res;
      let op;
      try { ({ r: res, op } = await runOp('sale', args)); } catch { b.disabled = false; return; }
      cart = []; if (pm === 'nasiya') { nas = { phone: '', name: '', prepaid: '', due: '', note: '' }; payMode = 'naqd'; } render();
      const sale = S.sales.find((s) => s.id === (res ? res.id : 'off:' + op.id)); if (sale) receiptModal(sale);
    }
    if (b.dataset.talon) showTalon(+b.dataset.talon);
    if (b.dataset.ckpre) { const [w, h] = b.dataset.ckpre.split('x'); document.getElementById('pr_w').value = w; document.getElementById('pr_h').value = h; toast('O\'lcham tanlandi — "Saqlash"ni bosing'); }
    if (b.hasAttribute('data-cktest')) {
      // Saqlamasdan oldin ham namunani ko'rish: formadagi qiymatlar vaqtincha qo'llanadi
      const keep = S.printers, f = (i) => document.getElementById(i);
      S.printers = { ...keep, receiptW: f('pr_w').value, receiptH: f('pr_h').value, receiptFont: f('pr_font').value, ckTop: f('pr_ckTop').value, tkBottom: f('pr_tkBottom').value, tkBot: f('pr_tkBot').checked };
      const r = S.repairs.slice().sort((a, b) => b.talon - a.talon)[0] || { talon: S.nextTalon || 1, ts: Date.now(), name: 'Namuna mijoz', phone: '+998 90 123 45 67', device: 'Noutbuk', model: 'Acer Aspire 5', problem: 'Yoqilmayapti', feeUzs: 0 };
      try { modal(`<h3>Namuna talon</h3>${ticketHtml(r)}<div class="row" style="justify-content:flex-end"><button type="button" data-close>Yopish</button>${printBtn('ticket')}</div>`); } finally { S.printers = keep; }
    }
    if (b.dataset.redit) editRepair(+b.dataset.redit);
    if (b.dataset.print) {
      const w = b.dataset.print;
      if (w === 'ticket') {
        // Chekdan keyin qog'ozni surish: printer pichog'i / yirtish tishigacha chiqsin. Oxirida ko'rinadigan belgi bo'lmasa drayver bo'sh joyni tashlab yuboradi — shuning uchun kesish chizig'i qo'yiladi
        const feed = Math.min(60, Math.max(0, S.printers.feedMm == null || S.printers.feedMm === '' ? 15 : +S.printers.feedMm));
        const tail = feed ? `<div class="ckfeed" style="height:${feed}mm"></div><div class="ckcut">- - - - - ✂ - - - - -</div>` : '';
        printHtml(document.querySelector('.modal .ticket').outerHTML.replace(/<\/div>\s*$/, tail + '</div>'), +S.printers.receiptW || 80, +S.printers.receiptH || 0);
      }
      if (w === 'labels' && canStock()) { const pr = S.products.find((x) => x.id === document.getElementById('lbSheet')?.dataset.p), wn = +document.getElementById('lb_wn')?.value || 0, wu = document.getElementById('lb_wu')?.value || 'oy';
        if (pr && (!pr.warranty || +pr.warranty.n !== wn || pr.warranty.u !== wu)) { pr.warranty = { n: wn, u: wu }; db.rpc('product_set_extra', { p_id: pr.id, p: { warranty: { n: wn, u: wu } } }).then(() => {}, () => {}); } }
      if (w === 'labels') { const [lw, lh] = dims(readSize('lb')); const n = Math.min(200, Math.max(1, +document.getElementById('lb_n').value || 1)); const one1 = document.querySelector('#lbSheet .label').outerHTML; printHtml(Array(n).fill(one1).join(''), lw, lh); }
      if (w === 'stickers') { const [sw, sh] = dims(readSize('sk')); const n = Math.min(100, Math.max(1, +document.getElementById('sk_n').value || 1)); const one1 = document.querySelector('#skSheet .stk').outerHTML; printHtml(Array(n).fill(one1).join(''), sw, sh); }
    }
    if (b.id === 'copyDb') {
      const txt = JSON.stringify(S);
      try { await navigator.clipboard.writeText(txt); toast('Baza nusxalandi'); } catch { toast('Nusxalab bo\'lmadi'); }
    }
  } catch {}
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// Qurilma soati noto'g'ri bo'lsa ham ishlashi uchun: vaqt serverdan olinadi va butun ilovada shu ishlatiladi
const _RealDate = Date; let _skew = 0;
async function fixDeviceClock(cfg) {
  try {
    const t0 = _RealDate.now();
    let skew = NaN;
    try {
      const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 5000);
      const r = await fetch(`${cfg.url}/rest/v1/rpc/server_now`, { method: 'POST', signal: ac.signal, headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json' }, body: '{}' });
      clearTimeout(tm); const t1 = _RealDate.now();
      if (r.ok) { const srv = new _RealDate(await r.json()).getTime(); if (isFinite(srv)) { skew = srv - (t0 + t1) / 2; try { localStorage.setItem('compmir_skew', String(skew)); } catch {} } }
    } catch {}
    // Internet yo'q — oxirgi marta aniqlangan farq ishlatiladi
    if (!isFinite(skew)) { try { skew = +localStorage.getItem('compmir_skew'); } catch {} }
    if (!isFinite(skew)) return;
    if (Math.abs(skew) < 20000) return;   // 20 soniyadan kam farq — tegmaymiz
    _skew = skew;
    class SDate extends _RealDate { constructor(...a) { if (a.length === 0) super(_RealDate.now() + _skew); else super(...a); } static now() { return _RealDate.now() + _skew; } }
    window.Date = SDate; globalThis.Date = SDate;
    window.__clockSkew = skew;
  } catch {}
}
async function boot() {
  const cfg = getCfg();
  if (!cfg?.url || !cfg?.key) return showSetup();
  await fixDeviceClock(cfg);
  db = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  await enter();
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
// Yangi versiya chiqsa o'zi yangilanadi (forma ochiq bo'lmasa), aks holda tugma chiqadi
(function autoUpdate(){
  const mine = document.querySelector('script[type=module][src]')?.getAttribute('src');
  if (!mine || location.protocol !== 'https:') return;
  let shown = false;
  async function check(){
    try {
      const h = await fetch('./index.html?v=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
      if (h.includes('<script') && !h.includes(mine)) {
        const busy = document.querySelector('.modal, dialog[open]') || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
        if (!busy) return location.reload();
        if (shown) return; shown = true;
        const b = document.createElement('button');
        b.textContent = '🔄 Yangi versiya — yangilash';
        b.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;padding:12px 18px;border-radius:12px;border:0;background:#2bb673;color:#fff;font-weight:700;box-shadow:0 6px 20px rgba(0,0,0,.3)';
        b.onclick = () => location.reload();
        document.body.appendChild(b);
      }
    } catch {}
  }
  setInterval(check, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
boot();
