import * as P from './plan.js';
let n = 0;
for (const ph of [1,2,3,4,5]) for (const m of [10,20,30,45,60,90]) for (const k of [0,1,2,5]) for (let d = 0; d < 120; d++) {
  const iso = new Date(P.parseIso(P.EPOCH) + d*86400000).toISOString().slice(0,10);
  const day = P.buildDay(iso, ph, m, { platform: d%2?'lichess':'chesscom', weakThemes: d%3?['pin']:[] }, k);
  if (!day.blocks.length || day.minutes !== m) throw new Error(`minute ${iso} f${ph} m${m}: ${day.minutes}`);
  for (const b of day.blocks) { if (!b.title || !b.text || !b.how || b.min <= 0) throw new Error('prazen blok ' + JSON.stringify(b)); for (const l of b.links) if (!/^https:\/\//.test(l[0]) || !l[1]) throw new Error('slab link'); }
  n++;
}
for (const ph of [1,2,3,4,5]) { for (const k of [...P.PHASE_THEMES[ph], ...P.CALC_THEMES[ph], ...P.ENDGAMES[ph].map(e=>e[2])]) if (!P.THEMES[k]) throw new Error('manjka tema ' + k); }
console.log('ok', n, P.phaseFor(1500,'lichess').id, P.phaseFor(650,'chesscom').id, P.buildDay('2026-12-21',1,20,{}).title, '|', P.isoInLjubljana());

{ // ponavljanje napak in tempo ratinga
  const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ': ' + JSON.stringify(a)); };
  let m = { id: 'x' }; if (!P.mistakeDue(m, '2026-12-21')) throw new Error('nova napaka mora biti na vrsti');
  m = P.mistakeAnswered(m, true, '2026-12-21'); eq([m.lvl, m.due], [1, '2026-12-22'], 'prva pravilna → jutri');
  m = P.mistakeAnswered(m, true, '2026-12-22'); eq([m.lvl, m.due], [2, '2026-12-25'], 'druga → čez 3 dni');
  m = P.mistakeAnswered(m, false, '2026-12-25'); eq([m.lvl, m.due, m.tries, m.ok], [0, '2026-12-26', 3, 2], 'napačno → nazaj na jutri');
  eq(P.dueMistakes([{ id: 'a', due: '2026-12-30' }, { id: 'b', due: '2026-12-20' }, { id: 'c' }], '2026-12-21').map(x => x.id), ['c', 'b'], 'na vrsti');
  eq(P.ratingPace([], '2026-12-21'), { n: 0 }, 'brez podatkov');
  const p1 = P.ratingPace([{ iso: '2026-12-21', r: 800 }, { iso: '2027-01-05', r: 830 }], '2027-01-05'); if (p1.perMonth != null || p1.change !== 30) throw new Error('pod 28 dni ni tempa');
  const p2 = P.ratingPace([{ iso: '2026-12-21', r: 800 }, { iso: '2027-02-19', r: 900 }], '2027-02-19'); eq([p2.perMonth, p2.months, p2.eta, p2.change30 == null], [50, 22, '2028-12', true], 'tempo 50 na mesec');
  const p3 = P.ratingPace([{ iso: '2026-12-21', r: 900 }, { iso: '2027-02-19', r: 880 }], '2027-02-19'); if (p3.months != null || p3.perMonth >= 0) throw new Error('padec: brez napovedi');
  console.log('ok ponavljanje in tempo');
}

{ const { coachReport } = await import('./coach.js');
  const r = coachReport({ puzzles: 81, wins: 53, pct: 65, before: 1500, after: 1065, medianSec: 22, activeMin: 30, themes: [{ key: 'fork', n: 40, pct: 60 }, { key: 'pin', n: 10, pct: 90 }], gamesToday: 0, games7: 0, prev: null, planMin: 45 });
  if (r.grade !== 'bad' || !r.next || !/fork/.test(r.next.url) || r.improve.length < 3 || r.improve.length > 4 || !r.means.some(x => /začetna vrednost/.test(x))) throw new Error('trener: slabo poročilo ' + JSON.stringify(r));
  const e = coachReport({ puzzles: 0, wins: 0, pct: null, gamesToday: 0, games7: null, themes: [] });
  if (e.grade !== 'none' || !e.improve.length) throw new Error('trener: prazen dan');
  const g = coachReport({ puzzles: 20, wins: 17, pct: 85, before: 1100, after: 1120, medianSec: 60, activeMin: 20, themes: [], gamesToday: 1, games7: 3, prev: { puzzles: 30, pct: 70 }, planMin: 45 });
  if (g.grade !== 'good' || g.improve.length) throw new Error('trener: dober dan ' + JSON.stringify(g));
  console.log('ok trener'); }
