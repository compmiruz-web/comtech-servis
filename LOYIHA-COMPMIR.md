# COMPMIR dasturi — loyiha pasporti

> Bu fayl faqat **COMPMIR** dasturi haqida. Boshqa loyihalar (COM-TECH qurilmalari, Mecanuz avtomati va h.k.) bu yerga **qo'shilmaydi**.
> Yangi chatda shu faylni yuborsangiz, Claude loyihani boshidan tushunib davom ettiradi.

## Firma
- **COMPMIR** — kompyuter ta'mirlash ustaxonasi va savdo ofisi. Tel: **97-210-05-15**
- Yo'nalishlar:
  - **Servis (COMPMIR)** — Telegram/Instagram: @compmir
  - **NOUTBUK SAVDOSI** — Telegram @noutbuk_savdo, Instagram @noutbuk.savdo
  - **KOMPYUTER.UZ** (korpus, gaming, qismlar) — Telegram @kompyuterxon, Instagram @kompyuter.uz
- Printerlar: **XP-80** / WP230 (chek, talon), **Xprinter XP-365B** (etiketka, yopishtirgich)

## Dastur manzillari
- Ishlaydigan sayt (doim oxirgi versiya): https://compmiruz-web.github.io/comtech-servis/
- GitHub: https://github.com/compmiruz-web/comtech-servis (manba kod: `manba/` papkasida)
- Baza: Supabase, loyiha `ufdvanyjmfyjrdhrnalz` (comtech-servis)
- Telegram: hisobot guruhi `-4993928009`, zaxira baza guruhi `-5453553679`; bot tokeni Supabase sirlarida (`TG_BOT_TOKEN`)

## Tuzilishi
- Ilova: Vite + oddiy JavaScript (`manba/app/src/main.js`), PWA — Android, iOS, kompyuterda ishlaydi
- Baza o'zgarishlari: `manba/supabase/migrations/0001 … 0028` (0021 — ustaxona nazorati, 0022 — qarz bo'limlari, 0023 — KPI/zapchast/rasmlar)
- Server funksiyalari (Supabase Edge): `tick` (har 5 daqiqada), `tg-bot` (Telegram bot), `admin-users`
  - Dashboard uchun bitta faylli nusxalar: `manba/deploy/tick.ts`, `manba/deploy/tg-bot.ts`
  - "Verify JWT" o'chiq turishi shart
- Vaqt: hamma joyda Toshkent vaqti (kompyuter soati noto'g'ri bo'lsa ham server soati bilan to'g'rilanadi)

## Imkoniyatlar (hozir ishlaydi)
- **Lavozimlar:** rahbar, usta, sotuvchi, usta va sotuvchi; har xodimga alohida ruxsatlar (kirim, rasxod, oylik ko'rish, qarz, vazvrat, nasiya, narx tushirish)
- **Ombor:** dollarda kelish, so'mda yoki dollarda sotish, kunlik kurs, shtrix-kod (USB skaner va telefon kamerasi), bo'limlar (qo'lda yangi bo'lim yaratish), kirim vaqti, rahbar barcha narx va sonlarni tahrirlaydi
- **Sotuv:** savat, chek, oldingi kun sotuvi, vazvrat, nasiya, narx tushirish chegarasi (%, so'm yoki $)
- **Ustaxona:** talon (raqam daftardan davom etadi), qo'shimcha va eski raqam, holatlar, "Tayyor"da mijozga Telegram/SMS
- **Rasxodlar, oylik va KPI**, oylik berish tarixi, tovar qarzlari (qarzga olingan tovar darhol omborga kiradi)
- **Hisobot** va **bildirishnomalar:** kunlik / oylik foyda yoki zarar
- **Telegram:** 21:00 kunlik hisobot (rasm + matn + Excel), 00:00 baza zaxirasi (JSON + Excel)
- **Etiketka va yopishtirgich:** kafolat muddati, to'liq parametrlar, narx (ixtiyoriy)
- **Mavzu ranglari**, "yangisi tepada" tartibi, jonli soat

### 2026-11-08 da qo'shilgan
1. **Mijozlar boti:** talon raqamini yozsa holati chiqadi (narxni faqat raqam egasi ko'radi); tayyor bo'lganda "🚗 Olib ketaman" / "📞 Qo'ng'iroq qiling" tugmalari → guruhga va rahbarga xabar, Ustaxonada belgi
2. **Kam qolgan tovar:** chegaradan kam qolsa guruhga "buyurtma qilish kerak" (kompyuter qismlari: 2 dona; noutbuklar: o'chiq; har tovarga alohida — Ombor → 📷)
3. **Tahlil** bo'limi: eng ko'p sotilgan / eng foydali tovarlar, bo'limlar, sotuvchilar, ustalar, grafik; dushanba 09:00 haftalik, oyning 1-kuni 09:00 oylik tahlil guruhga
4. **Kafolat** bo'limi: shtrix-kod yoki seriya bo'yicha — kimga, qachon sotilgan, kafolat amalda / tugagan
5. **Telegram kanallarga joylash:** yangi tovar rasm, narx, kafolat bilan (Sozlamalar → Avtomatik xabarlar va kanallar; bot kanalga admin bo'lishi kerak; hozircha o'chiq)

### 2026-11-08 (2) — Ustaxona nazorati
- Guruhga so'rov: "Qabul qilindi"dagi har talon bo'yicha "🔍 Diagnostika qildingizmi?" (tugmalar: Diagnostika qilinyapti / Ta'mirga o'tdi / ✅ Tayyor / 1 soatdan keyin so'ra). "Tayyor"da narx yozilmagan bo'lsa bot guruhda narxni so'raydi — xabarga javob qilib yoziladi (150000, 150 ming), keyin mijozga xabar ketadi. Javob bo'lmasa **har 30 daqiqada** qayta (eski xabar o'chib, yangisi pastga tushadi, "N-marta so'ralyapti" yoziladi)
- "Diagnostikada" 2 soatdan oshsa: "Natijasi qanday?" (Ta'mirga o'tdi / Tayyor)
- Alohida so'rov faqat oxirgi 7 kunda qabul qilingan talonlarga; eskilari (holati yangilanmagan) kuniga bir marta bitta umumiy xabarda
- Faqat ish vaqtida (odatiy 09:00–20:00), Sozlamalar → Avtomatik xabarlar va kanallar'da yoqish/o'chirish va vaqt
- Dasturda Ustaxona ro'yxati muddatga qarab rangda: 1 kun sariq, 3 kun to'q sariq, 5 kun qizil, 8+ kun qizil miltillaydi; tepada "⚠️ Ustaxona nazorati" paneli
- **Botda rahbar rejimi:** Sozlamalar → Telegram → "Botda boshqaruvchilar" (Telegram ID; rahbar: 726304835). Botga talon raqami yoki telefonning oxirgi 4+ raqamini yozsa talon chiqadi — holat tugmalari (Qabul / Diagnostika / Ta'mir / Tayyor / Topshirildi) va "💰 Narxni o'zgartirish". Tayyor'da narx bo'lmasa so'raydi
- **Chek va talon sozlamalari** (Sozlamalar → Printerlar): qog'oz eni va bo'yi (tayyor: 57×60, 58 rulon, 80 rulon), shrift kattaligi (juda kichik … eng katta), tepaga / sotuv cheki pastiga / talon pastiga qo'shimcha matn, "Namuna talonni ko'rish"
- **Talonda bot QR kodi:** skanerlansa `t.me/<bot>?start=t<talon>` — bot talon holatini ko'rsatadi va raqam ulashni so'raydi; bot nomi tick orqali avtomatik aniqlanadi (Sozlamalar → Telegram → "Bot nomi")
- **Chekdan keyin qog'oz surish** (Sozlamalar → Printerlar, odatiy 15 mm) + "✂" kesish chizig'i — chek yirtish tishigacha o'zi chiqadi; avtomatik kesish XP-80 drayverida (Настройки печати → Paper Cut), yo'riqnoma dasturda

### 2026-11-12 — Qarzga olingan tovarlar bo'limlari
- Qarzlar sahifasi kimdan olingani bo'yicha kartalarga bo'lingan (masalan "Muhammadyusuf Alo servis"); bosilganda o'sha kishidan qachon nima olingani chiqadi
- Summa ixtiyoriy (keyin "+ Summa" bilan qo'shiladi; bor summani faqat rahbar o'zgartiradi); xodimlar ham barcha qarzlarni ko'radi va yozadi
- Servis mijozi uchun olingan tovar talonga bog'lanadi; mijoz qurilmasini olib ketganda (talon "berildi") "✅ Topshirildi" o'zi qo'yiladi, qo'lda ham belgilanadi
- "💵 Qarzni berish": tovarlarni belgilab bitta to'lov (summa ixtiyoriy); "🕘 Tarix" — berilgan qarzlar ro'yxati; rahbar to'lovni bekor qila oladi
- Rangli qatorlar: sariq — qarzda, ko'k — topshirilgan, yashil — qarzi berilgan, qizil — muddati o'tgan
- **Ombor bo'limlarga ajratilgan:** tepada bo'lim kartalari (Hammasi / Noutbuklar / Kompyuter / qo'lda yaratilganlar — xil, dona, kam qolgan, qiymat); har bo'lim alohida jadvalda; kartani bossangiz faqat o'sha bo'lim, kirim formasida bo'lim o'zi tanlanadi

> ✅ **Joylandi (2026-11-12):** 0022 bazaga qo'yildi, `tick` yangilandi, sayt yangi versiyada.

### 2026-11-12 (2) — KPI, zapchast, rasmlar
- **Qo'lda KPI:** Xodimlar → Oylik hisobi → "+ KPI" (summa, sababi, oy; jarima — minus); sotuvlar ro'yxatida har sotuvga "+ KPI". Jadval `kpi_bonus`, oylikka qo'shiladi
- **Oylik cheki** (`payroll_detail`): oklad, servis talonlari, sotuvlar, KPI %, qo'lda KPI sabablari, berilganlar, qoldiq; oylik berilganda o'zi chiqadi, "🧾 Chek" tugmasi
- **Tahrirlash:** rasxodlar va oylik berish tarixi ✎ (faqat rahbar)
- **Talonga zapchast:** Ustaxona → "🧩 Zapchast" — ombordan sotuv talonga bog'lanadi (`sales.repair_talon`), talonda Jami = servis + zapchast
- **Ishni bo'lish:** "👥 Ish" — servis summasini ustalarga (`repair_workers`); KPI har kimga o'z summasidan, qolgani hech kimga
- **Yopishtirgich:** talon raqami katta
- **Rasmlar:** tovarga 10 tagacha (`products.photos`), Telegram kanalga albom; "📷 Instagram'ga post" — telefonda ulashish, matn nusxalanadi

### 2026-11-13 — Kunlik savdo analitikasi (Hisobot, rahbar)
- Hisobot tepasida yangi dizayndagi blok: kun tanlash (‹ › va sana), tushum, foyda, cheklar, o'rtacha chek, vazvrat — kechagiga nisbatan ▲▼ %; soatlar bo'yicha savdo grafigi (hozirgi soat ajralib turadi), to'lov turlari ulushi
- Har bir xodim kartochkasi: tushum, savdodagi ulushi (avatar halqasi), cheklar, dona, foyda, topshirilgan remontlar, vazvrat, eng ko'p sotgani; bosilsa shu kungi sotuvlari vaqti bilan; savdosi yo'qlar xira; 🥇🥈🥉 reyting
- "Kun yetakchilari" — eng ko'p tushum keltirgan 5 tovar
- Xodim kartochkasi bosilsa: 🛒 sotuvlar (vaqt, chek №, har tovar narxi, to'lov turi, zapchast bo'lsa qaysi talon/mijozga), 🔧 servis ishlari (talon №, mijoz ismi va telefoni, qurilma, nima ish qilingani, topshirilgan vaqt, ustaga tushgan summa — ish bo'lingan bo'lsa ulushi), ↩ vazvratlar; kartochka summasi = savdo + servis

### 2026-11-13 (2) — Yangi dizayn "Aurora" (butun dastur)
- Butun dastur kunlik analitika bloki uslubida: indigo→firuza nurli yon panel (telefonda pastki shishasimon panel), tepasida rangli chiziqli shishasimon kartalar, gradient tugmalar, nurli kartochkalar, gradient sarlavhalar; yorug' va qorong'i rejimda ishlaydi
- Odatiy mavzu — "Aurora (yangi)"; eski ranglar (Yashil, Ko'k, Bordo, Binafsha, Grafit, Tun) Sozlamalar → Mavzu'da tanlanadi

### 2026-11-13 (3) — Chiroyli Excel fayllar
- 00:00 baza zaxirasi Excel'i endi o'qish uchun: Xulosa, Ombor (bo'limlar bo'yicha rangli; kelish $, sotish so'm/$, jami, kafolat, kam qolgan — qizil), Talonlar (ustaxonada / topshirilgan; mijoz, telefon, qurilma, muammo, holat rangi, servis + zapchast), Sotuvlar (kunlar bo'yicha, kelish narxi, tannarx, foyda, mijoz, talon), Mijozlar, Nasiyalar, Tovar qarzlari (kimdan olingani bo'yicha), Rasxodlar (oylar bo'yicha), Vazvratlar, Xodimlar
- 21:00 kunlik hisobot Excel'i ham shu uslubda; to'liq tiklash uchun JSON fayl avvalgidek
- Kutubxona: `npm:xlsx-js-style` (ranglar uchun); yozishda `bookSST: true` shart — aks holda matnlar `t="str"` (formula natijasi) bo'lib yoziladi va telefon/Telegram ko'ruvchilarida kataklar bo'sh ko'rinadi (2026-11-26 tuzatildi)

### 2026-11-15 — Guruhdagi talon so'roviga yangi tugmalar
- "Diagnostika qildingizmi?" xabarida: ✅ Tayyor, 📦 Topshirildi, 🚫 Mijoz tuzatmoqchi emas (+ avvalgilari)
- "Mijoz tuzatmoqchi emas": talon "Tayyor" (qaytarishga), mijozga "tayyor" xabari ketmaydi, so'rov to'xtaydi; dasturda Ustaxonada qizil belgi; olib ketganda "Topshirildi". Botdagi rahbar kartochkasida ham shu tugma. Ustun `repairs.refused_at` (0025)

### 2026-11-16 — Abed va davomat so'rovlari (Telegram guruh)
- 🍽 Har kuni 11:00 dan "Bugun abedga necha kishi?" — tugmalar 1…10 / "abed yo'q" yoki javob qilib son; javob bo'lmaguncha har 30 daqiqada qayta (16:00 gacha)
- 🕘 Davomat: 09:00 dan "Ishga nechida keldingiz?" — har xodimga "✅ … keldi" / "🏖 … yo'q" (14:00 gacha); 18:00 dan "Ishdan nechida ketyapsiz?" — "🚪 … ketdi" (23:30 gacha). Tugma bosilgan vaqt yoziladi yoki javob qilib "Aziz 09:10"; belgilamaganlar bo'lsa har 30 daqiqada qayta
- Ro'yxatda faol xodimlar (rahbardan tashqari); 21:00 hisobotida abed va davomat qatori; Hisobot → xodim kartochkasida 🕘 kelgan–ketgan vaqti, tepada 🍽 abed
- Sozlamalar → Avtomatik xabarlar: yoqish/o'chirish va soatlar. Jadvallar `daily_asks`, `attendance` (0026)

### 2026-11-17 — Davomat har bir xodimga alohida
- "BILOL kichkina" o'chirildi, uning 1 ta sotuvi va 1 ta ombor yozuvi Muhammadumarga o'tkazildi
- Xodimlarning Telegram ID'si (`profiles.tg_id`, 0027): Xusanboy 5878680106, Bilol xoji 7893908903, Zaylobiddin 6640042969, Muhammadumar 726304835 — Xodimlar → 🕘 Davomat jadvalida o'zgartiriladi
- Guruhda har kimga alohida xabar (ismi belgilanadi): 09:30 va 13:00 — "soat nechida keldingiz?" (✅ Hozir keldim / ⏰ Vaqtni yozaman / 🏖 ishda emasman), 19:00 — "nechida ketyapsiz?" (🚪 Hozir / ⏰ vaqt). Tugmani faqat o'sha xodim (yoki rahbar) bosadi
- Buyruqlar (guruhda yoki botda): /kelish, /ketish, /davomat
- Belgilangach xodimning shaxsiy Telegramiga: bugun keldi/ketdi, ishlagan vaqt, oy jami (botga /start bosgan bo'lishi kerak)
- Xodimlar → 🕘 Davomat: oy bo'yicha to'liq kunlar, ishlagan soat, o'rtacha kelish/ketish, yo'q kunlar

### 2026-11-21 — Talon takrorlanmaydi, internetsiz navbat
- Internet uzilib talon 3 marta yozilgan edi (1226–1228). Endi: har qabul formasi o'z kalitini (`repairs.client_key`) yuboradi — shu kalit bilan talon bor bo'lsa yangisi ochilmaydi; qo'shimcha: shu xodim 3 daqiqa ichida shu telefon + qurilma + model bilan yozgan bo'lsa ham yangisi ochilmaydi (0028, `intake_repair`)
- Tugma bosilgach "Yozilmoqda…" bo'lib qotadi, qayta bosib bo'lmaydi
- Internet yo'q yoki 20 soniyada javob kelmasa — talon qurilmada navbatga yoziladi, tepada "📴 Internet yo'q" yozuvi; internet kelganda o'zi yuboriladi va talon oynasi (chop etish) chiqadi

### 2026-12-23 — Ijara bo'limi
- Faqat rahbarga ko'rinadigan "Ijara" bo'limi: har ijaraning oylik summasi, oylar bo'yicha to'langan va qolgan summa, to'lovlar tarixi (`rents`, `rent_charges`, 0037)
- Yangi oy boshlanganda ijara o'zi hisoblanadi (cron `compmir-ijara`, 00:05 Toshkent). To'lov eng eski oydan boshlab yopiladi
- To'lov — oddiy "Ijara" rasxodi (`expenses.rent_id`), shuning uchun hisobotda ikki marta chiqmaydi. Xodim Rasxodlarda "Ijara" tanlasa, qaysi ijara ekanini ham tanlaydi
- `rent_charges.paid_before` — bo'lim ochilguncha to'langan summa (eski rasxodlar bog'lanmagan)

### 2026-12-12 — Oflayn rejim (internetsiz ishlash)
- Dastur fayllari qurilmada saqlanadi (`sw.js`): internet bo'lmasa ham sayt, Windows ilovasi, Android ilovasi va iPhone (bosh ekrandagi) ochiladi — oldin bir marta internet bilan ochilgan bo'lishi kerak
- Ma'lumotlar (ombor, narxlar, mijozlar, talonlar, sotuvlar) har yuklashdan keyin qurilmaga (IndexedDB) saqlanadi; internetsiz shu nusxa ko'rinadi
- Internetsiz ishlaydigan amallar: sotuv (nasiya ham), ombor kirimi (yangi tovar ham — uni darhol sotish mumkin), talon qabul, rasxod. Ular navbatga yoziladi va darhol ekranda ko'rinadi; tepada "📴 Oflayn — N ta amal kutmoqda". Internet kelganda o'zi yuboriladi
- Har amalning o'z kaliti bor (`offline_ops`, `offline_apply`, 0032): so'rov qayta ketsa ham bazaga bir marta yoziladi. Sotuv vaqti — internetsiz qilingan haqiqiy vaqt
- Talon raqamlari har xodim + qurilma uchun 3 tadan oldindan band qilinadi (`talon_reserve`, `reserve_talons`): internetsiz ham talonga haqiqiy raqam chiqadi, raqamlar to'qnashmaydi. Shuning uchun talon raqamlari qurilmalar orasida biroz aralash tartibda chiqishi mumkin
- Ombor qoldig'i server tomonda tekshiriladi: internetsiz sotilgan tovar omborda yetmasa, amal "yozilmadi" (qizil) bo'lib qoladi — tepadagi yozuvni bosib, kirim qilib "Qayta yuborish" yoki o'chirish mumkin
- Internetsiz ishlamaydiganlar: tahrirlash, bekor qilish, vazvrat, nasiya to'lovi, xodimlar, sozlamalar, Excel/hisobotlar (chiqsa "internet kerak" deydi)
- "Chiqish" bosilsa, internetsiz qayta kirib bo'lmaydi (kirish uchun internet kerak)

### 2026-12-10 — Oylik qoldig'i (oy bo'yicha)
- Xodimlar → 💰 Oylik hisobi va qoldig'i: oy tanlanadi (shu oy va oldingi 6 oy), har xodim: oklad, KPI, hisoblangan, berilgan, to'lov chizig'i (%), qoldiq; "Avvalgi oylardan" ustuni va tepada "Avvalgi oylardan qolgan" jami (oylar bo'yicha)
- O'tgan oy tanlansa "Oylik berish" o'sha oy uchun: summa — o'sha oy qoldig'i, sana — oyning oxirgi kuni
- Noyabr: Zaylobiddin to'liq berildi (1 443 652 qo'shildi), Xusanboy 2 000 000 berildi (1 500 000 qoldi), Bilol xoji 237 000 qoldi — 30.11 sanasi bilan yozildi

## Kelishuvlar
- Javoblar o'zbek tilida
- Foydani faqat rahbar ko'radi
- Parol, token, kalitlarni Claude o'zi kiritmaydi — rahbar o'zi kiritadi
- Bu dastur **faqat COMPMIR** uchun: boshqa loyihalar (avtomatlar va h.k.) qo'shilmaydi

## Keyingi g'oyalar (hali qilinmagan)
- Mijozga Telegram orqali chek / kafolat taloni yuborish
- Yetkazib beruvchilar bo'yicha buyurtma ro'yxati (kam qolganlardan avtomatik)

### 2026-12-23 — Telegram botda AI yordamchi (0036, Google Gemini bepul reja)
- Faqat rahbar (Telegram ID'si dasturdagi rahbar profiliga bog'langan) shaxsiy chatda oddiy gap bilan yozadi. Tovar nomi yoki raqam yozilsa avvalgi tezkor qidiruv ishlaydi, `/ai ...` har doim AI ga boradi
- Kod: `manba/supabase/functions/tg-bot/ai.ts`. Kalit: Supabase → Edge Functions → Secrets → `GEMINI_API_KEY` (bo'lmasa AI o'chiq, bot avvalgidek). Modellar: `GEMINI_MODEL` siri (asl holda `gemini-helium,gemini-3.5-flash-lite` — birinchisining chegarasi tugasa ikkinchisi)
- **Maxfiylik:** bepul rejada Google yuborilgan matndan foydalanadi. AI bazadan faqat `ai` sxemasini ko'radi: mijoz ismi, telefoni, nasiya, tovar qarzi, oylik, davomat unda yo'q. Rahbar yozgan gapdagi bazadagi mijoz ismi va telefon raqamlari MIJOZ1, TELEFON1 ga almashtirilib yuboriladi. Tovar, narx, kelish narxi, sotuv, foyda, rasxod izohi va xodim ismlari yuboriladi
- O'zgartirish: `ai_propose` bazada sinab ko'radi va ro'yxatni ko'rsatadi, rahbar "✅ Ha, bajar" bossagina `ai_confirm` bajaradi (hammasi yoki hech biri, taklif 1 soat amal qiladi)
- Amallar: tovar narxi / soni / qo'shish / o'chirish, kirim, foizga narx o'zgartirish, naqd/karta/o'tkazma sotuv, vazvrat, rasxod, talon holati va narxi, dollar kursi, bekor qilish. Nasiya va yangi talon — dasturda
- **Mijozga xabar** (`write_client`): "1250-talon egasiga yoz: ..." desangiz, AI matnni `{ism}` bilan yozadi, bot ism va telefonni o'zi qo'yib, `t.me/+998...?text=` tugmasini beradi. Rahbar o'z akkauntidan o'zi yuboradi; mijoz botga ulangan bo'lishi shart emas. Ism va telefon Google'ga ketmaydi
- **👥 Mijozlar bo'limi** (0038, `tg-bot/mijoz.ts`, faqat rahbar): mijozlarning Telegram profillari `tg_contacts` da. Qo'shish: "➕ Mijoz qo'shish" (Telegram ro'yxatidan 10 tagacha), mijoz xabarini uzatish, kontakt yoki @username. Kartada chatni ochish, telefon, izoh, talonlar. Raqamini botga ulagan mijoz o'zi tushadi. AI "... ga yoz" shu ro'yxatdan ham topadi, ismlar Google'ga ketmaydi
- `manba/deploy/*.ts` ni yig'ish: `node manba/deploy/build.mjs`
- 2026-12-29: berilgan oylik avval eng eski oyning qoldig'idan ("eski ostatka") ayiriladi, ortgani keyingi oylarga o'tadi (0039). Chekda va oylik jadvalida eski ostatka alohida ko'rinadi
