# Šah 2000

Osebni šahovski trener s ciljem rating 2000. Vsak dan ena lekcija, ki se konča; vaje nastanejo iz lastnih partij.

Aplikacija: https://poni-9.github.io/sah-2000/ (telefon, tablica, računalnik; deluje tudi brez povezave)

## Kaj dela

- **Danes**: lekcija za izbrani čas (10–90 min) z določenimi koraki: svoje napake, ena tema taktike, trik ali otvoritev, kratka vaja, partija, popravljanje napak. En gumb vodi od koraka do koraka.
- **Vadba**: pot taktike (13 stopenj, 17.432 nalog, vsaka enkrat), moje napake, 60 trikov in 8 postavitev, otvoritveni repertoar (421 pozicij po pogostosti), 13 končnic proti računalniku, 23 lekcij šole, juriš, varna poteza, prepoznaj past, prvih 10 potez, koordinate.
- **Igraj**: nasprotnik Maia igra kot človek z izbranim ratingom (400–2300) in dela človeške napake. Trener opozori pred grobo napako.
- **Slikaj pozicijo** (Vadba ali Igraj): slika ali posnetek zaslona → šahovnica, popraviš s klikom → načrt z besedami, nato katera figura, šele potem poteza; figure lahko premikaš in igraš naprej. Slika se bere v napravi (`js/core/vision.js`, `js/core/eye.js`). Med partijo proti človeku načrta ne da: pozicijo shrani za po partiji. Združena prejšnja aplikacija Šahtrener.
- **Partije**: javne partije s chess.com ali Lichessa se najdejo in analizirajo same. Pregled oceni vsako potezo, z besedami pove zakaj, pokaže boljšo varianto in kazen; v »kaj če« premikaš figure obeh strani, nasprotnik odgovarja na svoji ravni.
- **Jaz**: rating in dejanski tempo do 2000, kje se gubijo točke, koledar, rekordi, tedenski pregled.

## Zgradba

Statična aplikacija brez prevajanja (moduli ES). `js/core` jedro, `js/data` vsebina, `js/play` vaje, `js/views` zavihki, `data` naloge, knjiga in mreže, `sw.js` delovanje brez povezave.

Pred objavo zaženi `node scripts/build.mjs`: zapiše različico in seznam datotek v `sw.js`. Veja `main` se sama objavi na GitHub Pages. Preizkus vsebine: `node tests/content.mjs`; preizkus zaslonov: `python3 tests/ui.py` (Playwright, Chrome).

Prejšnja različica je v veji `stara-razlicica`.

## Od kod so številke

- Pogostost trikov in otvoritev: prešteto v 182.583 partijah igralcev 800–1300 iz [odprte zbirke Lichess](https://database.lichess.org) (CC0).
- Naloge: [zbirka nalog Lichess](https://database.lichess.org/#puzzles) (CC0).
- Natančnost: umerjena na 328 javnih partijah chess.com z uradno natančnostjo (rating 300–1700), povprečno odstopanje 3,6 točke.
- Prepoznava figur: mreža s 50.029 utežmi (`js/data/eye.js`), naučena na umetno sestavljenih slikah polj; nabori figur, na katerih se je učila, niso del repozitorija.
- Raven nasprotnika: umerjena na povprečno izgubo možnosti za zmago v partijah igralcev posameznega ratinga.

## Obvestila

Dnevni opomnik pošlje StudyLock ob bloku »Šah«. Za ročni preizkus: Jaz → Nastavitve → Vklopi obvestila, kodo shrani kot skrivnost `PUSH_SUBS`, nato Actions → Dnevno obvestilo → Run workflow.

## Podatki

Napredek, nastavitve in ključi so samo v brskalniku naprave. Aplikacija nima strežnika. Na drugo napravo gredo s kodo ali datoteko in se združijo.

## Licence

Aplikacija: GPL-3.0 (glej `LICENSE`).

| Del | Vir | Licenca |
|---|---|---|
| `vendor/stockfish.*` | Stockfish 19 lite, [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2 | GPL-3.0 |
| `data/maia-*.bin`, `vendor/maia.wasm` | [Maia Chess](https://github.com/CSSLab/maia-chess), uteži pretvorjene v int8, lasten izvajalnik | GPL-3.0 |
| `vendor/chessground.js` | [lichess-org/chessground](https://github.com/lichess-org/chessground) 9.2.1 | GPL-3.0-or-later |
| `vendor/chess.js` | [jhlywa/chess.js](https://github.com/jhlywa/chess.js) 1.4.0 | BSD-2-Clause |
| `pieces/celtic.css`, `css/fig.css` | [Celtic, Maurizio Monge](https://github.com/maurimo/chess-art) | MIT |
| `pieces/cburnett.css`, `pieces/merida.css` | Colin M. L. Burnett; Armando Hernandez Marroquin | GPL-2.0-or-later |
| `pieces/papercut.css` | [Papercut, Nikolay Anzarov](https://nikoichu.itch.io/) | CC BY 4.0 |
| `pieces/rhosgfx.css` | [RhosGFX](https://rhosgfx.itch.io/) | CC0 |
| `js/core/icons.js` | [Lucide](https://lucide.dev) | ISC |
| `fonts` | Figtree | OFL 1.1 |
| `data/book.js` | [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) | CC0 |
