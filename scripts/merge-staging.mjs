import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const unverifiedYear = new Set(['in-startup-india','ph-spes-lavoro-studenti','nz-youth-guarantee','hu-politiche-natalita','sg-sostegno-natalita-casa']);
mkdirSync('src/data/casi', { recursive: true });
let n = 0; const scart = [];
for (const d of readdirSync('data-staging', { withFileTypes: true }).filter((x) => x.isDirectory())) {
  for (const f of readdirSync(`data-staging/${d.name}`)) {
    const p = `data-staging/${d.name}/${f}`;
    if (f === '_scartati.json') { for (const s of JSON.parse(readFileSync(p, 'utf8'))) scart.push({ area: d.name, ...s }); continue; }
    if (!f.endsWith('.json')) continue;
    const c = JSON.parse(readFileSync(p, 'utf8'));
    const id = f.replace('.json', ''); delete c.id;
    if (unverifiedYear.has(id)) delete c.anno_avvio;
    writeFileSync(`src/data/casi/${id}.json`, JSON.stringify(c, null, 1)); n++;
  }
}
writeFileSync('data-staging/scartati-tutti.json', JSON.stringify(scart, null, 1));
console.log('casi copiati', n, 'scartati', scart.length);
