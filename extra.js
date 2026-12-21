// Dodatki: načelo dneva, ocene in statistike partij (čiste funkcije, brez dostopa do strani).
export const TIPS = [
  'Pred vsako potezo preglej vse šahe, vsa jemanja in vse grožnje, svoje in nasprotnikove.',
  'Ko nasprotnik potegne, se najprej vprašaj: kaj ta poteza grozi?',
  'V otvoritvi vsako figuro premakni enkrat, preden katero premakneš drugič.',
  'Rokiraj do 10. poteze, razen če imaš konkreten razlog, da ne.',
  'Nebranjene figure so tarče: pred potezo preštej, katere tvoje figure nihče ne brani.',
  'Ko imaš materialno prednost, menjaj figure, ne kmetov.',
  'Ko si materialno slabši, menjaj kmete, ne figur.',
  'Trdnjave sodijo na odprte linije in na sedmo vrsto.',
  'Skakač na robu deske nadzira pol manj polj kot v centru.',
  'Ne napadaj, dokler niso razvite vse lahke figure.',
  'V končnici je kralj napadalna figura: pelji ga v center.',
  'Prosti kmet mora naprej, trdnjava sodi za njega.',
  'Če vidiš dobro potezo, poišči še boljšo. Prve ideje ne igraj takoj.',
  'Po nasprotnikovi napaki si vzemi čas: tam se partije odločajo.',
  'Ne jemlji kmeta na b2 ali b7 z damo, če nisi izračunal do konca.',
  'Dama naj ne hodi ven prezgodaj: nasprotnik se razvija z napadi nanjo.',
  'Vezana figura ne brani ničesar. Napadi tisto, kar naj bi branila.',
  'Preden vzameš, preštej napadalce in branilce na tistem polju.',
  'Slabo postavljeno figuro najprej izboljšaj, šele potem išči napad.',
  'Lovski par je v odprtih pozicijah vreden približno pol kmeta več.',
  'Ne premikaj kmetov pred svojim rokiranim kraljem brez nuje.',
  'Ko si v časovni stiski, igraj varne poteze, ne najboljših.',
  'Šah ni cilj. Daj ga samo, če nekaj izboljša.',
  'Izgubljeno pozicijo zakompliciraj, dobljeno poenostavi.',
  'Vsako partijo po koncu preglej: brez tega ponavljaš iste napake.',
  'V otvoritvi se bori za center s kmeti e in d.',
  'Kjer imaš več prostora, tam napadaj.',
  'Izolirani kmet je slabost v končnici in moč v središčnici.',
  'Dve trdnjavi na sedmi vrsti sta običajno vredni več kot dama.',
  'Po porazu naredi 10 minut premora. Druga partija v jezi je skoraj vedno slabša.',
];
export const tipFor = iso => TIPS[Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000) % TIPS.length];
// Groba ocena, kot kateri rating si igral, samo iz natančnosti. Ni meritev.
export function estRating(acc) {
  if (acc == null) return null;
  const pts = [[33, 100], [47, 150], [57, 450], [65, 750], [72, 1100], [78, 1400], [84, 1700], [90, 2100], [96, 2600]];
  if (acc <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) if (acc <= pts[k][0]) { const [a0, r0] = pts[k - 1], [a1, r1] = pts[k]; return Math.round((r0 + (r1 - r0) * (acc - a0) / (a1 - a0)) / 50) * 50; }
  return 2600;
}
export function keyMoments(moves, n = 3) {
  return moves.map((m, i) => ({ i, n: m.n, c: m.c, san: m.san, loss: m.loss || 0, cls: m.cls })).filter(m => m.cls !== 'book' && m.loss >= 8).sort((a, b) => b.loss - a.loss).slice(0, n).sort((a, b) => a.i - b.i);
}
const GOOD = ['book', 'best', 'great', 'good', 'brill'];
export function gameExtras(moves, color) {
  const mine = moves.filter(m => m.c === color), timed = mine.filter(m => m.t != null);
  const longest = timed.slice().sort((a, b) => b.t - a.t)[0];
  let run = 0, goodRun = 0; for (const m of mine) { run = GOOD.includes(m.cls) ? run + 1 : 0; if (run > goodRun) goodRun = run; }
  const best = moves.map((m, i) => ({ m, i })).filter(x => x.m.c === color && ['brill', 'great'].includes(x.m.cls)).pop() || null;
  return { avgT: timed.length ? Math.round(timed.reduce((s, m) => s + m.t, 0) / timed.length) : null, longest: longest ? { n: longest.n, san: longest.san, t: Math.round(longest.t) } : null, goodRun, bookN: mine.filter(m => m.cls === 'book').length, best: best ? { n: best.m.n, san: best.m.san, i: best.i } : null };
}
export const formDots = games => games.slice(0, 10).reverse().map(g => `<i class="fd ${g.result}" title="${g.result === 'win' ? 'zmaga' : g.result === 'loss' ? 'poraz' : 'remi'}"></i>`).join('');
// Performance rating: povprečje nasprotnikov + 400 * (zmage - porazi) / partije.
export function perf(games) {
  const r = games.filter(g => g.oppRating); if (r.length < 3) return null;
  const avg = r.reduce((s, g) => s + g.oppRating, 0) / r.length, w = r.filter(g => g.result === 'win').length, l = r.filter(g => g.result === 'loss').length;
  return { avg: Math.round(avg), perf: Math.round(avg + 400 * (w - l) / r.length), n: r.length };
}
export const pct = (a, n) => (n ? Math.round(100 * a / n) : 0);
export const score = games => (games.length ? Math.round(100 * games.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0) / games.length) : null);
export const csv = hist => 'datum,rating\n' + hist.map(h => `${h.iso},${h.r}`).join('\n');
export function cleanPgnMoves(pgn) { return pgn.replace(/\{[^}]*\}/g, '').split('\n').filter(l => !l.startsWith('[')).join(' ').replace(/\d+\.\.\./g, '').replace(/\s+/g, ' ').trim(); }
