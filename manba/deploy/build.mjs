// Server funksiyalarining bitta faylli nusxalarini yig'adi: node manba/deploy/build.mjs
// anthropic-sdk.js — @anthropic-ai/sdk 1.22.0 ning bitta faylga yig'ilgan nusxasi (npm paketi Supabase'ning 5 MB chegarasidan katta).
//   Yangilash: echo "export { default } from 'npm:@anthropic-ai/sdk@<versiya>'" > sdk.ts && deno bundle --platform deno --minify sdk.ts -o manba/deploy/anthropic-sdk.js
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url), F = new URL('../supabase/functions/', here);
const rd = (p) => readFileSync(new URL(p, F), 'utf8');
const strip = (s) => s.replace(/^import .* from '(\.\.\/_shared\/common|\.\/ai)\.ts';\n/gm, '').replace(/'npm:@anthropic-ai\/sdk@[\d.]+'/, "'./anthropic-sdk.js'");
const common = rd('_shared/common.ts');
for (const [fn, files] of [['tg-bot', ['tg-bot/ai.ts', 'tg-bot/index.ts']], ['tick', ['tick/index.ts']]])
  writeFileSync(new URL(`${fn}.ts`, here), `// ${fn}\n\n${common}\n${files.map((f) => strip(rd(f))).join('\n')}`);
