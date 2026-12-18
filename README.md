# Osservatorio sulle Politiche Generazionali
Sito statico (Astro + TypeScript) con casi studio verificati, globo D3, indicatori Eurostat/Banca Mondiale e glossario. Dati in `src/data/` (JSON validati con Zod a ogni build).
`npm ci && npm run dev` · `npm run build` · `node scripts/update-indicators.mjs`. Vedi [CONTRIBUTING.md](CONTRIBUTING.md).

## Agenti che lavorano di continuo
- `ricerca-agente.yml` (2 volte al giorno): cerca nuovi casi con Claude, scarica le pagine citate, le fa verificare e apre una **Pull Request** (mai pubblica da sola). Serve il secret `ANTHROPIC_API_KEY`. Si può lanciare a mano con un "fuoco" (`tema|area`).
- `aggiorna-indicatori.yml` (ogni giorno): Eurostat, Banca Mondiale, ISTAT.
- `nuovi-casi.yml` (ogni lunedì): novità dai feed → Issue. `link-checker.yml` (ogni mercoledì): fonti non raggiungibili → Issue.
Il brief che gli agenti seguono è in [docs/BRIEF-RICERCA.md](docs/BRIEF-RICERCA.md).
