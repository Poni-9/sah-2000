// Maia: mreža, naučena na partijah pravih igralcev (CSSLab, GPL-3.0). Vrne, kako verjetno bi človek z danim ratingom odigral vsako zakonito potezo.
let X = null, nets = {}, cur = 0, ready = null;
const base = new URL('../../', self.location.href);
async function boot() {
  const buf = await (await fetch(new URL('vendor/maia.wasm', base))).arrayBuffer();
  X = (await WebAssembly.instantiate(buf, {})).instance.exports;
}
async function net(r) {
  if (!nets[r]) nets[r] = fetch(new URL(`data/maia-${r}.bin`, base)).then(q => { if (!q.ok) throw new Error('mreža ' + q.status); return q.arrayBuffer(); }).then(unpack).catch(e => { delete nets[r]; throw e; });
  const W = await nets[r]; if (cur !== r) { new Float32Array(X.memory.buffer, X.weights(), W.length).set(W); cur = r; }
}
// 8-bitne uteži razpakira v obliko, ki jo pričakuje maia.wasm
function unpack(ab) {
  const dv = new DataView(ab), nf = dv.getUint32(4, true), ni = dv.getUint32(8, true), F = new Float32Array(ab.slice(12, 12 + nf * 4)), I = new Int8Array(ab, 12 + nf * 4, ni), W = new Float32Array(600832);
  let fp = 0, ip = 0, wp = 0; const cv = (o, i) => { const s = fp, b = fp + o, n = i * 9; fp += 2 * o; for (let q = 0; q < o; q++) { const k = F[s + q]; for (let j = 0; j < n; j++) W[wp++] = I[ip++] * k; } for (let q = 0; q < o; q++) W[wp++] = F[b + q]; };
  cv(64, 112); for (let k = 0; k < 6; k++) { cv(64, 64); cv(64, 64); W.set(F.subarray(fp, fp + 1672), wp); fp += 1672; wp += 1672; } cv(64, 64); cv(80, 64); return W;
}
const PI = 'PNBRQK', KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
function encode(fens) {
  const x = new Float32Array(X.memory.buffer, X.input(), 112 * 64); x.fill(0);
  const f0 = fens[0].split(' '), us = f0[1], black = us === 'b', keyOf = f => f.split(' ').slice(0, 2).join(' ');
  for (let i = 0; i < 8; i++) {
    const f = fens[Math.min(i, fens.length - 1)]; let r = 7, c = 0;
    for (const ch of f.split(' ')[0]) {
      if (ch === '/') { r--; c = 0; } else if (ch >= '1' && ch <= '8') c += +ch;
      else { const up = ch.toUpperCase(), white = ch === up, mine = white !== black; x[(i * 13 + (mine ? 0 : 6) + PI.indexOf(up)) * 64 + (black ? 7 - r : r) * 8 + c] = 1; c++; }
    }
    if (i < fens.length && fens.slice(i + 1).some(g => keyOf(g) === keyOf(f))) x.fill(1, (i * 13 + 12) * 64, (i * 13 + 13) * 64);
  }
  const cs = f0[2], on = (k, v) => { if (v) x.fill(v, (104 + k) * 64, (105 + k) * 64); };
  on(0, cs.includes(black ? 'q' : 'Q')); on(1, cs.includes(black ? 'k' : 'K')); on(2, cs.includes(black ? 'Q' : 'q')); on(3, cs.includes(black ? 'K' : 'k')); on(4, black); on(5, +f0[4] || 0); on(7, 1);
}
function slot(u, black, castle) {
  if (castle) u = u.slice(0, 2) + (u[2] === 'g' ? 'h' : 'a') + u[3]; // mreža rokado vidi kot »kralj vzame trdnjavo«
  const fx = u.charCodeAt(0) - 97, fy = black ? 8 - +u[1] : +u[1] - 1, dx = u.charCodeAt(2) - 97 - fx, dy = (black ? 8 - +u[3] : +u[3] - 1) - fy, p = u[4]; let k;
  if (p && p !== 'n') k = 64 + (dx + 1) * 3 + 'rbq'.indexOf(p);
  else if (dx && dy && Math.abs(dx) !== Math.abs(dy)) k = 56 + KN.findIndex(q => q[0] === dx && q[1] === dy);
  else { const d = Math.max(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy); k = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]].findIndex(q => q[0] === sx && q[1] === sy) * 7 + d - 1; }
  return k * 64 + fy * 8 + fx;
}
self.onmessage = async e => {
  const { id, r, fens, moves, castles } = e.data;
  try {
    if (!ready) ready = boot(); await ready; await net(r); encode(fens); X.run();
    const o = new Float32Array(X.memory.buffer, X.output(), 5120), black = fens[0].split(' ')[1] === 'b', v = moves.map((m, i) => o[slot(m, black, castles[i])]);
    self.postMessage({ id, v });
  } catch (err) { ready = X ? ready : null; self.postMessage({ id, err: String(err && err.message || err) }); }
};
