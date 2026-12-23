// Šola: kratke interaktivne lekcije (3–5 minut). Koraki: info = razlaga, move = odigraj potezo, seq = več potez, pick = klikni polje, quiz = vprašanje.
// sol: zakonite rešitve (UCI); ev: sprejme vsako dobro potezo po oceni računalnika; soft: načelna poteza, ne edina dobra; o: s katere strani gledaš. {N}{B}{R}{Q}{K} v besedilu so znaki figur.
export const LESSONS = [
  { id: 'zapis', ph: 1, name: 'Kako se bere poteza', short: 'Polja, znaki figur, jemanje, šah in mat.', steps: [
    { t: 'info', fen: 'start', rings: ['e4'], text: 'Vsako polje ima ime: črka stolpca (a–h) in številka vrste (1–8). Označeno polje je <b>e4</b>.' },
    { t: 'pick', fen: 'start', text: 'Klikni polje <b>f7</b>. To je najšibkejše črno polje na začetku partije.', sq: ['f7'], ok: 'Kmeta na f7 brani samo kralj.' },
    { t: 'pick', fen: 'start', text: 'Klikni polje <b>c4</b>.', sq: ['c4'], ok: 'Tja bo šel tvoj lovec.' },
    { t: 'move', fen: 'start', text: 'Pred poljem stoji znak figure: {N}f3 je »skakač na f3«. Kmet nima znaka: e4 je »kmet na e4«. Odigraj <b>{N}f3</b>.', sol: ['g1f3'], ok: 'Skakač na f3.' },
    { t: 'move', fen: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Znak <b>x</b> pomeni jemanje. Odigraj <b>exd5</b>: kmet z linije e vzame na d5.', sol: ['e4d5'], ok: 'Kmet vzame kmeta na d5.' },
    { t: 'move', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', text: '<b>+</b> pomeni šah, <b>#</b> pomeni mat. Odigraj <b>{R}a8#</b>.', sol: ['a1a8'], ok: 'Trdnjava na a8 in mat.' },
    { t: 'move', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', text: '<b>O-O</b> je mala rokada: kralja potegni dve polji proti trdnjavi, trdnjava skoči čezenj.', sol: ['e1g1'], ok: 'Mala rokada. Velika na drugo stran se zapiše O-O-O.' }] },
  { id: 'vrednost', ph: 1, name: 'Koliko je vredna figura', short: 'Kdaj se menjava splača in kdaj ne.', steps: [
    { t: 'info', fen: 'k7/8/8/8/3QRBNP/8/8/K7 w - - 0 1', text: 'Kmet 1, skakač 3, lovec 3, trdnjava 5, dama 9. Pred vsako menjavo seštej, kaj daš in kaj dobiš.' },
    { t: 'move', fen: '6k1/5r1p/6p1/3pN3/8/8/5PPP/6K1 w - - 0 1', text: 'Skakač lahko vzame trdnjavo na f7 ali kmeta na g6. Obe polji sta branjeni. Kaj se splača?', sol: ['e5f7'], ok: 'Daš 3, dobiš 5. Kmet na g6 bi te stal figuro.' },
    { t: 'move', fen: 'r5k1/pp3pp1/2p4p/3r4/2b1Q3/2P4P/PP4P1/R5K1 w - - 0 1', text: 'Dama napada trdnjavo in lovca. Eden je branjen, drugi ne. Vzemi pravega.', sol: ['e4c4'], ok: 'Lovca ne brani nihče. Za branjeno trdnjavo bi dal damo.' },
    { t: 'quiz', fen: 'k7/8/8/8/2RB4/8/8/K7 w - - 0 1', text: 'Nasprotnik ponudi trdnjavo za tvojega lovca in kmeta. Vzameš?', opts: ['Ja, dobim točko', 'Ne, izgubim točko'], a: 0, ok: 'Daš 3 + 1 = 4, dobiš 5.' }] },
  { id: 'visi', ph: 1, name: 'Nebranjene figure', short: 'Najpogostejši razlog za poraz pod ratingom 1000.', steps: [
    { t: 'info', fen: '4k3/ppp2ppp/3p4/4b2n/8/8/PPP2PPP/3QKB1R w K - 0 1', rings: ['h5'], text: 'Figura, ki je nihče ne brani, »visi«. Skakača na h5 ne brani nihče. Lovca na e5 brani kmet.' },
    { t: 'move', fen: '4k3/ppp2ppp/3p4/4b2n/8/8/PPP2PPP/3QKB1R w K - 0 1', text: 'Vzemi, kar visi.', sol: ['d1h5'], ok: 'Cel skakač zastonj.' },
    { t: 'pick', fen: 'r2q1rk1/ppp2ppp/2n2n2/3p1b2/3P1B2/2N1P3/PPP1BPPP/R2Q1RK1 w - - 0 1', text: 'Katera <b>črna</b> figura (ne kmet) ni branjena? Klikni jo.', sq: ['f5'], ok: 'Lovca na f5 ne brani nihče. Zdaj ga nihče ne napada, a to je tarča.' },
    { t: 'move', fen: 'rnbqkb1r/ppp2pp1/5n1p/3pp1N1/4P3/3P4/PPP2PPP/RNBQKB1R w KQkq - 0 5', text: 'Kmet h6 je napadel tvojega skakača. Reši ga.', ev: 1, ok: 'Skakač je na varnem.', no: 'Skakač na g5 še visi ali pa si izgubil kaj drugega.' },
    { t: 'quiz', fen: 'rnbqkb1r/ppp2pp1/5n1p/3pp1N1/4P3/3P4/PPP2PPP/RNBQKB1R w KQkq - 0 5', text: 'Nasprotnik je potegnil. Kaj preveriš najprej?', opts: ['Kaj njegova poteza napada', 'Kako lahko napadem jaz', 'Koliko časa imam'], a: 0, ok: 'Najprej njegova grožnja, šele potem tvoj načrt.' }] },
  { id: 'sjg', ph: 1, name: 'Šahi, jemanja, grožnje', short: 'Vrstni red iskanja potez, ki deluje v vsaki poziciji.', steps: [
    { t: 'info', fen: 'r3k3/pp3ppp/8/3N4/8/8/PP3PPP/6K1 w q - 0 1', text: 'Pred vsako potezo preglej tri stvari po vrsti: <b>šahi</b>, <b>jemanja</b>, <b>grožnje</b>. Te poteze nasprotnika prisilijo, zato jih je lahko izračunati.' },
    { t: 'move', fen: 'r3k3/pp3ppp/8/3N4/8/8/PP3PPP/6K1 w q - 0 1', text: 'Najprej šahi. En šah dobi trdnjavo.', sol: ['d5c7'], ok: 'Skakač na c7 s šahom napade kralja in trdnjavo.' },
    { t: 'move', fen: '3r2k1/5ppp/8/3q4/8/8/3R1PPP/3Q2K1 w - - 0 1', text: 'Dober šah tu ni. Preglej jemanja.', sol: ['d2d5'], ok: 'Trdnjava vzame damo. Če jo vzamejo nazaj, vzame še tvoja dama.' },
    { t: 'move', fen: 'r5k1/ppp2ppp/8/2b1r3/8/2P5/PP1P1PPP/RNB2K2 w - - 0 1', text: 'Ni dobrega šaha in ni dobrega jemanja. Poišči grožnjo: ena poteza napade dve figuri.', sol: ['d2d4'], ok: 'Kmet na d4 napade lovca in trdnjavo hkrati.' }] },
  { id: 'protisahu', ph: 1, name: 'Trije odgovori na šah', short: 'Vzemi, postavi vmes ali umakni.', steps: [
    { t: 'info', fen: 'r5k1/5ppp/8/8/8/2N5/5PPP/3r2K1 w - - 0 1', arrows: ['d1g1'], text: 'Na šah lahko odgovoriš na tri načine: <b>vzameš</b> figuro, ki daje šah, nekaj <b>postaviš vmes</b> ali <b>umakneš</b> kralja. Preveri jih v tem vrstnem redu.' },
    { t: 'move', fen: 'r5k1/5ppp/8/8/8/2N5/5PPP/3r2K1 w - - 0 1', text: 'Lahko vzameš figuro, ki daje šah?', sol: ['c3d1'], ok: 'Skakač vzame trdnjavo zastonj.' },
    { t: 'move', fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5P2/PPPP2PP/RNBQKBNR w KQkq - 1 3', text: 'Dame ne moreš vzeti. Postavi nekaj vmes in jo hkrati napadi.', sol: ['g2g3'], ok: 'Kmet zapre šah in napade damo, ki se mora umakniti.' },
    { t: 'move', fen: '4r1k1/ppp2ppp/8/8/8/2N5/PPPQ1PPP/R3KB1R w KQ - 0 1', text: 'Trdnjava daje šah po liniji e. Zapri linijo in pri tem razvij figuro.', sol: ['f1e2', 'c3e2'], ok: 'Šah je zaprt, naslednja poteza je rokada.' },
    { t: 'quiz', fen: '4k3/8/3N4/8/8/8/8/4R1K1 b - - 0 1', text: 'Dvojni šah: napadata dve figuri hkrati. Kaj edino pomaga?', opts: ['Vzameš eno', 'Postaviš vmes', 'Umakneš kralja'], a: 2, ok: 'Eno figuro bi še ustavil, dveh ne. Zato je dvojni šah tako močan.' }] },
  { id: 'ustavimat', ph: 1, name: 'Ustavi mat v eni potezi', short: 'Šolski mat in mat na zadnji vrsti.', steps: [
    { t: 'info', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', o: 'b', arrows: ['h5f7', 'c4f7'], text: 'Beli grozi mat na f7. Dama in lovec napadata, brani samo kralj.' },
    { t: 'move', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', o: 'b', text: 'Ustavi mat.', sol: ['g7g6', 'd8e7', 'd8f6'], ok: 'Najboljša je g6: zapre pot in napade damo.' },
    { t: 'move', fen: 'r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4', o: 'b', text: 'Dama je šla na f3 in spet grozi isto. Ustavi jo z razvojno potezo.', sol: ['g8f6', 'd8f6', 'd8e7', 'f7f5'], ok: 'Skakač na f6 je najboljši: zapre linijo f in se razvije.' },
    { t: 'move', fen: '3r2k1/5ppp/8/8/8/8/PR3PPP/6K1 w - - 0 1', arrows: ['d8d1'], text: 'Črni grozi trdnjavo na d1 in mat, ker tvoj kralj nima izhoda. Prepreči to.', ev: 1, ok: 'Mata ni več. Najbolj trajna rešitev je kmet h3: kralj dobi okno.', no: 'Trdnjava na d1 bi še vedno dala mat.' },
    { t: 'quiz', fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', text: 'Katera poteza belega dovoli mat v eni?', opts: ['g4', 'e4', 'd4'], a: 0, ok: 'Po g4 pride dama na h4 in je mat. Kmetov f in g na začetku ne premikaj.' }] },
  { id: 'nacela', ph: 1, name: 'Prvih deset potez', short: 'Center, razvoj, rokada. Brez učenja variant.', steps: [
    { t: 'info', fen: 'start', rings: ['d4', 'e4', 'd5', 'e5'], text: 'Tri pravila: <b>1.</b> kmet v center, <b>2.</b> skakači in lovci ven, <b>3.</b> rokada do 10. poteze. Iste figure ne premikaj dvakrat, dama naj počaka.' },
    { t: 'move', fen: 'start', text: 'Prvo pravilo: kmet v center.', sol: ['e2e4', 'd2d4'], ok: 'Kmet zasede center in odpre pot lovcu in dami.' },
    { t: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Drugo pravilo: razvij skakača, ki hkrati napade kmeta e5.', sol: ['g1f3'], ok: 'Razvoj z grožnjo je najboljši razvoj.' },
    { t: 'move', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', text: 'Razvij lovca, da ga usmeriš na šibko polje f7.', sol: ['f1c4'], soft: 1, ok: 'Lovec na c4 gleda na f7, pot za rokado je prosta.' },
    { t: 'move', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5', text: 'Tretje pravilo: kralja na varno.', sol: ['e1g1'], ok: 'Rokada spravi kralja iz centra in zbudi trdnjavo.' },
    { t: 'quiz', fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', o: 'b', text: 'Beli je v 2. potezi pripeljal damo. Zakaj to ni dobro?', opts: ['Dama je zunaj premočna', 'Črni jo napada z razvojem', 'Dama ne sme na h5'], a: 1, ok: 'Vsaka tvoja figura, ki jo napade, pride v igro zastonj, on pa beži z damo.' }] },
  { id: 'pat', ph: 1, name: 'Ne zapravi zmage s patom', short: 'Dobljena partija se lahko v eni potezi spremeni v remi.', steps: [
    { t: 'info', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', text: 'Črni <b>ni</b> v šahu in <b>nima</b> nobene zakonite poteze. To je pat in partija je remi, čeprav ima beli celo damo več.' },
    { t: 'quiz', fen: '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', text: 'In to: mat ali pat?', opts: ['Mat', 'Pat'], a: 0, ok: 'Kralj je v šahu in nima poteze: mat.' },
    { t: 'move', fen: '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', text: 'Matiraj v eni potezi. Pazi: ena od potez z damo je pat.', sol: ['f2f8'], ok: 'Mat. Dama na f7 bi bila pat.' },
    { t: 'move', fen: 'k7/8/1K6/8/8/8/2Q5/8 w - - 0 1', text: 'Še enkrat: mat v eni.', sol: ['c2c8'], ok: 'Mat. Dama na c7 bi bila pat.' },
    { t: 'quiz', fen: '8/8/8/8/8/k7/8/K1q5 w - - 0 1', text: 'Imaš damo več in nasprotnik samo kralja. Kaj preveriš pred vsako potezo?', opts: ['Ali ima njegov kralj še kakšno potezo', 'Ali lahko dam šah', 'Ali je moj kralj v centru'], a: 0, ok: 'Če nima poteze in ni v šahu, si pravkar zapravil zmago.' }] },
  { id: 'stej', ph: 1, name: 'Preštej napadalce in branilce', short: 'Kdaj lahko vzameš branjeno figuro.', steps: [
    { t: 'info', fen: '6k1/pp3ppp/5n2/3p4/8/2N5/PP3PPP/3R2K1 w - - 0 1', arrows: ['c3d5', 'd1d5'], rings: ['d5'], text: 'Preštej, kolikokrat je polje napadeno in kolikokrat branjeno. Če imaš <b>več napadalcev kot on branilcev</b>, lahko vzameš.' },
    { t: 'quiz', fen: '6k1/pp3ppp/5n2/3p4/8/2N5/PP3PPP/3R2K1 w - - 0 1', text: 'Kmet na d5: koliko je napadalcev in koliko branilcev?', opts: ['2 napadalca, 1 branilec', '1 napadalec, 1 branilec', '2 napadalca, 2 branilca'], a: 0, ok: 'Napadata skakač in trdnjava, brani samo skakač.' },
    { t: 'move', fen: '6k1/pp3ppp/5n2/3p4/8/2N5/PP3PPP/3R2K1 w - - 0 1', text: 'Vzemi. Začni z najcenejšo figuro.', sol: ['c3d5'], ok: 'Skakač, skakač, trdnjava: na koncu imaš kmeta več. Če bi začel s trdnjavo, bi izgubil.' },
    { t: 'quiz', fen: '3r2k1/pp3ppp/5n2/3p4/8/2N5/PP3PPP/3R2K1 w - - 0 1', text: 'Zdaj brani še črna trdnjava na d8. Vzameš na d5?', opts: ['Ja', 'Ne'], a: 1, ok: 'Dva proti dva ni dovolj: na koncu bi ti pobral trdnjavo.' }] },
  { id: 'menjaj', ph: 1, name: 'Ko vodiš, menjaj', short: 'Najlažja pot od figure več do zmage.', steps: [
    { t: 'info', fen: 'r3r1k1/ppp2ppp/3q4/8/8/3Q1N2/PP3PPP/R4RK1 w - - 0 1', text: 'Ko imaš figuro več, menjaj <b>figure</b>, ne kmetov. Manj ko je figur, več pomeni tista, ki jo imaš več.' },
    { t: 'move', fen: 'r3r1k1/ppp2ppp/3q4/8/8/3Q1N2/PP3PPP/R4RK1 w - - 0 1', text: 'Vodiš za skakača. Odigraj menjavo dam.', sol: ['d3d6'], soft: 1, ok: 'Brez dam nasprotnik nima več s čim napasti.' },
    { t: 'quiz', fen: 'r3r1k1/ppp2ppp/3q4/8/8/3Q1N2/PP3PPP/R4RK1 w - - 0 1', text: 'In če zaostajaš za figuro?', opts: ['Menjaj kmete, ne figur', 'Menjaj figure, ne kmetov', 'Takoj predaj'], a: 0, ok: 'Z manj kmeti nasprotnik težje dobi, figure pa rabiš za protiigro.' }] },
  { id: 'vilice', ph: 2, name: 'Vilice', short: 'En napad na dve tarči.', steps: [
    { t: 'info', fen: 'r1b1kb1r/pp3ppp/2n1p3/1N1p4/3P4/8/PPP2PPP/R1B1KB1R w KQkq - 0 1', arrows: ['b5c7'], rings: ['a8', 'e8'], text: 'Vilice napadejo dve figuri hkrati. Nasprotnik reši eno, ti vzameš drugo. Najmočnejše so s šahom.' },
    { t: 'move', fen: 'r1b1kb1r/pp3ppp/2n1p3/1N1p4/3P4/8/PPP2PPP/R1B1KB1R w KQkq - 0 1', text: 'Skakač: najdi vilice.', sol: ['b5c7'], ok: 'Kralj se umakne, trdnjava je tvoja.' },
    { t: 'move', fen: '4k3/ppp2ppp/3b1n2/8/3PP3/8/PPP2PPP/RNB1K3 w Q - 0 1', text: 'Tudi kmet zna vilice. Najdi jih.', sol: ['e4e5'], ok: 'Kmet napade lovca in skakača. Enega dobiš.' },
    { t: 'move', fen: 'rnbqkbnr/pppp1p1p/6p1/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3', text: 'Dama: vzemi s šahom in napadi še trdnjavo.', sol: ['h5e5'], ok: 'Šah in hkrati pogled na h8. Trdnjava pade.' }] },
  { id: 'vezava', ph: 2, name: 'Vezava', short: 'Figura, ki se ne sme premakniti.', steps: [
    { t: 'info', fen: '4k3/8/2n5/8/B2P4/8/8/4K3 b - - 0 1', arrows: ['a4e8'], rings: ['c6'], text: 'Lovec na a4 veže skakača na c6: če se premakne, je kralj v šahu. Vezana figura ne brani in ne napada.' },
    { t: 'quiz', fen: '4k3/8/2n5/8/B2P4/8/8/4K3 b - - 0 1', text: 'Ali sme črni skakač vzeti kmeta na d4?', opts: ['Ja', 'Ne'], a: 1, ok: 'Poteza ni zakonita, ker bi odkril svojega kralja.' },
    { t: 'move', fen: '4k3/ppp2ppp/2n5/8/B2P4/8/PPP2PPP/4K3 w - - 0 1', text: 'Vezano figuro napadi še enkrat, najbolje s kmetom.', sol: ['d4d5'], ok: 'Skakač ne more zbežati. Dobil ga boš za kmeta.' },
    { t: 'move', fen: 'rnb1kbnr/ppp1pppp/2q5/8/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4', text: 'Dama in kralj sta na isti diagonali. Priveži damo.', sol: ['f1b5'], ok: 'Dama se ne sme umakniti z diagonale. Tvoja je.' }] },
  { id: 'odkriti', ph: 2, name: 'Odkriti napad', short: 'Ena poteza, dve grožnji.', steps: [
    { t: 'info', fen: 'rnb1kb1r/pp3ppp/4p3/8/3q4/3B4/PP3PPP/RNBQK2R w KQkq - 0 10', rings: ['d3'], arrows: ['d1d4'], text: 'Tvoj lovec stoji med tvojo in njegovo damo. Ko se lovec umakne s šahom, nasprotnik nima časa rešiti dame.' },
    { t: 'move', fen: 'rnb1kb1r/pp3ppp/4p3/8/3q4/3B4/PP3PPP/RNBQK2R w KQkq - 0 10', text: 'Umakni lovca s šahom.', sol: ['d3b5'], ok: 'Po obrambi šaha vzameš damo.' },
    { t: 'move', fen: '4k3/1q3ppp/8/8/4N3/8/PPP2PPP/4R1K1 w - - 0 1', text: 'Trdnjava gleda kralja skozi skakača. Premakni ga tako, da napade še damo.', sol: ['e4d6', 'e4c5'], ok: 'Odkriti šah in napad na damo hkrati.' }] },
  { id: 'zadnja', ph: 2, name: 'Zadnja vrsta', short: 'Kako jo izkoristiš in kako jo zavaruješ.', steps: [
    { t: 'move', fen: '6k1/5ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1', text: 'Kralj stoji za tremi kmeti brez okna. Matiraj.', sol: ['c1c8'], ok: 'Klasičen mat na zadnji vrsti.' },
    { t: 'seq', fen: '2r3k1/5ppp/8/3Q4/8/8/2q2PPP/3R2K1 w - - 0 1', text: 'Zadnjo vrsto brani samo trdnjava. Žrtvuj in matiraj v dveh.', line: ['Qd8+', 'Rxd8', 'Rxd8#'], ok: 'Branilca odvlečeš z žrtvijo dame.' },
    { t: 'quiz', fen: '3r2k1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 1', text: 'Kako se zavaruješ, preden je prepozno?', opts: ['Kmet h3 ali g3', 'Kralj na h1', 'Trdnjava na a1'], a: 0, ok: 'Eno okno za kralja zadošča za celo partijo.' }] },
  { id: 'tocka', ph: 2, name: 'Šibka točka f7', short: 'Kmet, ki ga na začetku brani samo kralj.', steps: [
    { t: 'info', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4', arrows: ['g5f7', 'c4f7'], text: 'Polje f7 (in f2 pri belem) na začetku brani samo kralj. Dva napadalca nanj sta že resna grožnja.' },
    { t: 'move', fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6', text: 'Črni je vzel na d5 s skakačem. Izvleci kralja ven.', sol: ['g5f7'], soft: 1, ok: 'Kralj mora vzeti in stopi v center. To so »ocvrta jetra«.' },
    { t: 'move', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', text: 'Črni je spregledal grožnjo.', sol: ['h5f7'], ok: 'Šolski mat.' }] },
  { id: 'kraljk', ph: 2, name: 'Kralj v končnici', short: 'Ko dam ni več, je kralj napadalna figura.', steps: [
    { t: 'info', fen: '8/5pk1/6p1/8/8/6P1/4KP2/8 w - - 0 1', arrows: ['e2d4'], text: 'V središčnici kralja skrivaš, v končnici ga pelješ v center. Kralj je tam vreden približno štiri točke.' },
    { t: 'move', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', text: 'Kralj stoji pred svojim kmetom. Naredi mu pot.', sol: ['e6d6', 'e6f6'], ok: 'Stopiš vstran in kmet gre mimo.' },
    { t: 'quiz', fen: '8/8/4k3/8/4K3/4P3/8/8 b - - 0 1', text: 'Kralja si stojita nasproti z enim poljem vmes, na potezi je črni. Kdo ima opozicijo?', opts: ['Beli', 'Črni'], a: 0, ok: 'Opozicijo ima tisti, ki <b>ni</b> na potezi. Črni mora popustiti.' }] },
  { id: 'prosti', ph: 2, name: 'Prosti kmet', short: 'Kmet, ki ga nihče več ne ustavi.', steps: [
    { t: 'info', fen: '8/8/8/k7/5P2/8/8/K7 w - - 0 1', rings: ['f8'], text: 'Kmet, pred katerim ni nasprotnikovih kmetov (tudi na sosednjih linijah ne), je prosti kmet. Mora naprej.' },
    { t: 'move', fen: '8/8/8/k7/5P2/8/8/K7 w - - 0 1', text: 'Ali kralj ujame kmeta? Preštej in odigraj.', sol: ['f4f5'], ok: 'Kralj je zunaj kvadrata, kmet pride do dame.' },
    { t: 'seq', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', text: 'Preboj: trije proti trem, kralj je daleč. Žrtvuj, da eden pride skozi.', line: ['b6', 'axb6', 'c6', 'bxc6', 'a6'], ok: 'Daš dva kmeta, tretjega ne ustavi nihče več.' }] },
  { id: 'linije', ph: 2, name: 'Trdnjave na odprte linije', short: 'Kje trdnjava dela in kje samo stoji.', steps: [
    { t: 'info', fen: 'r4rk1/pp3ppp/2n1b3/8/8/2N1B3/PP3PPP/R4RK1 w - - 0 1', arrows: ['f1d1', 'a1d1'], text: 'Linija brez kmetov je odprta. Kdor jo prvi zasede s trdnjavo, vdre v nasprotnikovo polovico.' },
    { t: 'move', fen: 'r4rk1/pp3ppp/2n1b3/8/8/2N1B3/PP3PPP/R4RK1 w - - 0 1', text: 'Postavi trdnjavo na odprto linijo d.', sol: ['a1d1', 'f1d1'], soft: 1, ok: 'Naslednji cilj je 7. vrsta.' },
    { t: 'move', fen: '6k1/pp3pp1/7p/8/8/8/PP3PPP/3R2K1 w - - 0 1', text: 'Vdri na 7. vrsto in napadi kmete.', sol: ['d1d7'], soft: 1, ok: 'Trdnjava napada b7 in f7 ter zapira kralja.' }] },
  { id: 'racunaj', ph: 3, name: 'Kako se računa', short: 'Moja poteza, njegov najboljši odgovor, moja poteza.', steps: [
    { t: 'info', fen: 'r1b3kr/ppp1Bp1p/1b6/n2P4/2p3q1/2Q2N2/P4PPP/RN2R1K1 w - - 1 1', text: 'Računaj samo <b>prisilne</b> poteze: šahe, jemanja, grožnje z matom. Pri vsaki najdi njegov najboljši odgovor. Šele ko vidiš konec, potegni.' },
    { t: 'seq', fen: 'r1b3kr/ppp1Bp1p/1b6/n2P4/2p3q1/2Q2N2/P4PPP/RN2R1K1 w - - 1 1', text: 'Mat v treh. Najprej cela varianta v glavi, potem na šahovnici.', line: ['Qxh8+', 'Kxh8', 'Bf6+', 'Kg8', 'Re8#'], ok: 'Žrtev dame zvabi kralja v kot, lovec in trdnjava končata.' },
    { t: 'quiz', fen: 'r1b3kr/ppp1Bp1p/1b6/n2P4/2p3q1/2Q2N2/P4PPP/RN2R1K1 w - - 1 1', text: 'Našel si dobro potezo. Kaj potem?', opts: ['Takoj jo odigraš', 'Preveriš njegov najboljši odgovor in poiščeš še boljšo', 'Ponudiš remi'], a: 1, ok: 'Prva dobra ideja pogosto ni najboljša.' }] },
  { id: 'najslabsa', ph: 3, name: 'Najslabša figura', short: 'Kaj igraš, ko ni taktike.', steps: [
    { t: 'info', fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ1BPPP/R1B2RK1 w - - 0 10', rings: ['c1', 'a1'], text: 'Brez taktike vprašaj: katera moja figura ne dela nič? Tu sta to lovec na c1 in trdnjava na a1.' },
    { t: 'move', fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ1BPPP/R1B2RK1 w - - 0 10', text: 'Odpri pot lovcu na c1.', sol: ['b2b3', 'e3e4'], soft: 1, ok: 'Lovec pride v igro, za njim pa še trdnjava.' },
    { t: 'quiz', fen: 'r1bq1rk1/pp1nbppp/2p1pn2/3p4/2PP4/2N1PN2/PPQ1BPPP/R1B2RK1 w - - 0 10', text: 'Katero figuro izboljšaš najprej?', opts: ['Najboljšo', 'Najslabšo', 'Tisto pri kralju'], a: 1, ok: 'Ena speča figura pomeni, da igraš z eno manj.' }] },
  { id: 'oporisce', ph: 3, name: 'Oporišče', short: 'Polje, s katerega te kmet ne more več pregnati.', steps: [
    { t: 'info', fen: 'r2q1rk1/pp3ppp/3p1b2/2p1p3/4P3/2N5/PPP2PPP/R2Q1RK1 w - - 0 1', rings: ['d5'], text: 'Polje d5 lahko napadeta samo kmeta na c6 ali e6. Oba sta že šla mimo, zato te od tam nihče več ne prežene. To je oporišče.' },
    { t: 'move', fen: 'r2q1rk1/pp3ppp/3p1b2/2p1p3/4P3/2N5/PPP2PPP/R2Q1RK1 w - - 0 1', text: 'Postavi skakača v oporišče.', sol: ['c3d5'], soft: 1, ok: 'Tak skakač je vreden skoraj toliko kot trdnjava.' },
    { t: 'quiz', fen: '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', text: 'Zakaj je skakač v centru boljši kot na robu?', opts: ['Doseže 8 polj namesto 3 ali 4', 'Je bolj viden', 'Na robu ga ne smeš imeti'], a: 0, ok: 'V kotu doseže samo 2 polji, na robu 3 ali 4, v centru 8.' }] },
  { id: 'grski', ph: 3, name: 'Žrtev na h7', short: 'Klasični napad na rokiranega kralja.', steps: [
    { t: 'info', fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 6 7', arrows: ['d3h7', 'f3g5', 'd1h5'], text: 'Pogoji: lovec gleda na h7, skakač lahko skoči na g5, dama na h5, črni pa nima skakača na f6. Takrat je žrtev pravilna.' },
    { t: 'seq', fen: 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 6 7', text: 'Izpelji napad.', line: ['Bxh7+', 'Kxh7', 'Ng5+', 'Kg8', 'Qh5'], ok: 'Grozi mat na h7 in črni ga ne ustavi brez velikih izgub.' }] },
  { id: 'izoliran', ph: 4, name: 'Izolirani kmet', short: 'Slabost v končnici, moč v središčnici.', steps: [
    { t: 'info', fen: 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 10', rings: ['d4', 'd5'], text: 'Kmet na d4 nima soseda na c ali e. Kdor ga ima, igra na napad. Kdor igra proti njemu, blokira polje d5 in menja lahke figure.' },
    { t: 'quiz', fen: 'r1bq1rk1/pp2bppp/2n1pn2/8/3P4/2N2N2/PP2BPPP/R1BQ1RK1 b - - 0 10', o: 'b', text: 'Igraš črne proti izoliranemu kmetu. Katera figura najbolje blokira d5?', opts: ['Skakač', 'Dama', 'Trdnjava'], a: 0, ok: 'Skakač na d5 stoji pred kmetom in ga nihče ne prežene.' }] },
];
export const lessonById = id => LESSONS.find(l => l.id === id) || null;
