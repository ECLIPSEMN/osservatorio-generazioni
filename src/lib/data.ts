import { getCollection } from 'astro:content';
import temi from '../data/temi.json';
import paesi from '../data/paesi.json';

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (p = '') => `${BASE}/${p.replace(/^\//, '')}`;

export const ESITO_LABEL: Record<string, string> = {
  risultati_positivi: 'Risultati positivi',
  in_corso: 'In corso',
  risultati_misti: 'Risultati misti',
  in_difficolta: 'In difficoltà',
  non_ancora_valutato: 'Non ancora valutato',
};
export const ESITO_COLOR: Record<string, string> = {
  risultati_positivi: '#2E7D5B',
  in_corso: '#C98A1B',
  risultati_misti: '#B8741A',
  in_difficolta: '#D4644F',
  non_ancora_valutato: '#7A8794',
};
export const LIVELLO_LABEL: Record<string, string> = {
  mondo: 'Mondo',
  ue: 'Unione Europea',
  nazionale: 'Nazionale',
  regionale: 'Regionale',
  locale: 'Locale',
};

export type Tema = (typeof temi)[number];
export const TEMI = temi;
export const temaById = (id: string) => temi.find((t) => t.id === id)!;
export const PAESI = paesi as Record<string, { num: string | null; a2: string; nome: string }>;
export const nomePaese = (iso3: string) => PAESI[iso3]?.nome ?? iso3;

export async function getCasi() {
  const raw = await getCollection('casi');
  return raw
    .map((c) => ({ id: c.id, ...c.data }))
    .sort((a, b) => b.aggiunto_il.localeCompare(a.aggiunto_il) || a.titolo.localeCompare(b.titolo));
}
export type Caso = Awaited<ReturnType<typeof getCasi>>[number];

export async function getGlossario() {
  const raw = await getCollection('glossario');
  return raw.map((g) => g.data).sort((a, b) => a.termine.localeCompare(b.termine, 'it'));
}

export async function getIndicatori() {
  const raw = await getCollection('indicatori');
  return raw.map((i) => ({ id: i.id, ...i.data }));
}

export const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Esito prevalente (il più frequente; a parità, il primo in ordine di gravità). */
export function esitoPrevalente(casi: Caso[]) {
  const n: Record<string, number> = {};
  casi.forEach((c) => (n[c.esito] = (n[c.esito] ?? 0) + 1));
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'non_ancora_valutato';
}
