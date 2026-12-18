// Scarica gli indicatori da Eurostat (JSON-stat) e Banca Mondiale e riscrive src/data/indicatori/*.json.
// Uso: node scripts/update-indicators.mjs   (nessuna dipendenza esterna)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const paesi = JSON.parse(readFileSync(new URL('../src/data/paesi.json', import.meta.url)));
const a2to3 = Object.fromEntries(Object.entries(paesi).map(([k, v]) => [v.a2, k]));
a2to3.EL = 'GRC'; a2to3.UK = 'GBR'; a2to3.EU27_2020 = 'EUU'; a2to3.EA20 = 'EA20';
const out = new URL('../src/data/indicatori/', import.meta.url);
mkdirSync(out, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const ES = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data';

async function jget(u) {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers: { 'User-Agent': 'osservatorio-generazioni-updater' }, signal: AbortSignal.timeout(60000) }); if (r.ok) return await r.json(); } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('fetch fallito: ' + u);
}
// Parser JSON-stat 2.0: restituisce { geo: { anno: valore } }
function parseJsonStat(js) {
  const ids = js.id, size = js.size;
  const gi = ids.indexOf('geo'), ti = ids.indexOf('time');
  const geos = Object.keys(js.dimension.geo.category.index);
  const times = Object.keys(js.dimension.time.category.index);
  const strides = []; let s = 1;
  for (let i = ids.length - 1; i >= 0; i--) { strides[i] = s; s *= size[i]; }
  const res = {};
  for (const [pos, v] of Object.entries(js.value)) {
    let p = +pos; const idx = [];
    for (let i = 0; i < ids.length; i++) { idx[i] = Math.floor(p / strides[i]); p %= strides[i]; }
    const g = geos[idx[gi]], t = times[idx[ti]];
    (res[g] ??= {})[t] = v;
  }
  return { data: res, updated: js.updated?.slice(0, 10) };
}
async function eurostat(code, filters) {
  const q = new URLSearchParams({ ...filters, format: 'JSON', lang: 'EN' });
  return parseJsonStat(await jget(`${ES}/${code}?${q}`));
}
async function worldbank(code) {
  const res = {}; let page = 1, pages = 1;
  do {
    const j = await jget(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=3000&date=2000:2025&page=${page}`);
    pages = j[0].pages;
    for (const r of j[1] ?? []) if (r.value != null && /^[A-Z]{3}$/.test(r.countryiso3code) && paesi[r.countryiso3code]) (res[r.countryiso3code] ??= {})[r.date] = Math.round(r.value * 100) / 100;
    page++;
  } while (page <= pages);
  return res;
}
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
function toIso(data) {
  const serie = {}, regioni = {};
  for (const [g, s] of Object.entries(data)) {
    if (/^[A-Z]{2}$/.test(g) || g === 'EU27_2020' || g === 'EA20') { const i = a2to3[g]; if (i) serie[i] = round(s); }
    else if (/^[A-Z]{2}[A-Z0-9]{2}$/.test(g) && g.startsWith('IT')) regioni[g] = round(s);
  }
  return { serie, regioni };
}

// ---- ISTAT (SDMX REST, formato CSV). I codici regionali ISTAT usano la vecchia NUTS 2: li riportiamo a NUTS 2021 (come Eurostat).
const IST = 'https://esploradati.istat.it/SDMXWS/rest/data';
const ISTAT_NUTS = { ITD1: 'ITH1', ITD2: 'ITH2', ITD3: 'ITH3', ITD4: 'ITH4', ITD5: 'ITH5', ITE1: 'ITI1', ITE2: 'ITI2', ITE3: 'ITI3', ITE4: 'ITI4' };
const REGIONI = /^IT(C[1-4]|D[1-5]|E[1-4]|F[1-6]|G[12])$/;
// ISTAT limita le richieste (circa 5 al minuto, poi blocca l'IP per un po'): una sola richiesta per dataset, con pausa e cache.
const istatCache = new Map(); let lastIstat = 0;
async function istatCsv(url) {
  if (istatCache.has(url)) return istatCache.get(url);
  for (let i = 0; i < 4; i++) {
    const wait = Math.max(0, lastIstat + 15000 - Date.now()); if (wait) await new Promise((r) => setTimeout(r, wait));
    lastIstat = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000), headers: { Accept: 'text/csv' } });
      if (r.ok) { const t = (await r.text()).trim().split('\n'); const h = t[0].split(','); const rows = t.slice(1).map((l) => Object.fromEntries(l.split(',').map((v, k) => [h[k], v]))); istatCache.set(url, rows); return rows; }
    } catch {}
    await new Promise((r) => setTimeout(r, 65000));
  }
  throw new Error('ISTAT non raggiungibile: ' + url);
}
const maxYear = new Date().getFullYear() - 1;
function istatToDoc(rows, valueFilter = () => true) {
  const serie = {}, regioni = {}; let anni = [];
  for (const r of rows) {
    if (!valueFilter(r) || r.OBS_VALUE === '' || +r.TIME_PERIOD > maxYear) continue;
    const v = Math.round(+r.OBS_VALUE * 100) / 100; const a = r.REF_AREA;
    if (a === 'IT') (serie.ITA ??= {})[r.TIME_PERIOD] = v;
    else if (REGIONI.test(a)) (regioni[ISTAT_NUTS[a] ?? a] ??= {})[r.TIME_PERIOD] = v;
  }
  return { serie, regioni };
}
const istatJobs = [
  { id: 'istat-neet-regionale', nome: 'Giovani NEET 15-29 anni per regione (ISTAT)', definizione: 'Giovani di 15-29 anni non occupati e non inseriti in un percorso di istruzione o formazione, in percentuale della popolazione della stessa età (rilevazione sulle forze di lavoro ISTAT).', unita: '%', codice_dataset: '172_931_DF_DCCV_NEET1_11', url_fonte: 'https://esploradati.istat.it/databrowser/#/it/dw/categories/IT1,Z0810LAB,1.0/LAB_OFFER/DCCV_NEET1/IT1,172_931_DF_DCCV_NEET1_11,1.0', q: '172_931_DF_DCCV_NEET1_11/all?startPeriod=2018&format=csv', f: (r) => r.AGE === 'Y15-29' && r.SEX === '9' && r.DATA_TYPE === 'NEET_I' && r.EURO_LABOUR_STATUS === 'TOT' && r.EDU_LEV_HIGHEST === '99' && r.CITIZENSHIP === 'TOTAL' && r.ROLE_IN_HOUSEHOLD === 'TOT' },
  ...[['istat-fecondita-regionale', 'Tasso di fecondità totale per regione (ISTAT)', 'Numero medio di figli per donna, indicatori demografici ISTAT.', 'figli per donna', 'TFR'], ['istat-indice-vecchiaia', 'Indice di vecchiaia per regione (ISTAT)', 'Rapporto percentuale tra la popolazione di 65 anni e oltre e quella di 0-14 anni.', '%', 'AGEINDEX'], ['istat-dipendenza-anziani', 'Indice di dipendenza degli anziani per regione (ISTAT)', 'Rapporto percentuale tra la popolazione di 65 anni e oltre e quella in età 15-64 anni.', '%', 'OLDAGEDEPR'], ['istat-popolazione-over65', 'Popolazione di 65 anni e oltre per regione (ISTAT)', 'Quota percentuale di residenti con 65 anni e più sulla popolazione totale.', '% della popolazione', 'POP65OVER'], ['istat-eta-media', 'Età media della popolazione per regione (ISTAT)', 'Età media dei residenti al 1° gennaio.', 'anni', 'MEANAGEP'], ['istat-saldo-migratorio-interno', 'Saldo migratorio interno per regione (ISTAT)', 'Tasso migratorio interno (per 1.000 residenti): iscritti meno cancellati per trasferimenti da altri comuni italiani.', 'per 1.000 residenti', 'NMIGRATEIN']].map(([id, nome, definizione, unita, code]) => ({ id, nome, definizione, unita, codice_dataset: '22_293_DF_DCIS_INDDEMOG1_1', url_fonte: 'https://esploradati.istat.it/databrowser/#/it/dw/categories/IT1,POP,1.0/POP_POPULATION/DCIS_INDDEMOG1', q: '22_293_DF_DCIS_INDDEMOG1_1/A..?startPeriod=2012&format=csv', f: (r) => r.DATA_TYPE === code })),
];

const jobs = [
  { id: 'neet-15-29', nome: 'Giovani NEET (15-29 anni)', definizione: 'Quota dei giovani di 15-29 anni che non lavorano e non seguono studi o formazione, sul totale della popolazione della stessa età.', unita: '%', fonte: 'Eurostat', url_fonte: 'https://ec.europa.eu/eurostat/databrowser/view/edat_lfse_20/default/table', codice_dataset: 'edat_lfse_20', eu: ['edat_lfse_20', { age: 'Y15-29', sex: 'T', wstatus: 'NEMP', training: 'NO_FE_NO_NFE', unit: 'PC', sinceTimePeriod: '2005' }], reg: ['edat_lfse_22', { age: 'Y15-29', sex: 'T', unit: 'PC', sinceTimePeriod: '2005' }], regNote: 'Regioni NUTS 2 (Eurostat edat_lfse_22)' },
  { id: 'disoccupazione-giovanile', nome: 'Disoccupazione giovanile (15-24 anni)', definizione: 'Disoccupati di 15-24 anni in percentuale della forza lavoro della stessa età.', unita: '%', fonte: 'Eurostat', url_fonte: 'https://ec.europa.eu/eurostat/databrowser/view/une_rt_a/default/table', codice_dataset: 'une_rt_a', eu: ['une_rt_a', { age: 'Y15-24', sex: 'T', unit: 'PC_ACT', sinceTimePeriod: '2005' }] },
  { id: 'abbandono-scolastico', nome: 'Abbandono scolastico precoce (18-24 anni)', definizione: 'Quota di 18-24enni con al massimo la licenza media che non seguono più studi o formazione.', unita: '%', fonte: 'Eurostat', url_fonte: 'https://ec.europa.eu/eurostat/databrowser/view/edat_lfse_14/default/table', codice_dataset: 'edat_lfse_14', eu: ['edat_lfse_14', { sex: 'T', wstatus: 'POP', sinceTimePeriod: '2005' }] },
  { id: 'eta-uscita-famiglia', nome: 'Età media di uscita dalla famiglia d’origine', definizione: 'Età stimata alla quale il 50% della popolazione non vive più con i genitori.', unita: 'anni', fonte: 'Eurostat', url_fonte: 'https://ec.europa.eu/eurostat/databrowser/view/yth_demo_030/default/table', codice_dataset: 'yth_demo_030', eu: ['yth_demo_030', { sex: 'T', sinceTimePeriod: '2005' }] },
  { id: 'fecondita', nome: 'Tasso di fecondità totale', definizione: 'Numero medio di figli per donna nell’arco della vita fertile, ai tassi osservati in un anno.', unita: 'figli per donna', fonte: 'Eurostat + Banca Mondiale (Paesi extra-UE)', url_fonte: 'https://ec.europa.eu/eurostat/databrowser/view/demo_find/default/table', codice_dataset: 'demo_find; SP.DYN.TFRT.IN', eu: ['demo_find', { indic_de: 'TOTFERRT', sinceTimePeriod: '2005' }], wb: 'SP.DYN.TFRT.IN' },
  { id: 'disoccupazione-giovanile-wb', nome: 'Disoccupazione giovanile 15-24 (Banca Mondiale, stima ILO)', definizione: 'Quota della forza lavoro di 15-24 anni senza lavoro ma disponibile e in cerca (stima modellata ILO).', unita: '%', fonte: 'Banca Mondiale', url_fonte: 'https://data.worldbank.org/indicator/SL.UEM.1524.ZS', codice_dataset: 'SL.UEM.1524.ZS', wb: 'SL.UEM.1524.ZS' },
  { id: 'popolazione-over65', nome: 'Popolazione di 65 anni e oltre', definizione: 'Persone di 65 anni e oltre in percentuale della popolazione totale.', unita: '% della popolazione', fonte: 'Banca Mondiale', url_fonte: 'https://data.worldbank.org/indicator/SP.POP.65UP.TO.ZS', codice_dataset: 'SP.POP.65UP.TO.ZS', wb: 'SP.POP.65UP.TO.ZS' },
];

async function writeDoc(id, doc) {
  const f = new URL(`${id}.json`, out);
  let old; try { old = JSON.parse(readFileSync(f, 'utf8')); } catch {}
  const strip = (d) => JSON.stringify({ ...d, ultimo_aggiornamento: '' });
  if (!old || strip(old) !== strip(doc)) { writeFileSync(f, JSON.stringify(doc)); console.log('aggiornato', id); } else console.log('invariato', id);
}
for (const j of istatJobs) {
  try {
    const { serie, regioni } = istatToDoc(await istatCsv(`${IST}/${j.q}`), j.f);
    if (!Object.keys(regioni).length) throw new Error('nessun dato regionale');
    await writeDoc(j.id, { nome: j.nome, definizione: j.definizione, unita: j.unita, fonte: 'ISTAT', url_fonte: j.url_fonte, codice_dataset: j.codice_dataset, ultimo_aggiornamento: today, serie, serie_regioni: regioni, note: 'Codici regionali NUTS 2 (2021). Fonte: ISTAT, licenza CC BY 4.0.' });
  } catch (e) { console.error('ERRORE', j.id, e.message); }
}
for (const j of jobs) {
  try {
    let serie = {}, regioni, updated = today;
    if (j.eu) { const r = await eurostat(...j.eu); const t = toIso(r.data); serie = t.serie; if (r.updated) updated = r.updated; }
    if (j.reg) { const r = await eurostat(...j.reg); const t = toIso(r.data); regioni = t.regioni; }
    if (j.wb) { const w = await worldbank(j.wb); for (const [iso, s] of Object.entries(w)) if (!serie[iso]) serie[iso] = s; }
    if (!Object.keys(serie).length) throw new Error('serie vuota');
    const doc = { nome: j.nome, definizione: j.definizione, unita: j.unita, fonte: j.fonte, url_fonte: j.url_fonte, codice_dataset: j.codice_dataset, ultimo_aggiornamento: updated, serie, ...(regioni && Object.keys(regioni).length ? { serie_regioni: regioni } : {}), ...(j.regNote ? { note: j.regNote } : {}) };
    // commit solo se cambia: confronta ignorando la data
    const f = new URL(`${j.id}.json`, out);
    let old; try { old = JSON.parse(readFileSync(f, 'utf8')); } catch {}
    const strip = (d) => JSON.stringify({ ...d, ultimo_aggiornamento: '' });
    if (!old || strip(old) !== strip(doc)) { writeFileSync(f, JSON.stringify(doc)); console.log('aggiornato', j.id, Object.keys(serie).length, 'paesi'); }
    else console.log('invariato', j.id);
  } catch (e) { console.error('ERRORE', j.id, e.message); process.exitCode = process.exitCode || 0; }
}
