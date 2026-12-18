import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const s = JSON.parse(readFileSync('data-staging/scartati-tutti.json', 'utf8'));
let o = `# Casi scartati perché non verificabili\n\nElenco prodotto durante la raccolta del 2026-12-18 (${s.length} voci). Ogni voce è stata esclusa perché la fonte non è stata aperta e letta, non era raggiungibile o non sosteneva l'affermazione.\n`;
let a = '';
for (const x of s) { if (x.area !== a) { a = x.area; o += `\n## ${a}\n\n`; } o += `- **${x.caso || x.titolo || '?'}** — ${x.motivo || ''}\n`; }
mkdirSync('docs', { recursive: true });
writeFileSync('docs/casi-scartati.md', o);
console.log(s.length);
