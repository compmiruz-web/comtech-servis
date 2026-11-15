-- 2026-11-15: "Mijoz tuzatmoqchi emas" belgisi (guruhdagi so'rov va botdagi tugma)
-- Qurilma ta'mirlanmaydi: holati "tayyor" (olib ketishni kutadi), refused_at belgilanadi; olib ketganda "berildi".
alter table repairs add column if not exists refused_at timestamptz;
