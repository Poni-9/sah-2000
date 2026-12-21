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
