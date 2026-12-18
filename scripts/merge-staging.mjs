// Uso: node scripts/merge-staging.mjs <cartella-staging> [...]  — copia i casi in src/data/casi (senza sovrascrivere quelli esistenti)
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
mkdirSync('src/data/casi', { recursive: true });
let n = 0, skip = 0; const scart = [];
for (const root of process.argv.slice(2)) {
  for (const d of readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
    for (const f of readdirSync(`${root}/${d.name}`)) {
      const p = `${root}/${d.name}/${f}`;
      if (f === '_scartati.json') { for (const s of JSON.parse(readFileSync(p, 'utf8'))) scart.push({ area: `${root}/${d.name}`, ...s }); continue; }
      if (!f.endsWith('.json')) continue;
      const dest = `src/data/casi/${f}`;
      if (existsSync(dest)) { skip++; continue; }
      const c = JSON.parse(readFileSync(p, 'utf8')); delete c.id;
      writeFileSync(dest, JSON.stringify(c, null, 1)); n++;
    }
  }
}
console.log('nuovi casi', n, 'già presenti (saltati)', skip, 'scartati', scart.length);
writeFileSync(`${process.argv[2]}/scartati-tutti.json`, JSON.stringify(scart, null, 1));
