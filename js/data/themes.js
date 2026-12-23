// Taktične teme: ključ je ime teme v Lichessovi zbirki nalog. [ime, kaj je to, kako jo opaziš]
export const THEMES = {
  mix: ['Mešana taktika', 'Naloge brez napovedane teme, kot v pravi partiji.', 'Najprej šahi, potem jemanja, potem grožnje.'],
  mateIn1: ['Mat v 1', 'Poišči vse šahe. Eden od njih je mat.', 'Nasprotnikov kralj nima prostih polj ali ga zapirajo lastne figure.'],
  mateIn2: ['Mat v 2', 'Prva poteza je skoraj vedno šah ali poteza, ki kralju vzame zadnje polje.', 'Kralj je stisnjen, ti imaš v napadu vsaj dve figuri.'],
  mateIn3: ['Mat v 3', 'Računaj samo prisilne poteze: šahi, jemanja, grožnje z matom.', 'Kralj brez kmečkega ščita in več tvojih figur v bližini.'],
  mateIn4: ['Mat v 4', 'Vsako varianto izračunaj do mata, preden premakneš prvo figuro.', 'Odprt kralj in tempo: vsaka tvoja poteza je šah ali grožnja.'],
  hangingPiece: ['Viseča figura', 'Figura, ki je nihče ne brani, je zastonj. Vzemi jo.', 'Po vsaki nasprotnikovi potezi preglej, katera figura je ostala nebranjena.'],
  fork: ['Vilice', 'Ena figura napade dve hkrati. Nasprotnik reši samo eno.', 'Dve nebranjeni figuri ali kralj in figura na poljih, ki ju doseže isti skakač, kmet ali dama.'],
  pin: ['Vezava', 'Figura se ne sme premakniti, ker bi odkrila vrednejšo figuro za sabo.', 'Figura in za njo kralj ali dama na isti liniji ali diagonali. Vezano figuro napadi še enkrat.'],
  skewer: ['Raženj', 'Napadeš vrednejšo figuro, ta se umakne, ti vzameš tisto za njo.', 'Kralj ali dama stojita pred drugo figuro na isti liniji.'],
  discoveredAttack: ['Odkriti napad', 'Ena figura se umakne in odpre napad druge. Umaknjena figura naredi še svojo grožnjo.', 'Tvoja figura stoji med tvojim lovcem, trdnjavo ali damo in nasprotnikovo figuro.'],
  doubleCheck: ['Dvojni šah', 'Šah z dvema figurama hkrati. Kralj se mora premakniti.', 'Odkriti šah, pri katerem umaknjena figura tudi sama daje šah.'],
  backRankMate: ['Mat na zadnji vrsti', 'Kralj za svojimi kmeti nima izhoda, trdnjava ali dama pride na zadnjo vrsto.', 'Kralj za tremi kmeti brez luknje in malo branilcev zadnje vrste.'],
  smotheredMate: ['Zadušeni mat', 'Skakač matira kralja, ki ga zapirajo lastne figure.', 'Kralj v kotu, obdan s svojimi figurami. Pogosto pred tem žrtev dame.'],
  deflection: ['Odvračanje', 'Branilca prisiliš, da zapusti svojo nalogo.', 'Ena figura brani dve stvari hkrati ali ključno polje.'],
  attraction: ['Privabljanje', 'Z žrtvijo zvabiš figuro, največkrat kralja, na slabo polje.', 'Če bi kralj stal eno polje drugje, bi imel vilice ali mat.'],
  sacrifice: ['Žrtev', 'Daš material za mat ali večji dobiček nekaj potez kasneje.', 'Vse prisilne poteze izračunaj do konca. Brez konkretnega izračuna žrtve ne igraj.'],
  trappedPiece: ['Ujeta figura', 'Figura nima varnega umika, zato jo napadeš in osvojiš.', 'Lovec ali dama globoko na tvoji polovici, skakač na robu.'],
  intermezzo: ['Vmesna poteza', 'Namesto pričakovanega vračila najprej odigraš močnejšo grožnjo.', 'Preden vzameš nazaj, preveri, ali imaš šah ali grožnjo, ki je močnejša.'],
  quietMove: ['Tiha poteza', 'Poteza brez šaha in jemanja, ki ustvari grožnjo brez obrambe.', 'Prisilne poteze ne delujejo, nasprotnik pa nima koristne poteze.'],
  defensiveMove: ['Obrambna poteza', 'Edina poteza, ki drži pozicijo.', 'Najprej ugotovi točno grožnjo, potem išči vse načine obrambe in izberi najbolj aktivnega.'],
  clearance: ['Čiščenje linije', 'Svojo figuro umakneš s tempom, da sprostiš polje ali linijo drugi.', 'Tvoja lastna figura stoji na polju, ki ga rabi druga.'],
  interference: ['Prekinitev', 'Figuro postaviš med dve nasprotnikovi figuri in prekineš njuno povezavo.', 'Nasprotnikova trdnjava ali lovec brani nekaj na daljavo.'],
  xRayAttack: ['Rentgenski napad', 'Figura napada ali brani skozi drugo figuro.', 'Dve težki figuri na isti liniji z nasprotnikovo figuro vmes.'],
  zugzwang: ['Nujnica', 'Nasprotnik je na potezi in vsaka poteza mu poslabša pozicijo.', 'Končnice z malo figurami. Išči čakalno potezo.'],
  capturingDefender: ['Jemanje branilca', 'Vzameš figuro, ki brani drugo, potem pobereš nebranjeno.', 'Preštej napadalce in branilce. Če branilca lahko odstraniš, to naredi najprej.'],
  exposedKing: ['Odprt kralj', 'Kralja brez kmečkega ščita napadaš s šahi in grožnjami.', 'Manjkajo kmetje pred kraljem, tvoja dama je blizu.'],
  kingsideAttack: ['Napad na kraljevo krilo', 'Več figur usmeriš na rokiranega kralja.', 'Na kraljevem krilu imaš več figur kot branilec.'],
  advancedPawn: ['Napredovali kmet', 'Kmet tik pred promocijo je vreden žrtve figure.', 'Kmet na 6. ali 7. vrsti. Išči, kako odstraniti blokado.'],
  long: ['Dolge kombinacije', 'Tri poteze dolga rešitev. Vse izračunaj, preden premakneš.', 'Zapiši si kandidatke in vsako preveri do konca.'],
  veryLong: ['Zelo dolge kombinacije', 'Štiri ali več potez. Vaja potrpežljivega računanja.', 'Na koncu variante še enkrat poglej pozicijo in preveri, ali nasprotnik nima vmesne poteze.'],
  pawnEndgame: ['Kmečke končnice', 'Odloča aktivnost kralja in štetje temp.', 'Opozicija, pravilo kvadrata, oddaljeni prosti kmet.'],
  rookEndgame: ['Trdnjavske končnice', 'Aktivna trdnjava je vredna več kot kmet.', 'Trdnjavo postavi za prostega kmeta, kralja odreži.'],
  queenEndgame: ['Damske končnice', 'Odloča varnost kralja in prosti kmet.', 'Pazi na večni šah.'],
  bishopEndgame: ['Lovske končnice', 'Kmete postavljaj na polja nasprotne barve od svojega lovca.', 'Raznobarvni lovci pogosto pomenijo remi.'],
  knightEndgame: ['Skakaške končnice', 'Podobne kmečkim: aktivni kralj in oddaljeni prosti kmet odločata.', 'Skakač težko ustavi robnega kmeta.'],
  endgame: ['Končnice (mešano)', 'Aktiviraj kralja in ustvari prostega kmeta.', 'Preštej tempe, preden zamenjaš zadnje figure.'],
  opening: ['Taktika v otvoritvi', 'Tipične pasti in udarci v prvih 15 potezah.', 'Nerazvite figure in kralj v centru.'],
};

// Pot: taktika po vrsti, ena tema naenkrat. Stopnja je opravljena pri 8 od zadnjih 10 v prvo ali pri 6 zapored.
export const PATH_NEED = 10, PATH_OK = 8, PATH_RUN = 6;
export const PATH = [
  ['mateIn1', 'Najprej moraš videti mat, ko je na šahovnici. Brez tega dobljenih partij ne zaključiš.'],
  ['hangingPiece', 'Pod ratingom 1000 večino partij odloči figura, ki je zastonj. Najprej se nauči, da jo vidiš in vzameš.'],
  ['fork', 'Najpogostejši način, kako dobiš figuro: en napad na dve tarči.'],
  ['pin', 'Vezana figura ne brani in se ne more umakniti. Druga najpogostejša taktika.'],
  ['skewer', 'Obratno od vezave: vrednejša figura se umakne in za njo pobereš drugo.'],
  ['mateIn2', 'Prvič računaš dve potezi naprej: moja poteza, njegov odgovor, moj mat.'],
  ['backRankMate', 'Vzorec, ki se na tvojem nivoju pojavi skoraj v vsaki partiji s trdnjavami.'],
  ['discoveredAttack', 'Ena poteza, dve grožnji: figura se umakne in odpre napad druge.'],
  ['capturingDefender', 'Preštej napadalce in branilce. Če branilca lahko odstraniš, je figura tvoja.'],
  ['trappedPiece', 'Figura brez umika je izgubljena, tudi če je še nihče ne napada.'],
  ['doubleCheck', 'Najmočnejši šah: kralj se mora premakniti, vse ostalo odpade.'],
  ['deflection', 'Branilca prisiliš stran od tega, kar brani.'],
  ['mateIn3', 'Tri poteze naprej, samo prisilne poteze. Zadnja stopnja osnov.'],
];

// Meje faz so na lestvici chess.com rapid.
export const PHASES = [
  { id: 1, name: 'Temelji', from: 0, to: 800, goal: 'Nobene figure več zastonj. Mat v eni potezi vidiš takoj.' },
  { id: 2, name: 'Osnovni motivi', from: 800, to: 1100, goal: 'Vilice, vezave in odkrite napade prepoznaš v nekaj sekundah.' },
  { id: 3, name: 'Kombinacije', from: 1100, to: 1400, goal: 'Računaš 3 poteze naprej in poznaš osnovne trdnjavske končnice.' },
  { id: 4, name: 'Računanje in načrt', from: 1400, to: 1700, goal: 'Vsako partijo igraš z načrtom, daljše variante izračunaš do konca.' },
  { id: 5, name: 'Pot do 2000', from: 1700, to: 2000, goal: 'Pozicijska igra, obramba in natančne končnice.' },
];
export const GOAL = 2000;
// Lichess rapid je približno 150–250 točk višji od chess.com.
export function toChessCom(r, platform) { if (platform !== 'lichess') return r; return Math.round(r - (r < 1700 ? 250 : Math.max(150, 250 - (r - 1700) * 0.25))); }
export const phaseFor = (r, platform) => { const q = toChessCom(r || 0, platform); return PHASES.find(p => q < p.to) || PHASES[PHASES.length - 1]; };
