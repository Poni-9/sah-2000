# Šah 2000

Dnevni šahovski trening s ciljem rating 2000. Vsak dan ena lekcija, prilagojena tvojemu ratingu in partijam.

Aplikacija: https://poni-9.github.io/sah-2000/

## Kako deluje

- **Faza** se določi iz tvojega ratinga (chess.com ali Lichess rapid). Pet faz: Temelji, Osnovni motivi, Kombinacije, Računanje in načrt, Pot do 2000.
- **Tedenski razpored** je za vsako fazo drugačen: taktika, računanje, končnice, strategija, otvoritve, ena partija in analiza te partije.
- **Naloge** se rešujejo na Lichessu (brezplačno, brez omejitve). Gumb v lekciji odpre pravo temo.
- **Analiza** teče v brskalniku s Stockfishem: v zadnji partiji poišče tri poteze, kjer si izgubil največ, in ti jih pokaže kot naloge. Shranijo se v zavihek Napake.
- **Prilagajanje**: z Lichess žetonom (pravica `puzzle:read`) taktične lekcije izberejo temo, kjer ti gre najslabše. Iz zadnjih 30 partij aplikacija pokaže najslabšo otvoritev in delež porazov na čas.
- **AI** (neobvezno, Gemini ključ): razlaga posamezne napake in tedenski pregled iz statistike.
- **Obvestilo**: čas šaha določa dnevni plan v StudyLocku; ob bloku »Šah« StudyLock pošlje obvestilo, ki odpre to aplikacijo. `scripts/notify.mjs` ostane za ročni preizkus (Actions → Dnevno obvestilo → Run workflow).

## Nastavitev obvestil

1. V aplikaciji: Nastavitve → Vklopi obvestila → Kopiraj kodo. Naprava si sama ustvari par ključev, koda vsebuje naslov naprave in zasebni ključ.
2. V repu dodaj skrivnost `PUSH_SUBS` (Settings → Secrets and variables → Actions) in vanjo prilepi kodo. Za več naprav zapiši seznam: `[koda1, koda2]`.
3. V `config.json` vpiši platformo in uporabniško ime, da obvestilo pozna tvojo fazo.

## Podatki

Nastavitve, ključi, kljukice in napake so shranjeni samo v brskalniku naprave. Aplikacija nima strežnika.

## Licence

`vendor/stockfish.wasm*` je Stockfish (GPL-3.0, prevod niklasf/stockfish.js). `vendor/chess.js` je chess.js (BSD-2-Clause).
