# Šah 2000

Dnevni šahovski trening s ciljem rating 2000. Vsak dan ena lekcija, prilagojena tvojemu ratingu in partijam.

Aplikacija: https://poni-9.github.io/sah-2000/

## Kako deluje

- **Faza** se določi iz tvojega ratinga (chess.com ali Lichess rapid). Pet faz: Temelji, Osnovni motivi, Kombinacije, Računanje in načrt, Pot do 2000.
- **Tedenski razpored** je za vsako fazo drugačen: taktika, računanje, končnice, strategija, otvoritve, ena partija in analiza te partije.
- **Naloge** so v aplikaciji: 17.432 nalog iz [odprte Lichessove zbirke](https://database.lichess.org/#puzzles) (CC0). Vsaka pride enkrat, ena vaja je ena tema, težavnost sledi reševalcu.
- **Triki** (60) so razvrščeni po pogostosti, prešteti v 182.583 partijah iz odprte Lichessove baze (oba igralca 800–1300).
- **Analiza** teče v brskalniku s Stockfishem: v zadnji partiji poišče tri poteze, kjer si izgubil največ, in ti jih pokaže kot naloge. Shranijo se v zavihek Napake.
- **Prilagajanje**: z Lichess žetonom (pravica `puzzle:read`) taktične lekcije izberejo temo, kjer ti gre najslabše. Iz zadnjih 30 partij aplikacija pokaže najslabšo otvoritev in delež porazov na čas.
- **Pregled partije**: začetni povzetek (natančnost obeh, poteze po razredih), nato plošča z imeni, urami, pojedenimi figurami in navpično oceno. Tvoje napake se odprejo kot naloga: klikneš figuro in polje, računalnik oceni potezo; na voljo sta namig in rešitev. Najboljša poteza z žrtvijo figure dobi oznako »Sijajna«. V »Kaj če« lahko računalnik odgovarja sam. Tema plošče, zvok, kopiranje FEN/PGN in tipke so v nastavitvah pregleda.
- **Ponavljanje napak**: pravilno rešena napaka iz tvoje partije pride spet čez 1, 3, 7, 21 in 60 dni, napačna že jutri. Lekcija dneva te najprej pošlje na napake, ki so na vrsti.
- **Dejanski tempo**: aplikacija si vsak dan zapiše rating iz profila in po 28 dneh pokaže točke na mesec ter kdaj bi pri tem tempu prišel do 2000.
- **AI** (neobvezno, Gemini ključ): razlaga posamezne napake in tedenski pregled iz statistike.
- **Obvestilo**: čas šaha določa dnevni plan v StudyLocku; ob bloku »Šah« StudyLock pošlje obvestilo, ki odpre to aplikacijo. `scripts/notify.mjs` ostane za ročni preizkus (Actions → Dnevno obvestilo → Run workflow).

## Nastavitev obvestil

1. V aplikaciji: Nastavitve → Vklopi obvestila → Kopiraj kodo. Naprava si sama ustvari par ključev, koda vsebuje naslov naprave in zasebni ključ.
2. V repu dodaj skrivnost `PUSH_SUBS` (Settings → Secrets and variables → Actions) in vanjo prilepi kodo. Za več naprav zapiši seznam: `[koda1, koda2]`.
3. V `config.json` vpiši platformo in uporabniško ime, da obvestilo pozna tvojo fazo.

## Podatki

Nastavitve, ključi, kljukice in napake so shranjeni samo v brskalniku naprave. Aplikacija nima strežnika.

## Licence

`vendor/stockfish.wasm*` je Stockfish (GPL-3.0, prevod niklasf/stockfish.js). `vendor/chess.js` je chess.js (BSD-2-Clause). `vendor/chessground.*` je chessground (GPL-3.0-or-later, Lichess), figure cburnett. `book.js` je izpeljan iz lichess-org/chess-openings (CC0).
