// Controlla feed RSS delle fonti principali e apre una Issue con le novità da rivedere.
// Se ANTHROPIC_API_KEY è presente, propone una bozza di scheda in una Pull Request (mai pubblicata senza merge umano).
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const FEEDS = [
  ['Eurostat – novità', 'https://ec.europa.eu/eurostat/api/dissemination/catalogue/rss/en/statistics-update.rss'],
  ['Youth Wiki – novità', 'https://youth-wiki.ec.europa.eu/rss.xml'],
  ['Eurofound', 'https://www.eurofound.europa.eu/en/rss.xml'],
  ['OCSE – gioventù', 'https://www.oecd.org/en/topics/youth.rss'],
];
const KEY = /(youth|young|giovan|generation|NEET|demograph|fertility|depopulat|intergenerational)/i;
const sinceMs = Date.now() - 8 * 864e5;
const found = [];
for (const [nome, url] of FEEDS) {
  try {
    const xml = await (await fetch(url, { headers: { 'User-Agent': 'osservatorio-generazioni-scan' } })).text();
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const t = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(m[1])?.[1]?.trim();
      const l = /<link>([\s\S]*?)<\/link>/.exec(m[1])?.[1]?.trim();
      const d = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(m[1])?.[1];
      if (t && l && KEY.test(t) && (!d || Date.parse(d) >= sinceMs)) found.push({ nome, t, l });
    }
  } catch (e) { console.warn('feed non raggiungibile', nome, e.message); }
}
console.log(found.length, 'novità rilevate');
if (!found.length) process.exit(0);
const body = `Novità rilevate questa settimana. Revisiona e, se pertinenti, crea la scheda seguendo CONTRIBUTING.md.\n\n` + found.map((f) => `- [ ] [${f.t}](${f.l}) — ${f.nome}`).join('\n');
execFileSync('gh', ['issue', 'create', '--title', `Nuovi casi da valutare (${new Date().toISOString().slice(0, 10)})`, '--body', body, '--label', 'nuovi-casi'], { stdio: 'inherit' });

if (process.env.ANTHROPIC_API_KEY) {
  // Bozza in PR: una scheda per ogni novità (max 3), in 'bozze/' fuori da src/data, così non viene pubblicata prima della revisione.
  mkdirSync('bozze', { recursive: true });
  const schema = readFileSync('CONTRIBUTING.md', 'utf8');
  for (const f of found.slice(0, 3)) {
    const page = (await (await fetch(f.l)).text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 12000);
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 2000, messages: [{ role: 'user', content: `Dal testo seguente scrivi SOLO un JSON di bozza di caso studio (italiano, parole tue, nessun dato non presente nel testo; esito "non_ancora_valutato" se il testo non contiene una valutazione) secondo lo schema descritto qui:\n${schema.slice(0, 3000)}\n\nURL fonte: ${f.l}\nTESTO:\n${page}` }] }) });
    const j = await r.json(); const txt = j.content?.[0]?.text;
    if (txt) writeFileSync(`bozze/${f.l.replace(/\W+/g, '-').slice(-60)}.json`, txt);
  }
  execFileSync('git', ['config', 'user.name', 'github-actions[bot]']); execFileSync('git', ['config', 'user.email', 'github-actions[bot]@users.noreply.github.com']);
  const br = `bozze-${new Date().toISOString().slice(0, 10)}`;
  execFileSync('git', ['checkout', '-b', br]); execFileSync('git', ['add', 'bozze']);
  execFileSync('git', ['commit', '-m', 'bozze: schede proposte automaticamente (da revisionare)']); execFileSync('git', ['push', 'origin', br]);
  execFileSync('gh', ['pr', 'create', '--title', 'Bozze di nuovi casi (da verificare)', '--body', 'Bozze generate automaticamente. Verifica ogni dato sulla fonte prima del merge: spostale in src/data/casi/ solo dopo la verifica.', '--head', br], { stdio: 'inherit' });
}
