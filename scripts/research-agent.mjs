// Agente di ricerca continuo: ogni esecuzione sceglie un "fuoco" (tema x area), cerca sul web con Claude,
// scarica davvero le pagine citate, fa verificare ogni affermazione sul testo scaricato e propone i casi
// in una Pull Request. Nessun caso va online senza merge umano.
// Richiede ANTHROPIC_API_KEY. Opzionali: RESEARCH_MODEL (default claude-sonnet-5-5), FOCUS="tema|area", MAX_CASES (default 3).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const KEY = process.env.ANTHROPIC_API_KEY;
if (!KEY) { console.log('ANTHROPIC_API_KEY assente: agente non eseguito.'); process.exit(0); }
const MODEL = process.env.RESEARCH_MODEL || 'claude-sonnet-5-5';
const MAX = +(process.env.MAX_CASES || 3);
const today = new Date().toISOString().slice(0, 10);
const temi = JSON.parse(readFileSync('src/data/temi.json', 'utf8'));
const brief = readFileSync('docs/BRIEF-RICERCA.md', 'utf8');
const AREE = ['Italia (regioni e comuni)', 'Europa occidentale e nordica', 'Europa meridionale e orientale', 'Asia', 'Oceania', 'America del Nord', 'America latina e Caraibi', 'Africa subsahariana', 'Nord Africa e Medio Oriente', 'Unione Europea e organismi internazionali'];

const esistenti = readdirSync('src/data/casi').map((f) => JSON.parse(readFileSync('src/data/casi/' + f, 'utf8')).titolo);
const ids = new Set(readdirSync('src/data/casi').map((f) => f.replace('.json', '')));
const urlsNoti = new Set(readdirSync('src/data/casi').flatMap((f) => JSON.parse(readFileSync('src/data/casi/' + f, 'utf8')).fonti.map((x) => x.url)));

// fuoco: ruota ogni giorno; i temi con meno casi hanno la precedenza
const conteggi = Object.fromEntries(temi.map((t) => [t.id, 0]));
readdirSync('src/data/casi').forEach((f) => JSON.parse(readFileSync('src/data/casi/' + f, 'utf8')).temi.forEach((t) => (conteggi[t] = (conteggi[t] ?? 0) + 1)));
const giorno = Math.floor(Date.now() / 864e5);
const poveri = temi.map((t) => t.id).sort((a, b) => conteggi[a] - conteggi[b]).slice(0, 6);
let [tema, area] = (process.env.FOCUS || '').split('|');
tema ||= poveri[giorno % poveri.length]; area ||= AREE[(giorno * 3) % AREE.length];
console.log('Fuoco:', tema, '|', area);

async function claude(body) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, ...body }) });
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) { await new Promise((x) => setTimeout(x, 15000 * (i + 1))); continue; }
    throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }
  throw new Error('API non disponibile');
}
const text = (res) => res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
const jsonOf = (t) => { const m = /```json\s*([\s\S]*?)```/.exec(t) || /(\[[\s\S]*\]|\{[\s\S]*\})/.exec(t); return m ? JSON.parse(m[1]) : null; };
async function page(url) {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000), headers: { 'User-Agent': 'Mozilla/5.0 (osservatorio-generazioni research agent)' } });
    if (r.status >= 400) return null;
    if (/pdf/i.test(r.headers.get('content-type') || '')) return null; // i PDF vanno letti a mano
    return (await r.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ').slice(0, 30000);
  } catch { return null; }
}

// 1) ricerca
const nomeTema = temi.find((t) => t.id === tema)?.nome ?? tema;
const r1 = await claude({
  max_tokens: 8000,
  tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 12 }],
  messages: [{ role: 'user', content: `${brief}\n\n---\nINCARICO: trova fino a ${MAX} NUOVI casi studio sul tema "${nomeTema}" (id: ${tema}) per l'area "${area}". Preferisci fonti ufficiali e valutazioni indipendenti, anche di politiche che non funzionano. NON riproporre questi casi già presenti:\n${esistenti.join('; ')}\n\nRispondi SOLO con un blocco \`\`\`json contenente un array di oggetti caso (schema del brief, con anche il campo "id" in formato iso2-nome-breve in minuscolo). Se non trovi nulla di verificabile rispondi [].` }],
});
const bozze = (jsonOf(text(r1)) || []).slice(0, MAX);
console.log(bozze.length, 'bozze proposte');

// 2) verifica sul testo realmente scaricato
const ok = [];
for (const b of bozze) {
  try {
    if (!b.id || ids.has(b.id)) continue;
    const letti = [];
    for (const f of b.fonti ?? []) { const t = await page(f.url); if (t) letti.push({ ...f, testo: t }); }
    if (!letti.length) { console.log('scartato (nessuna fonte aperta):', b.id); continue; }
    const r2 = await claude({
      max_tokens: 6000,
      messages: [{ role: 'user', content: `Sei un revisore severo. Ecco la bozza di un caso studio e il testo delle pagine citate, scaricate adesso.\n\nBOZZA:\n${JSON.stringify(b)}\n\nPAGINE:\n${letti.map((l) => `### ${l.url}\n${l.testo}`).join('\n\n')}\n\nRiscrivi il caso mantenendo SOLO ciò che è sostenuto dal testo delle pagine: togli o correggi numeri, anni, budget e valutazioni non presenti; se manca una valutazione, esito = "non_ancora_valutato"; tieni solo le fonti effettivamente lette (url identici); accenti italiani corretti; data_verifica e aggiunto_il = ${today}. Se i fatti essenziali non sono sostenuti, rispondi {"scarta":true,"motivo":"..."}. Rispondi SOLO con un blocco \`\`\`json.` }],
    });
    const v = jsonOf(text(r2));
    if (!v || v.scarta) { console.log('scartato:', b.id, v?.motivo); continue; }
    v.id = b.id;
    if (!v.fonti?.length || v.fonti.some((f) => !letti.find((l) => l.url === f.url))) { console.log('scartato (fonti non lette):', b.id); continue; }
    if (v.fonti.every((f) => urlsNoti.has(f.url))) { console.log('scartato (già coperto):', b.id); continue; }
    ok.push(v);
  } catch (e) { console.warn('errore su', b.id, e.message); }
}
if (!ok.length) { console.log('Nessun caso verificato oggi.'); process.exit(0); }

// 3) scrive i file, controlla lo schema con la build e apre la PR
const sh = (c, a) => execFileSync(c, a, { stdio: 'inherit' });
const br = `ricerca/${today}-${tema}`;
sh('git', ['config', 'user.name', 'osservatorio-research-agent']); sh('git', ['config', 'user.email', 'research-agent@users.noreply.github.com']);
sh('git', ['checkout', '-b', br]);
for (const c of ok) { const { id, ...rest } = c; writeFileSync(`src/data/casi/${id}.json`, JSON.stringify(rest, null, 1)); }
try { sh('npm', ['run', 'build']); } catch { console.error('La build fallisce: PR non aperta.'); process.exit(1); }
sh('git', ['add', 'src/data/casi']); sh('git', ['commit', '-m', `ricerca: ${ok.length} nuovi casi proposti (${tema} · ${area})`]); sh('git', ['push', 'origin', br]);
const body = `Proposte automatiche dall'agente di ricerca (fuoco: **${nomeTema}** · ${area}).\n\nOgni pagina citata è stata scaricata e verificata dal revisore automatico, ma **serve la revisione umana prima del merge**: apri le fonti, controlla numeri ed esito.\n\n` + ok.map((c) => `- [ ] \`${c.id}\` — ${c.titolo} (${c.esito})\n${c.fonti.map((f) => `  - ${f.url}`).join('\n')}`).join('\n');
sh('gh', ['pr', 'create', '--title', `Nuovi casi: ${nomeTema} · ${area}`, '--body', body, '--head', br, '--label', 'nuovi-casi']);
