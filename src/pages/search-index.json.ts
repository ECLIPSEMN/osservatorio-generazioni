import { getCasi, getGlossario, TEMI, PAESI, url, nomePaese } from '../lib/data';
export async function GET() {
  const casi = await getCasi();
  const gl = await getGlossario();
  const paesiConCasi = [...new Set(casi.map((c) => c.paese))];
  const out = [
    ...casi.map((c) => ({ k: 'Caso', t: c.titolo, u: url(`casi/${c.id}/`), x: [...c.parole_chiave, c.problema, c.politica].join(' '), p: c.paese, s: `${nomePaese(c.paese)}${c.regione ? ' · ' + c.regione : ''}` })),
    ...paesiConCasi.map((p) => ({ k: 'Paese', t: PAESI[p].nome, u: url(`paesi/${p}/`), x: '', p, s: `${casi.filter((c) => c.paese === p).length} casi` })),
    ...TEMI.map((t) => ({ k: 'Tema', t: t.nome, u: url(`temi/${t.id}/`), x: t.descrizione, p: '', s: '' })),
    ...gl.map((g) => ({ k: 'Termine', t: g.termine, u: url(`glossario/#${g.id}`), x: [...g.alias, g.definizione_breve].join(' '), p: '', s: 'Glossario' })),
  ];
  return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
}
