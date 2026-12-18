# Brief per gli agenti di ricerca dell'Osservatorio

Obiettivo: aggiungere o correggere **casi studio verificati** sulle politiche generazionali. Lingua dei testi: italiano, CON gli accenti corretti (è, può, già, più; mai e', puo').

## Regole non negoziabili
1. Zero dati inventati. Ogni numero o affermazione deve venire da una fonte che hai APERTO e LETTO (WebFetch; per i PDF scaricali e usa pdftotext). Se non puoi verificare, non inserirlo e registralo tra gli scartati.
2. Ogni caso ha almeno una fonte con URL funzionante, preferibilmente ufficiale (governo, UE, OCSE, ONU, Banca Mondiale, FMI, Eurostat, ISTAT, Corte dei conti, università). Cerca di averne DUE indipendenti.
3. `esito` solo su valutazioni o dati citati nelle fonti. Senza valutazione: `non_ancora_valutato`. Non dedurre.
4. Testi brevi, con parole tue. Mai copiare paragrafi. Citazioni letterali: massimo una per fonte, sotto le 15 parole.
5. `anno_avvio`: solo se scritto in una fonte che hai letto; altrimenti ometti il campo.
6. `data_verifica` e `aggiunto_il` = data odierna (AAAA-MM-GG).
7. Prima di aggiungere, controlla che il caso non esista già: elenca `src/data/casi/` e `data-staging*/`.

## Formato di un caso (un file JSON per caso, nome = id)
{
 "titolo": "...", "paese": "ITA (ISO3 maiuscolo)", "regione": "(opzionale)",
 "livello": "mondo|ue|nazionale|regionale|locale",
 "temi": ["lavoro-neet","spopolamento-aree-interne","natalita-famiglie","casa-autonomia","istruzione-competenze","fuga-talenti-rientro","imprenditoria-giovanile","partecipazione-rappresentanza","invecchiamento-solidarieta","benessere-salute-mentale","equita-intergenerazionale"],
 "parole_chiave": ["2-6 parole in italiano"],
 "problema": "2-3 frasi", "politica": "2-4 frasi", "ente_responsabile": "...",
 "anno_avvio": 2020, "budget": {"importo": 1000000, "valuta": "EUR", "nota": "..."},
 "risultati": "2-4 frasi con dati/valutazioni dalle fonti",
 "esito": "risultati_positivi|in_corso|risultati_misti|in_difficolta|non_ancora_valutato",
 "motivazione_esito": "1-2 frasi: quale fonte giustifica l'esito",
 "fonti": [{"titolo":"...","editore":"...","url":"https://...","data_pubblicazione":"AAAA-MM-GG | AAAA | null","lingua":"it"}],
 "data_verifica": "AAAA-MM-GG", "aggiunto_il": "AAAA-MM-GG"
}
(`id` NON va dentro il file: è il nome del file, es. `it-lombardia-zeroneet.json`.) `budget` e `regione` e `anno_avvio` sono opzionali.

## Consegna
Scrivi i nuovi casi nella cartella indicata nel tuo incarico e un file `_scartati.json` (array di {caso, motivo}). Non toccare altro. Chiudi con un rapporto breve: casi scritti (id, esito), scartati, dubbi.
