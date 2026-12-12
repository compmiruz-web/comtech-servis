# COMPMIR ilovalari

Ikkala ilova ham https://compmiruz-web.github.io/comtech-servis/ saytini o'z oynasida ochadi.
Sayt yangilansa, ilovalar ham avtomatik yangilanadi — qayta o'rnatish shart emas.
Internetsiz ham ochiladi (sayt fayllari va ma'lumotlar qurilmada saqlanadi) — buning uchun ilova kamida bir marta internet bilan ochilgan bo'lishi kerak.

- `windows/` — Electron: `COMPMIR-Setup.exe` (o'rnatiladi) va `COMPMIR-Portable.exe` (o'rnatmasdan ishlaydi)
- `android/` — oddiy WebView ilova: `COMPMIR.apk` (kamera/shtrix-kod, rasm yuklash, fayl saqlash, chop etish)

Yig'ish: GitHub Actions (`.github/workflows/ilovalar.yml`). `main`ga `ilovalar/` o'zgarishi tushganda
yoki Actions → "Ilovalar" → Run workflow bosilganda fayllar GitHub Releases'ga joylanadi:

- https://github.com/compmiruz-web/comtech-servis/releases/latest/download/COMPMIR-Setup.exe
- https://github.com/compmiruz-web/comtech-servis/releases/latest/download/COMPMIR-Portable.exe
- https://github.com/compmiruz-web/comtech-servis/releases/latest/download/COMPMIR.apk

Android imzo kaliti (ixtiyoriy): Secrets'da `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` bo'lsa shu kalit bilan imzolanadi, aks holda debug kalit bilan.
Doimiy kalit bo'lmasa, yangi APK'ni o'rnatishdan oldin eskisini o'chirish kerak bo'lishi mumkin.

iPhone: App Store'siz o'rnatiladigan ilova uchun Apple Developer hisobi kerak. Hozircha Safari'da saytni
ochib, "Ulashish" → "Bosh ekranga qo'shish" (Add to Home Screen) qilinadi — ilova kabi ishlaydi.
