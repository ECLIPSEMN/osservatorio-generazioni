# Come aggiungere o approvare un caso (meno di 5 minuti)

1. Copia un file esistente in `src/data/casi/` (es. `it-resto-al-sud.json`) e rinominalo `<iso2>-<nome-breve>.json`.
2. Compila **tutti** i campi (vedi schema in `src/content.config.ts`): `paese` in ISO3, `temi` dall'elenco in `src/data/temi.json`, `esito` tra `risultati_positivi | in_corso | risultati_misti | in_difficolta | non_ancora_valutato`.
3. Apri ogni fonte e leggila. Riassumi con parole tue. L'esito deve basarsi su una valutazione citata nella fonte; altrimenti usa `non_ancora_valutato`. Imposta `data_verifica` ad oggi.
4. Lancia `npm run build`: la build fallisce se manca un campo o se un URL non è valido.
5. Apri una Pull Request. Il merge è l'approvazione umana: nessun caso viene pubblicato senza.

Le bozze automatiche (cartella `bozze/`, se è configurato il secret `ANTHROPIC_API_KEY`) vanno verificate sulla fonte e poi spostate in `src/data/casi/`.
