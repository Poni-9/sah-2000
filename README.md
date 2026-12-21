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
- **Obvestilo**: GitHub Actions vsak dan ob 6.30 UTC pošlje push z današnjo lekcijo (`scripts/notify.mjs`).

## Nastavitev obvestil

1. Skrivnost `VAPID_PRIVATE` v repu (zasebni ključ za push).
2. V aplikaciji: Nastavitve → Vklopi obvestila → kopiraj kodo.
3. Skrivnost `PUSH_SUBS` v repu: JSON seznam kod vseh naprav, npr. `[{...telefon...},{...računalnik...}]`.
4. V `config.json` vpiši platformo in uporabniško ime, da obvestilo pozna tvojo fazo.

## Podatki

Nastavitve, ključi, kljukice in napake so shranjeni samo v brskalniku naprave. Aplikacija nima strežnika.

## Licence

`vendor/stockfish.wasm*` je Stockfish (GPL-3.0, prevod niklasf/stockfish.js). `vendor/chess.js` je chess.js (BSD-2-Clause).
