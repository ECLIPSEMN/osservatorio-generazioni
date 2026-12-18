import { getCasi, getIndicatori, PAESI, ESITO_LABEL, ESITO_COLOR, url, norm } from './data';

export async function globePayload() {
  const casi = await getCasi();
  const ind = await getIndicatori();
  const names = Object.fromEntries(Object.entries(PAESI).map(([k, v]) => [k, v.nome]));
  const num2iso = Object.fromEntries(Object.entries(PAESI).filter(([, v]) => v.num).map(([k, v]) => [v.num, k]));
  const indicators = ind
    .filter((i) => i.serie && Object.keys(i.serie).length > 0)
    .map((i) => {
      const valori: Record<string, number> = {};
      let anno = '';
      for (const [iso, s] of Object.entries(i.serie)) {
        const ys = Object.keys(s).sort();
        const y = ys[ys.length - 1];
        if (y) { valori[iso] = s[y]; if (y > anno) anno = y; }
      }
      return { id: i.id, nome: i.nome, unita: i.unita, anno, valori };
    })
    .filter((i) => ['neet-15-29', 'disoccupazione-giovanile', 'fecondita', 'popolazione-over65'].includes(i.id));
  const slim = casi.map((c) => ({
    id: c.id, t: c.titolo, p: c.paese, e: c.esito, l: c.livello, tm: c.temi, a: c.anno_avvio ?? 0,
    k: norm([c.titolo, c.parole_chiave.join(' '), c.problema, c.politica].join(' ')),
  }));
  return { casi: slim, names, num2iso, indicators, base: url('').replace(/\/$/, ''), esitoLabel: ESITO_LABEL, esitoColor: ESITO_COLOR };
}
