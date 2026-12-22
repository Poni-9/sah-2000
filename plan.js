// Učni načrt Šah 2000. Čista logika brez brskalnika: uporabljata jo aplikacija in skripta za obvestila.

export const EPOCH = '2026-12-21'; // ponedeljek, začetek programa
export const GOAL = 2000;
export const EXAMS_END = '2027-02-07'; // do takrat samodejno 20 min, potem 45

// Meje faz so na lestvici chess.com rapid. Lichess rapid je približno 150–250 točk višji.
export const PHASES = [
  { id: 1, name: 'Temelji', from: 0, to: 800, goal: 'Nobene figure več zastonj. Mat v eni potezi vidiš takoj.' },
  { id: 2, name: 'Osnovni motivi', from: 800, to: 1100, goal: 'Vilice, vezave in odkrite napade prepoznaš v nekaj sekundah.' },
  { id: 3, name: 'Kombinacije', from: 1100, to: 1400, goal: 'Računaš 3 poteze naprej in poznaš osnovne trdnjavske končnice.' },
  { id: 4, name: 'Računanje in načrt', from: 1400, to: 1700, goal: 'Vsako partijo igraš z načrtom, daljše variante izračunaš do konca.' },
  { id: 5, name: 'Pot do 2000', from: 1700, to: 2000, goal: 'Pozicijska igra, obramba in natančne končnice.' },
];

export function toChessCom(rating, platform) {
  if (platform !== 'lichess') return rating;
  const gap = rating < 1700 ? 250 : Math.max(150, 250 - (rating - 1700) * 0.25);
  return Math.round(rating - gap);
}
export function phaseFor(rating, platform) {
  const r = toChessCom(rating || 0, platform);
  return PHASES.find(p => r < p.to) || PHASES[PHASES.length - 1];
}
export function autoMinutes() { return 45; }

const L = 'https://lichess.org';
const yt = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);

// Taktične teme. Ključ je ime teme na Lichessu (lichess.org/training/<ključ>).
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

const themeLinks = k => [[`${L}/training/${k}`, 'Odpri naloge']];

export const PHASE_THEMES = {
  1: ['mateIn1', 'hangingPiece', 'fork', 'mateIn2', 'pin', 'backRankMate', 'skewer'],
  2: ['fork', 'pin', 'skewer', 'discoveredAttack', 'backRankMate', 'mateIn2', 'doubleCheck', 'capturingDefender', 'trappedPiece'],
  3: ['deflection', 'attraction', 'discoveredAttack', 'sacrifice', 'trappedPiece', 'intermezzo', 'capturingDefender', 'mateIn3', 'smotheredMate', 'advancedPawn'],
  4: ['intermezzo', 'quietMove', 'defensiveMove', 'clearance', 'interference', 'xRayAttack', 'sacrifice', 'exposedKing', 'kingsideAttack', 'mateIn3'],
  5: ['quietMove', 'defensiveMove', 'zugzwang', 'interference', 'xRayAttack', 'clearance', 'mateIn4', 'kingsideAttack'],
};
export const CALC_THEMES = { 1: ['mateIn2'], 2: ['mateIn2', 'mateIn3'], 3: ['mateIn3', 'long'], 4: ['long', 'mateIn4', 'veryLong'], 5: ['veryLong', 'long', 'mateIn4'] };

// Končnice: [naslov, razlaga, tema nalog na Lichessu]
export const ENDGAMES = {
  1: [
    ['Mat z damo in kraljem', 'Z damo kralja zapiraj v vedno manjši pravokotnik (skakačeva razdalja), potem pripelji svojega kralja. Pazi na pat, ko je kralj v kotu.', 'mateIn2'],
    ['Mat s trdnjavo in kraljem', 'Kralja postavi nasproti nasprotnikovemu (opozicija), s trdnjavo daj šah in mu vzemi vrsto. Ponavljaj do roba deske.', 'mateIn2'],
    ['Mat z dvema trdnjavama', 'Lestev: ena trdnjava drži vrsto, druga daje šah na naslednji. Če se kralj približa, trdnjavo prestavi na drugo stran deske.', 'mateIn1'],
  ],
  2: [
    ['Pravilo kvadrata', 'Nariši kvadrat od kmeta do polja promocije. Če kralj branilca stopi v kvadrat, kmeta ujame. Če ne, kmet promovira.', 'pawnEndgame'],
    ['Opozicija', 'Kralja stojita nasproti z enim poljem vmes. Kdor NI na potezi, ima opozicijo in zmaguje boj za polja.', 'pawnEndgame'],
    ['Kralj in kmet proti kralju', 'Kralj mora pred kmeta. S kraljem na 6. vrsti pred kmetom zmagaš vedno (razen robni kmet). Branilec drži remi, če pride pred kmeta z opozicijo.', 'pawnEndgame'],
    ['Prosti kmet', 'Prosti kmet mora naprej. Trdnjava spada za prostega kmeta, svojega ali nasprotnikovega.', 'endgame'],
  ],
  3: [
    ['Lucena (gradnja mostu)', 'Tvoj kmet je na 7. vrsti, kralj pred njim. Nasprotnikovega kralja odreži za eno linijo, trdnjavo pripelji na 4. vrsto in z njo pokrij šahe.', 'rookEndgame'],
    ['Philidor (obramba)', 'Branilec drži trdnjavo na 6. vrsti, dokler kmet ne stopi nanjo. Potem gre trdnjava na 1. vrsto in šaha od zadaj.', 'rookEndgame'],
    ['Aktivna trdnjava', 'V trdnjavski končnici je aktivnost pomembnejša od kmeta. Pasivna trdnjava, ki samo brani, običajno izgubi.', 'rookEndgame'],
    ['Trdnjava na 7. vrsti', 'Trdnjava na 7. vrsti napada kmete in zapira kralja. Dve trdnjavi na 7. vrsti sta skoraj vedno odločilni.', 'rookEndgame'],
    ['Oddaljeni prosti kmet', 'Prosti kmet daleč od ostalih odvleče nasprotnikovega kralja. Medtem tvoj kralj pobere kmete na drugem krilu.', 'pawnEndgame'],
  ],
  4: [
    ['Raznobarvna lovca', 'Kmet več pogosto ni dovolj za zmago. Za zmago rabiš dva prosta kmeta, ki sta vsaj dve liniji narazen.', 'bishopEndgame'],
    ['Dober in slab lovec', 'Slab lovec je zaprt za lastnimi kmeti iste barve polj. Kmete postavljaj na nasprotno barvo od svojega lovca.', 'bishopEndgame'],
    ['Skakač proti lovcu', 'Lovec je boljši v odprtih pozicijah s kmeti na obeh krilih. Skakač je boljši v zaprtih pozicijah in z oporiščem.', 'knightEndgame'],
    ['Damske končnice', 'Odloča, kdo ima varnejšega kralja in bolj napredovalega prostega kmeta. Branilec išče večni šah.', 'queenEndgame'],
    ['Triangulacija', 'Kralj naredi tri poteze namesto dveh in s tem preda potezo nasprotniku. Tako ustvariš nujnico.', 'pawnEndgame'],
  ],
  5: [
    ['Trdnjava in 4 kmetje proti 3 na istem krilu', 'Teoretično remi, a zahteva natančno obrambo. Branilec postavi kmete na f7, g6, h5.', 'rookEndgame'],
    ['Dama proti kmetu na 7. vrsti', 'Zmaga proti centralnemu in skakačevemu kmetu. Proti lovčevemu in robnemu kmetu je pogosto remi zaradi pata.', 'queenEndgame'],
    ['Vančurova obramba', 'Proti robnemu kmetu na 6. vrsti branilec napada kmeta s strani in šaha po vrsti.', 'rookEndgame'],
    ['Nujnica v praksi', 'V končnicah z malo figurami išči čakalne poteze. Preštej rezervne tempe kmetov na obeh straneh.', 'zugzwang'],
    ['Pretvorba kmeta več', 'Najprej izboljšaj vse figure, šele potem potiskaj kmeta. Menjaj figure, ne kmetov.', 'endgame'],
  ],
};

// Strategija: [naslov, razlaga, naloga za naslednjo partijo, iskalni niz za video]
export const STRATEGY = {
  3: [
    ['Najslabša figura', 'Ko nimaš taktike, poišči svojo najslabše postavljeno figuro in ji najdi boljše polje.', 'V naslednji partiji vsaj trikrat vprašaj: katera moja figura ne dela nič?', 'improve your worst piece chess strategy'],
    ['Odprte linije', 'Trdnjave spadajo na odprte in polodprte linije. Kdor prvi zasede edino odprto linijo, jo nadzoruje.', 'Do 15. poteze imej obe trdnjavi povezani in vsaj eno na odprti liniji.', 'open files rooks chess strategy'],
    ['Oporišče za skakača', 'Polje, ki ga nasprotnikovi kmetje ne morejo več napasti. Skakač na 5. ali 6. vrsti v oporišču je vreden trdnjave.', 'Poišči eno polje, ki ga nasprotnikovi kmetje ne branijo več, in tja pripelji skakača.', 'outposts chess strategy knights'],
    ['Varnost kralja', 'Pred vsako potezo kmeta pred svojim kraljem pomisli, katera polja oslabiš. Luknje ne zaceliš več.', 'Ne premakni kmetov pred rokiranim kraljem brez konkretnega razloga.', 'king safety chess strategy'],
    ['Kdaj menjati figure', 'Ko vodiš v materialu, menjaj figure. Ko zaostajaš, menjaj kmete. Ne menjaj svoje aktivne figure za pasivno.', 'Pred vsako menjavo vprašaj: čigava figura je boljša?', 'when to trade pieces chess'],
  ],
  4: [
    ['Izolirani kmet', 'Izoliranega kmeta blokiraj s skakačem in menjaj lahke figure. Lastnik kmeta išče napad in aktivnost.', 'Prepoznaj strukturo z izoliranim damskim kmetom in izberi načrt glede na stran.', 'isolated queen pawn chess strategy'],
    ['Zaostali in dvojni kmetje', 'Zaostalega kmeta napadaj po polodprti liniji. Polje pred njim je oporišče.', 'V analizi označi vse slabe kmete obeh strani.', 'backward pawn doubled pawns chess strategy'],
    ['Načrt iz kmečke strukture', 'Igraj na krilu, kamor kaže tvoja kmečka veriga in kjer imaš več prostora.', 'Po otvoritvi si v eni povedi povej svoj načrt.', 'pawn structure plans chess'],
    ['Profilaksa', 'Pred svojo potezo vprašaj, kaj hoče nasprotnik. Če mu načrt preprečiš z razvojno potezo, je to najboljša poteza.', 'Vsako potezo začni z vprašanjem: kaj je njegova ideja?', 'prophylaxis chess strategy'],
    ['Prostor', 'Kdor ima več prostora, se izogiba menjavam. Kdor je stisnjen, menja figure.', 'Oceni, kdo ima več prostora, in se po tem odloči o menjavah.', 'space advantage chess strategy'],
  ],
  5: [
    ['Manjšinski napad', 'Dva kmeta napadeta tri in ustvarita slabost. Tipično v menjalni varianti damskega gambita.', 'Preglej eno mojstrsko partijo z manjšinskim napadom.', 'minority attack chess explained'],
    ['Lovski par', 'Dva lovca sta močnejša v odprtih pozicijah. Odpiraj igro in ne menjaj enega od njiju brez razloga.', 'Če imaš lovski par, odpri vsaj eno diagonalo.', 'bishop pair advantage chess'],
    ['Pretvorba prednosti', 'Brez hitenja. Najprej prepreči protiigro, potem izboljšaj figure, šele nato udari.', 'V dobljeni poziciji najprej poišči nasprotnikovo edino protiigro in jo ustavi.', 'converting winning positions chess'],
    ['Obramba slabše pozicije', 'Ne obupaj in ne naredi vsega pasivnega. Išči aktivno protiigro in postavljaj praktične težave.', 'V slabši poziciji izberi potezo, ki nasprotniku naloži največ računanja.', 'how to defend worse positions chess'],
    ['Upravljanje s časom', 'Čas porabi v kritičnih trenutkih: ko se spremeni struktura, pri taktiki, pri menjavi dam.', 'V analizi preveri, na kateri potezi si porabil največ časa in ali je bilo vredno.', 'chess time management rapid'],
  ],
};

export const OPENINGS = {
  1: [['Načela otvoritve', 'Kmet v center, razvij skakače in lovce, rokiraj do 10. poteze, iste figure ne premikaj dvakrat, dame ne vodi zgodaj ven.', [[yt('chess opening principles for beginners'), 'Video: načela otvoritve']], 'opening']],
  2: [
    ['Načela otvoritve', 'Kmet v center, razvij skakače in lovce, rokiraj do 10. poteze, iste figure ne premikaj dvakrat, dame ne vodi zgodaj ven.', [[yt('chess opening principles'), 'Video: načela otvoritve']], 'opening'],
    ['Beli: italijanska igra', '1.e4 e5 2.Sf3 Sc6 3.Lc4. Ideja: hiter razvoj, rokada, c3 in d4. Nauči se idej, ne dolgih variant.', [[`${L}/opening/Italian_Game`, 'Italijanska na Lichessu'], [yt('italian game chess opening ideas'), 'Video: ideje']]],
  ],
  3: [
    ['Beli: italijanska igra', '1.e4 e5 2.Sf3 Sc6 3.Lc4. Načrt: c3, d3 ali d4, Sbd2–f1–g3, napad na kraljevem krilu.', [[`${L}/opening/Italian_Game`, 'Italijanska na Lichessu'], [yt('italian game plans giuoco piano'), 'Video: načrti']]],
    ['Črni proti 1.e4: 1...e5', 'Simetričen odgovor, zdrav razvoj. Pripravi se na italijansko, špansko in škotsko.', [[`${L}/opening/Kings_Pawn_Game`, '1.e4 e5 na Lichessu'], [yt('how to play 1 e4 e5 as black repertoire'), 'Video: repertoar']]],
    ['Črni proti 1.d4: damski gambit odklonjen', '1.d4 d5 2.c4 e6. Trdna struktura, razvoj Sf6, Le7, rokada, kasneje c5.', [[`${L}/opening/Queens_Gambit_Declined`, 'QGD na Lichessu'], [yt('queens gambit declined for black ideas'), 'Video: ideje']]],
  ],
};
OPENINGS[4] = OPENINGS[3];
OPENINGS[5] = OPENINGS[3];

// Tedenski razpored po fazah, ponedeljek–nedelja.
// T taktika, R računanje, K končnice, S strategija, O otvoritve, P partija, A analiza
export const WEEK = {
  1: ['T', 'T', 'K', 'T', 'P', 'A', 'T'],
  2: ['T', 'T', 'K', 'T', 'P', 'A', 'O'],
  3: ['T', 'R', 'K', 'T', 'P', 'A', 'S'],
  4: ['T', 'R', 'K', 'S', 'P', 'A', 'O'],
  5: ['R', 'T', 'K', 'S', 'P', 'A', 'O'],
};
export const TYPE_NAME = { T: 'Taktika', R: 'Računanje', K: 'Končnice', S: 'Strategija', O: 'Otvoritve', P: 'Partija', A: 'Analiza' };

export function parseIso(iso) { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); }
export function dayIndex(iso) { return Math.round((parseIso(iso) - parseIso(EPOCH)) / 86400000); }
export function weekday(iso) { return (new Date(parseIso(iso)).getUTCDay() + 6) % 7; }
export function isoInLjubljana(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Ljubljana' }).format(date);
}
function occurrence(iso, phaseId, type) {
  const idx = Math.max(0, dayIndex(iso)), week = Math.floor(idx / 7), wd = idx % 7, tpl = WEEK[phaseId];
  const perWeek = tpl.filter(t => t === type).length;
  return week * perWeek + tpl.slice(0, wd).filter(t => t === type).length;
}
export function timeControl(minutes) { return minutes < 30 ? '10+0' : minutes < 45 ? '10+5' : '15+10'; }

/**
 * Lekcija za en dan.
 * ctx: { platform: 'chesscom'|'lichess', weakThemes: [ključi tem, najšibkejša prva] }
 */
// Vrstni red dodatnih lekcij istega dne (k = 1, 2, 3 ...).
const EXTRA = ['T', 'K', 'R', 'T', 'P', 'S', 'O'];
export function buildDay(iso, phaseId, minutes, ctx = {}, k = 0) {
  const tpl = WEEK[phaseId], wd = weekday(iso);
  let type = tpl[wd], n = occurrence(iso, phaseId, type);
  if (k > 0) {
    const di = Math.max(0, dayIndex(iso));
    type = EXTRA[(di + k - 1) % EXTRA.length];
    n = di * 3 + k * 5 + 1; // druga tema kot v glavni lekciji dneva
  }
  if (type === 'P' && minutes < 15) type = 'T'; // za partijo je premalo časa
  const playUrl = ctx.platform === 'lichess' ? `${L}/` : 'https://www.chess.com/play/online';
  const playName = ctx.platform === 'lichess' ? 'Lichess' : 'chess.com';
  const tc = timeControl(minutes);
  const main = Math.min(minutes, minutes >= 40 ? 25 : minutes);
  const extra = minutes - main;
  const blocks = [];
  let title = TYPE_NAME[type];

  const tactics = (key, min, weak) => {
    const t = THEMES[key];
    return { kind: 'T', min, title: `Taktika: ${t[0]}`, text: t[1], spot: t[2], note: weak ? 'To je tema, kjer ti po tvojih rezultatih gre najslabše.' : '',
      how: 'Rešuj počasi. Rešitev izračunaj v glavi do konca, šele potem klikni. Cilj je vsaj 80 % pravilnih, ne čim več nalog.', links: themeLinks(key), theme: key };
  };

  if (type === 'T') {
    const list = PHASE_THEMES[phaseId];
    const weak = (ctx.weakThemes || []).find(k => THEMES[k]);
    const useWeak = weak && n % 2 === 0;
    const key = useWeak ? weak : list[n % list.length];
    blocks.push(tactics(key, main, useWeak));
    title = `Taktika: ${THEMES[key][0]}`;
  } else if (type === 'R') {
    const list = CALC_THEMES[phaseId], key = list[n % list.length], t = THEMES[key];
    title = `Računanje: ${t[0]}`;
    blocks.push({ kind: 'R', min: main, title, text: t[1], spot: t[2],
      how: 'Postopek: 1) naštej vse šahe, jemanja in grožnje, 2) vsako kandidatko izračunaj do mirne pozicije, 3) šele potem premakni. Ena naloga lahko traja 5 minut, to je v redu.', links: themeLinks(key), theme: key });
  } else if (type === 'K') {
    const list = ENDGAMES[phaseId], e = list[n % list.length];
    title = `Končnice: ${e[0]}`;
    blocks.push({ kind: 'K', min: main, title, text: e[1], how: 'Najprej preberi pravilo, potem ga vadi na nalogah. Pozicijo lahko odigraš tudi proti računalniku v Practice.',
      links: [[`${L}/practice`, 'Lekcije (Practice)'], [`${L}/training/${e[2]}`, 'Naloge']], theme: e[2] });
  } else if (type === 'S') {
    const list = STRATEGY[phaseId] || STRATEGY[3], s = list[n % list.length];
    title = `Strategija: ${s[0]}`;
    blocks.push({ kind: 'S', min: main, title, text: s[1], task: s[2], how: 'Poglej razlago (10–15 min), potem si zapiši nalogo za naslednjo partijo.', links: [[yt(s[3]), 'Video razlaga'], [`${L}/training/middlegame`, 'Naloge iz središčnice']] });
  } else if (type === 'O') {
    const list = OPENINGS[phaseId], o = list[n % list.length];
    title = `Otvoritve: ${o[0]}`;
    blocks.push({ kind: 'O', min: main, title, text: o[1], how: 'Uči se ideje in tipične načrte. Variant na pamet ne rabiš več kot 6–8 potez.', links: o[2], usesOpeningStats: true, trainer: o[3] });
  } else if (type === 'P') {
    title = `Partija ${tc}`;
    blocks.push({ kind: 'P', min: minutes, title, text: `Ena partija ${tc} na ${playName}. Brez hitenja.`,
      how: 'Pred vsako potezo: 1) kaj grozi nasprotnik, 2) ali je katera figura nebranjena, 3) šahi, jemanja, grožnje. Po partiji je ne analiziraj, to je jutrišnja lekcija.', links: [[playUrl, `Igraj na ${playName} (${tc})`]] });
  } else if (type === 'A') {
    title = 'Analiza zadnje partije';
    blocks.push({ kind: 'A', min: minutes, title, text: 'Aplikacija z računalnikom poišče tvoje tri največje napake v zadnji partiji in ti jih pokaže kot naloge.',
      how: 'Pri vsaki napaki najprej sam poišči boljšo potezo. Potem si v eni povedi zapiši, zakaj si zgrešil (nisem videl grožnje, prehitro, slab izračun).', links: [], analyzer: true });
  }

  if (extra >= 10 && type !== 'P' && type !== 'A') {
    if (wd === 0 || wd === 2) blocks.push({ kind: 'P', min: extra, title: `Partija ${extra >= 30 ? '15+10' : '10+0'}`, text: 'Dodatna partija. Uporabi današnjo temo, če se pokaže priložnost.', how: 'Po partiji zapiši eno napako.', links: [[playUrl, `Igraj na ${playName}`]] });
    else blocks.push({ kind: 'T', min: extra, title: 'Mešana taktika', text: 'Naloge brez znane teme, kot v pravi partiji.', how: 'Enako pravilo: najprej izračun, potem klik.', links: [[`${L}/training`, 'Odpri naloge']] });
  }
  return { iso, type, title, minutes: blocks.reduce((a, b) => a + b.min, 0), blocks, phaseId, k };
}

export function weekOverview(iso, phaseId, minutes, ctx) {
  const start = parseIso(iso) - weekday(iso) * 86400000, out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    out.push(buildDay(d, phaseId, minutes === 'auto' ? autoMinutes(d) : minutes, ctx));
  }
  return out;
}


// ---------- ponavljanje lastnih napak v razmikih ----------
// Napaka, ki jo rešiš pravilno, pride spet čez 1, 3, 7, 21 in 60 dni; napačen poskus jo vrne na jutri.
export const REPEAT_DAYS = [1, 3, 7, 21, 60];
const addDaysIso = (iso, n) => new Date(parseIso(iso) + n * 86400000).toISOString().slice(0, 10);
export function mistakeDue(m, iso) { return !m.due || m.due <= iso; }
export function mistakeAnswered(m, correct, iso) {
  const lvl = correct ? Math.min((m.lvl || 0) + 1, REPEAT_DAYS.length) : 0;
  return { ...m, lvl, due: addDaysIso(iso, correct ? REPEAT_DAYS[lvl - 1] : 1), tries: (m.tries || 0) + 1, ok: (m.ok || 0) + (correct ? 1 : 0) };
}
export function dueMistakes(list, iso) { return (list || []).filter(m => mistakeDue(m, iso)).sort((a, b) => (a.due || '') < (b.due || '') ? -1 : 1); }

// ---------- tempo ratinga ----------
// hist: [{ iso, r }] en zapis na dan. Tempo se računa šele po 28 dneh podatkov; prej bi bil šum.
export function ratingPace(hist, iso, goal = GOAL) {
  const h = (hist || []).filter(x => x && x.iso && +x.r > 0).sort((a, b) => (a.iso < b.iso ? -1 : 1));
  if (!h.length) return { n: 0 };
  const first = h[0], last = h[h.length - 1], days = Math.round((parseIso(last.iso) - parseIso(first.iso)) / 86400000);
  const out = { n: h.length, start: first.r, startIso: first.iso, now: last.r, days, change: last.r - first.r };
  const ago = addDaysIso(iso, -30), ref = [...h].reverse().find(x => x.iso <= ago);
  if (ref && ref.iso >= addDaysIso(iso, -45)) out.change30 = last.r - ref.r; // samo če je zapis res star približno mesec
  if (days >= 28) {
    out.perMonth = Math.round((out.change / days) * 30);
    if (last.r >= goal) out.reached = true;
    else if (out.perMonth > 0) { out.months = Math.ceil((goal - last.r) / out.perMonth); out.eta = addDaysIso(last.iso, Math.round(((goal - last.r) / out.perMonth) * 30)).slice(0, 7); }
  }
  return out;
}

// ---------- Pot: taktika po vrsti, ena tema naenkrat ----------
// Naslednja stopnja se odpre, ko v trenutni rešiš vsaj `need` nalog in jih je od zadnjih `need` v prvo pravilnih vsaj `pct` %.
export const PATH_NEED = 10, PATH_PCT = 80, PATH_RUN = 6;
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
export function pathInfo(path) {
  const p = path || {}, idx = Math.min(p.idx || 0, PATH.length - 1), key = PATH[idx][0], h = (p.hist || {})[key] || [], last = h.slice(-PATH_NEED);
  const ok = last.filter(Boolean).length, pct = last.length ? Math.round(100 * ok / last.length) : null; let run = 0; for (let k = h.length - 1; k >= 0 && h[k]; k--) run++;
  return { idx, key, why: PATH[idx][1], total: PATH.length, solved: h.length, last: last.length, ok, pct, run, round: p.round || 1, need: PATH_NEED, needOk: Math.ceil(PATH_NEED * PATH_PCT / 100) };
}
// Stopnja je opravljena pri 8 od zadnjih 10 v prvo ali pri 6 zapored v prvo. Po zadnji stopnji se začne nov krog s težjimi nalogami.
export function pathRecord(path, theme, ok) {
  path.hist = path.hist || {}; (path.hist[theme] = path.hist[theme] || []).push(ok ? 1 : 0); if (path.hist[theme].length > 60) path.hist[theme] = path.hist[theme].slice(-60);
  const i = pathInfo(path); let advanced = false;
  if (theme === i.key && ((i.last >= PATH_NEED && i.ok >= i.needOk) || i.run >= PATH_RUN)) { advanced = true; if (i.idx < PATH.length - 1) path.idx = i.idx + 1; else { path.round = i.round + 1; path.idx = 0; path.hist = {}; } }
  return { advanced, info: pathInfo(path) };
}
