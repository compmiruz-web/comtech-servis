// Server funksiyalarining bitta faylli nusxalarini yig'adi: node manba/deploy/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url), F = new URL('../supabase/functions/', here);
const rd = (p) => readFileSync(new URL(p, F), 'utf8');
const strip = (s) => s.replace(/^import .* from '(\.\.\/_shared\/common|\.\/ai|\.\/mijoz)\.ts';\n/gm, '');
const common = rd('_shared/common.ts');
for (const [fn, files] of [['tg-bot', ['tg-bot/mijoz.ts', 'tg-bot/ai.ts', 'tg-bot/index.ts']], ['tick', ['tick/index.ts']]])
  writeFileSync(new URL(`${fn}.ts`, here), `// ${fn}\n\n${common}\n${files.map((f) => strip(rd(f))).join('\n')}`);
