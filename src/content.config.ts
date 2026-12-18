import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import temiData from './data/temi.json';
import paesi from './data/paesi.json';

const TEMI = temiData.map((t) => t.id) as [string, ...string[]];
const ISO3 = Object.keys(paesi) as [string, ...string[]];

const dataIso = z
  .string()
  .regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, 'data non valida (AAAA, AAAA-MM o AAAA-MM-GG)');

const fonte = z.object({
  titolo: z.string().min(3),
  editore: z.string().min(2),
  url: z.string().url().startsWith('http'),
  data_pubblicazione: dataIso.nullable(),
  lingua: z.string().min(2).max(5),
});

export const ESITI = [
  'risultati_positivi',
  'in_corso',
  'risultati_misti',
  'in_difficolta',
  'non_ancora_valutato',
] as const;

const casi = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/data/casi' }),
  schema: z.object({
    titolo: z.string().min(5),
    paese: z.enum(ISO3),
    regione: z.string().optional(),
    livello: z.enum(['mondo', 'ue', 'nazionale', 'regionale', 'locale']),
    temi: z.array(z.enum(TEMI)).min(1),
    parole_chiave: z.array(z.string().min(2)).min(1),
    problema: z.string().min(20),
    politica: z.string().min(20),
    ente_responsabile: z.string().min(2),
    anno_avvio: z.number().int().min(1900).max(2030).optional(),
    budget: z
      .object({ importo: z.number().positive(), valuta: z.string().length(3), nota: z.string().optional() })
      .optional(),
    risultati: z.string().min(20),
    esito: z.enum(ESITI),
    motivazione_esito: z.string().min(10),
    fonti: z.array(fonte).min(1),
    data_verifica: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    aggiunto_il: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
});

const glossario = defineCollection({
  loader: {
    name: 'glossario',
    load: async ({ store, parseData }) => {
      const mod = await import('./data/glossary.json');
      store.clear();
      for (const t of mod.default as any[]) {
        const data = await parseData({ id: t.id, data: t });
        store.set({ id: t.id, data });
      }
    },
  },
  schema: z.object({
    id: z.string(),
    termine: z.string(),
    alias: z.array(z.string()).default([]),
    definizione_breve: z.string().min(10),
    definizione_estesa: z.string().min(10),
    fonte: z.object({
      titolo: z.string(),
      editore: z.string(),
      url: z.string().url(),
      lingua: z.string(),
    }),
    correlati: z.array(z.string()).default([]),
  }),
});

const indicatori = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/data/indicatori' }),
  schema: z.object({
    nome: z.string(),
    definizione: z.string(),
    unita: z.string(),
    fonte: z.string(),
    url_fonte: z.string().url(),
    codice_dataset: z.string(),
    ultimo_aggiornamento: z.string(),
    // serie[ISO3] = { "2015": valore, ... }
    serie: z.record(z.string(), z.record(z.string(), z.number())),
    // serie regionali italiane: serie_regioni[codice NUTS2] = { anno: valore }
    serie_regioni: z.record(z.string(), z.record(z.string(), z.number())).optional(),
    note: z.string().optional(),
  }),
});

export const collections = { casi, glossario, indicatori };
