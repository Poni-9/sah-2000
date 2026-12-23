// Triki (razvrščeni po pogostosti) in osnovne postavitve. Vsako linijo najprej pogledaš, potem odigraš z vodenjem, nato iz glave.
import { TRICKS, TRICK_GAMES, CHANCE, riskOf, chanceOf } from './tricks.js';
import { START, line as playLine } from '../core/chessx.js';
import { addDays } from '../core/util.js';
export { TRICKS, TRICK_GAMES, CHANCE, riskOf, chanceOf };
// [id, ime, barva, kaj je to, poteze (SAN), razlage za TVOJE poteze po vrsti]
export const LINES = [
  ['scholarDef', 'Obramba pred šolskim matom', 'b', 'Ko beli zgodaj pripelje damo in lovca na f7, se braniš mirno in pri tem razvijaš figure.', 'e4 e5 Bc4 Nc6 Qh5 g6 Qf3 Nf6 Ne2 Bg7',
    ['Kmet v center.', 'Razviješ skakača in braniš kmeta e5.', 'Zapreš dami pot do f7 in jo napadeš. To je edina dobra poteza.', 'Spet braniš f7 in razviješ skakača. Beli je z damo izgubil čas.', 'Lovec na dolgo diagonalo, naslednja poteza je rokada.']],
  ['italian', 'Italijanska postavitev', 'w', 'Tvoja glavna otvoritev z belimi: hiter razvoj, rokada, trden center.', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1',
    ['Kmet v center.', 'Skakač napade kmeta e5 in se razvije.', 'Lovec na najboljšo diagonalo, cilja f7.', 'Pripraviš d4 in vzameš polje b4 in d4 črnim figuram.', 'Braniš kmeta e4, lovec c1 dobi pot.', 'Kralj na varno, trdnjava v igro.', 'Trdnjava za kmeta e. Razvoj je končan, zdaj Nbd2 in načrt.']],
  ['friedDef', 'Obramba proti skakaču na g5', 'b', 'Proti napadu na f7 ne jemlješ na d5 s skakačem. Skakača umakneš na a5 in napadeš lovca.', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6',
    ['Kmet v center.', 'Razvoj in obramba e5.', 'Razvoj in napad na e4.', 'Edina dobra obramba f7: zapreš diagonalo lovcu.', 'Ne Nxd5. Skakač napade lovca, ki mora stran.', 'Zapreš šah in napadeš lovca.', 'Vzameš nazaj. Dal si kmeta, imaš pa razvoj in pobudo.']],
  ['london', 'Londonski sistem', 'w', 'Postavitev, ki jo igraš skoraj proti vsemu. Malo teorije, trdna pozicija.', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2',
    ['Kmet v center.', 'Lovec ven, preden zapreš diagonalo s kmetom e3.', 'Podpreš d4 in odpreš pot drugemu lovcu.', 'Razvoj, nadzor nad e5.', 'Trikotnik kmetov c3, d4, e3 drži center.', 'Skakač na d2, da ne zapre kmeta c. Naslednje Bd3 in rokada.']],
  ['qgd', 'Črni proti kmetu na d4', 'b', 'Trdna postavitev proti damskemu gambitu: center držiš s kmeti, razviješ figure, rokiraš.', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O',
    ['Kmet v center.', 'Podpreš d5. Kmeta c4 ne jemlji.', 'Razvoj in obramba d5.', 'Odvežeš skakača in pripraviš rokado.', 'Kralj na varno. Kasneje c5 ali Nbd7.']],
];
export const CLEAN_NEED = 3;
// Vrstni red učenja: postavitve so vpletene med trike, dokler jih ne zmanjka.
export const ORDER = (() => { const a = LINES.slice(), b = TRICKS.slice(), out = []; while (a.length || b.length) { if (b.length) out.push(b.shift()); if (a.length) out.push(a.shift()); } return out; })();
export const byId = id => ORDER.find(l => l[0] === id) || null;
const STEPS = [1, 3, 7, 21, 60];
export const lineDue = (p, iso) => !!(p && p.due && p.due <= iso);
// Čista ponovitev šteje enkrat na dan; potem linija pride spet čez 1, 3, 7, 21 in 60 dni. Napaka jo vrne na jutri.
export function record(p, clean, iso) {
  p = p || { clean: 0, n: 0 }; p.n = (p.n || 0) + 1; p.clean = p.clean || 0;
  if (clean) { if (p.day === iso) return { p, counted: false }; p.clean++; p.day = iso; p.lvl = Math.min(STEPS.length, (p.lvl ?? 0) + 1); p.due = addDays(iso, STEPS[p.lvl - 1]); return { p, counted: true }; }
  if (p.clean && p.day !== iso) { p.lvl = Math.max(0, (p.lvl || 1) - 1); p.due = addDays(iso, 1); } return { p, counted: false };
}
export const dueLines = (prog, iso) => ORDER.filter(l => lineDue(prog[l[0]], iso));
export const nextLine = (prog, iso) => ORDER.find(l => lineDue(prog[l[0]], iso)) || ORDER.find(l => !prog[l[0]]?.clean) || null;
export const learned = (prog, l) => (prog[l[0]]?.clean || 0) >= CLEAN_NEED;
export const lineMoves = l => playLine(START, l[4].split(' '));
/** »Prepoznaj past«: pozicija takoj po nasprotnikovi napaki; rešitev so največ tri tvoje poteze. */
export function quizItem(l) { const st = lineMoves(l), at = l[6].at, sol = st.slice(at + 1, at + 6).map(m => m.uci); if (sol.length % 2 === 0) sol.pop(); return { id: 'ol:' + l[0], rating: 0, theme: '', fen: st[at].fen, last: st[at].last.join(''), sol }; }
