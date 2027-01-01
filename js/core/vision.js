// Slika šahovnice → pozicija. Iskanje in ravnanje šahovnice je preneseno iz aplikacije Šahtrener, figure bere majhna nevronska mreža (eye.js). Vse teče v brskalniku, slika ne gre nikamor:
//  1) poišče šahovnico (posnetek zaslona po barvah polj, fotografijo po robovih) in jo poravna, 2) mreža za vsako polje pove, kaj je na njem,
//  3) stran po oznaki v kotu ali po kmetih, 4) kdo je na potezi po označeni zadnji potezi.
// Če to ne uspe in je v nastavitvah Gemini ključ, sliko prebere Gemini. Poteze nikoli ne izbira prepoznava, ampak Stockfish.
import { gemini } from './net.js';
import { look, KINDS } from './eye.js';

// barve polj (svetlo, temno, označeno svetlo, označeno temno): chess.com zelena, Lichess rjava, chess.com rjava, modra, siva in šahovnice te aplikacije
const CV_PALETTES = [[[238,238,210],[118,150,85],[247,248,131],[187,203,70]], [[240,217,181],[181,136,99],[205,210,106],[170,162,58]], [[240,217,181],[184,135,98],[247,236,116],[218,196,49]], [[222,227,230],[140,162,173],[195,216,135],[146,177,102]], [[234,233,210],[75,115,153],[246,246,105],[185,202,67]], [[240,220,184],[178,132,94]], [[230,235,240],[114,149,181]], [[220,222,225],[138,145,153]], [[141,147,163],[81,90,112]], [[175,188,204],[91,113,134]], [[232,235,239],[125,135,150]], [[141,147,163],[81,90,112]]];
function cvHexToBits(hex, n) {
  const bits = new Uint8Array(n * n);
  let k = 0;
  for (const ch of hex) {
    const v = parseInt(ch, 16);
    for (let b = 3; b >= 0; b--) bits[k++] = (v >> b) & 1;
  }
  return bits;
}
function cvDist(r, g, b, c) { return Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]); }
function cvNear(r, g, b, list, t) {
  for (const c of list) {
    if (cvDist(r, g, b, c) < t) return true;
    if (cvDist(r, g, b, [c[0] * 0.855, c[1] * 0.855, c[2] * 0.855]) < t) return true;
  }
  return false;
}
/** Najdaljši strnjen pas; premosti reže do treh točk (zmehčani robovi polj). */
function cvLongestRun(flags) {
  let best = [-1, -1], start = -1, last = -9;
  for (let i = 0; i < flags.length; i++) { if (!flags[i]) continue; if (i - last > 4) start = i; last = i; if (i - start > best[1] - best[0]) best = [start, i]; }
  return best;
}
function cvDetectBoards(d, W, H) { const o = []; for (const pal of CV_PALETTES) for (const q of [pal, pal.filter((_, i) => i % 2)]) { for (const min of q === pal ? [0.2, 0.1] : [0.1, 0.045]) { const b = cvDetectWith(d, W, H, q, min); if (b && !o.some(x => Math.abs(x.x0 - b.x0) + Math.abs(x.y0 - b.y0) + Math.abs(x.S - b.S) * 8 < 4)) o.push(b); } } return o; } // tudi samo po temnih poljih: svetla so lahko enake barve kot ozadje strani
function cvDetectWith(d, W, H, pal, min = 0.1) {
  const isB = (x, y) => { const i = (y * W + x) * 4; return cvNear(d[i], d[i+1], d[i+2], pal, 30); };
  const rowFlag = new Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0, t = 0;
    for (let x = 0; x < W; x += 2) { t++; if (isB(x, y)) n++; }
    rowFlag[y] = n / t > min;
  }
  const [y0, y1] = cvLongestRun(rowFlag);
  if (y0 < 0) return null;
  const colFlag = new Array(W);
  for (let x = 0; x < W; x++) {
    let n = 0, t = 0;
    for (let y = y0; y <= y1; y += 2) { t++; if (isB(x, y)) n++; }
    colFlag[x] = n / t > (min < 0.1 ? 0.12 : 0.2);
  }
  const [x0, x1] = cvLongestRun(colFlag);
  if (x0 < 0) return null;
  const h = y1 - y0 + 1, w = x1 - x0 + 1;
  if (Math.min(w, h) < 160 || Math.abs(w - h) / Math.max(w, h) > 0.05) return null;
  const size = Math.min(w, h);
  return { x0, y0, S: size / 8 };
}
function cvMedian(arr) { const a = Float32Array.from(arr).sort(); return a[a.length >> 1]; }
function cvBandBg(px, w, h, sides) {
  const ch = [[], [], []];
  const add = (x, y) => { const j = (y * w + x) * 3; ch[0].push(px[j]); ch[1].push(px[j+1]); ch[2].push(px[j+2]); };
  for (let y of [2, 3, 4, h - 5, h - 4, h - 3]) for (let x = 0; x < w; x++) add(x, y);
  if (sides) for (let x of [2, 3, 4, w - 5, w - 4, w - 3]) for (let y = 0; y < h; y++) add(x, y);
  return ch.map(cvMedian);
}
function cvNormalize(m, w, h, n) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const out = new Uint8Array(n * n);
  if (x1 < 0) return out;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.max(bw, bh);
  const oy = Math.floor((s - bh) / 2), ox = Math.floor((s - bw) / 2);
  const at = (yy, xx) => { const sy = yy - oy, sx = xx - ox; return (sy >= 0 && sy < bh && sx >= 0 && sx < bw && m[(y0 + sy) * w + x0 + sx]) ? 1 : 0; };
  for (let i = 0; i < n; i++) {
    const ya = Math.floor(i * s / n), yb = Math.max(ya + 1, Math.floor((i + 1) * s / n));
    for (let j = 0; j < n; j++) {
      const xa = Math.floor(j * s / n), xb = Math.max(xa + 1, Math.floor((j + 1) * s / n));
      let sum = 0, cnt = 0;
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) { sum += at(yy, xx); cnt++; }
      out[i * n + j] = sum / cnt >= 0.5 ? 1 : 0;
    }
  }
  return out;
}
function cvIou(a, b) {
  let inter = 0, uni = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] && b[i]) inter++; if (a[i] || b[i]) uni++; }
  return uni ? inter / uni : 0;
}
function cvGlyph(px, w, h) {
  const bg = cvBandBg(px, w, h, false);
  const zh = Math.floor(h * 0.27), zw = Math.floor(w * 0.22);
  const m = new Uint8Array(zw * zh);
  for (let y = 0; y < zh; y++) for (let x = 0; x < zw; x++) {
    const j = (y * w + x) * 3;
    m[y * zw + x] = cvDist(px[j], px[j+1], px[j+2], bg) > 60 ? 1 : 0;
  }
  return cvNormalize(m, zw, zh, 16);
}
function cvHsvMask(d, W, H, mode) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = d[i*4] / 255, g = d[i*4+1] / 255, b = d[i*4+2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn + 1e-9;
    let h;
    if (mx === r) h = (((g - b) / dd) % 6 + 6) % 6; else if (mx === g) h = (b - r) / dd + 2; else h = (r - g) / dd + 4;
    h *= 60;
    const sat = mx > 0 ? dd / (mx + 1e-9) : 0;
    if (mode === 0) m[i] = mx > 0.3 ? 1 : 0;        // svetla polja proti temnemu okvirju
    else if (mode === 1) m[i] = mx > 0.45 ? 1 : 0;
    else if (mode === 3) m[i] = h > 8 && h < 62 && sat > 0.1 && mx > 0.32 ? 1 : 0;              // rjave šahovnice
    else if (mode === 4) m[i] = (h > 180 && h < 260 && sat > 0.12 && mx > 0.3) || (sat < 0.2 && mx > 0.55) ? 1 : 0;   // modre in sive
    else {                                           // po barvi: zelena / svetla / rumena polja
      const green = h > 75 && h < 150 && sat > 0.15 && mx > 0.25;
      const light = sat < 0.2 && mx > 0.55;
      const yel = h > 45 && h <= 75 && sat > 0.3 && mx > 0.55;
      m[i] = (green || light || yel) ? 1 : 0;
    }
  }
  return m;
}
function cvMorph(m, W, H, dilate) {
  const o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (dilate) o[i] = m[i] || (x > 0 && m[i-1]) || (x < W-1 && m[i+1]) || (y > 0 && m[i-W]) || (y < H-1 && m[i+W]) ? 1 : 0;
    else o[i] = m[i] && (x === 0 || m[i-1]) && (x === W-1 || m[i+1]) && (y === 0 || m[i-W]) && (y === H-1 || m[i+W]) ? 1 : 0;
  }
  return o;
}
function cvMorphN(m, W, H, dilate, n) { for (let k = 0; k < n; k++) m = cvMorph(m, W, H, dilate); return m; }
function cvDetectQuads(d, W, H, mode) {
  let m = cvHsvMask(d, W, H, mode);
  m = cvMorphN(m, W, H, true, 3); m = cvMorphN(m, W, H, false, 3);   // zapiranje rež med polji
  m = cvMorphN(m, W, H, false, 2); m = cvMorphN(m, W, H, true, 2);   // odstrani drobne madeže
  // komponenta, ki pokriva sredino slike in je največja
  const lab = new Int32Array(W * H), q = new Int32Array(W * H);
  const sizes = [0];
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || lab[i]) continue;
    n++; let qh = 0, qt = 0, cnt = 0; lab[i] = n; q[qt++] = i;
    while (qh < qt) {
      const p = q[qh++], x = p % W; cnt++;
      if (x > 0 && m[p-1] && !lab[p-1]) { lab[p-1] = n; q[qt++] = p-1; }
      if (x < W-1 && m[p+1] && !lab[p+1]) { lab[p+1] = n; q[qt++] = p+1; }
      if (p >= W && m[p-W] && !lab[p-W]) { lab[p-W] = n; q[qt++] = p-W; }
      if (p < W*(H-1) && m[p+W] && !lab[p+W]) { lab[p+W] = n; q[qt++] = p+W; }
    }
    sizes.push(cnt);
  }
  // za vsako dovolj veliko liso poišči vogale; obdrži tiste, ki so skoraj kvadrat in dobro zapolnjene
  const big = sizes.map((k, l) => [k, l]).filter(([k, l]) => l && k > W * H * 0.035).sort((a, b) => b[0] - a[0]).slice(0, 4), out = [], at = new Map(big.map(([, l]) => [l, [Infinity, -Infinity, -Infinity, -Infinity, 0, 0, 0, 0]]));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = at.get(lab[y * W + x]); if (!v) continue; if (x + y < v[0]) { v[0] = x + y; v[4] = [x, y]; } if (x - y > v[1]) { v[1] = x - y; v[5] = [x, y]; } if (x + y > v[2]) { v[2] = x + y; v[6] = [x, y]; } if (y - x > v[3]) { v[3] = y - x; v[7] = [x, y]; } }
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const [k, l] of big) { const Q = at.get(l).slice(4), side = Q.map((a, i) => len(a, Q[(i + 1) % 4])); let A = 0; Q.forEach((a, i) => { const b = Q[(i + 1) % 4]; A += a[0] * b[1] - b[0] * a[1]; }); if (Math.min(...side) < 0.55 * Math.max(...side) || Math.min(...side) < 110 || k < 0.45 * Math.abs(A) / 2) continue; out.push(Q); }
  return out;
}
function cvQuadQuality(d, W, H, quad) {
  const n = 12, N = 96, wd = cvWarp(d, W, H, quad, N);
  const v = [[], []]; let ringStd = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const vals = [];
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      if (!(x === 1 || y === 1 || x === n - 2 || y === n - 2)) continue;
      const i = ((r*n + y) * N + c*n + x) * 4;
      vals.push((wd[i] + wd[i+1] + wd[i+2]) / 3);
    }
    const med = cvMedian(vals);
    let sd = 0; for (const t of vals) sd += Math.abs(t - med); ringStd += sd / vals.length;
    v[(r + c) % 2].push(med);
  }
  const m0 = cvMedian(v[0]), m1 = cvMedian(v[1]);
  const mad = (a, m) => cvMedian(a.map(t => Math.abs(t - m)));
  const q = Math.abs(m0 - m1) - (mad(v[0], m0) + mad(v[1], m1)) - ringStd / 64, t = Math.abs(m0 - m1) * 0.35, hit = v[0].filter(x => Math.abs(x - m0) < t).length + v[1].filter(x => Math.abs(x - m1) < t).length;
  return q > 0 ? q * (hit / 64) ** 2 : q; // polja zunaj šahovnice (zamik za vrsto) znižajo oceno
}
function cvRefineQuad(d, W, H, quad) {
  let q = quad.map(p => p.slice()), best = cvQuadQuality(d, W, H, q);
  for (const step of [10, 5, 2]) {
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 4; i++) for (let a = 0; a < 2; a++) for (const dir of [-1, 1]) {
      const t = q.map(p => p.slice()); t[i][a] += dir * step;
      const sc = cvQuadQuality(d, W, H, t);
      if (sc > best + 0.05) { best = sc; q = t; }
    }
  }
  return { quad: q, quality: best };
}
function cvSolve(A, bvec) {   // Gauss
  const n = bvec.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    [A[i], A[p]] = [A[p], A[i]]; [bvec[i], bvec[p]] = [bvec[p], bvec[i]];
    for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; bvec[k] -= f * bvec[i]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let sm = bvec[i]; for (let j = i + 1; j < n; j++) sm -= A[i][j] * x[j]; x[i] = sm / A[i][i]; }
  return x;
}
function cvHomography(src, dst) {   // preslika src -> dst
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u*x, -u*y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v*x, -v*y]); b.push(v);
  }
  const h = cvSolve(A, b); h.push(1); return h;
}
function cvWarp(d, W, H, quad, N) {
  const h = cvHomography([[0,0],[N,0],[N,N],[0,N]], quad);
  const out = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X0 = x + 0.5, Y0 = y + 0.5, w = h[6]*X0 + h[7]*Y0 + 1;
    let X = (h[0]*X0 + h[1]*Y0 + h[2]) / w, Y = (h[3]*X0 + h[4]*Y0 + h[5]) / w;
    X = Math.min(Math.max(X, 0), W - 1.001); Y = Math.min(Math.max(Y, 0), H - 1.001);
    const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
    const o = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) {
      const i00 = (y0*W + x0)*4 + c;
      out[o+c] = d[i00]*(1-fx)*(1-fy) + d[i00+4]*fx*(1-fy) + d[i00+W*4]*(1-fx)*fy + d[i00+W*4+4]*fx*fy;
    }
    out[o+3] = 255;
  }
  return out;
}
function cvMarks(info, min, yellow) { for (const par of [0, 1]) { const qs = info.filter(q => (q.r + q.c) % 2 === par), med = [0, 1, 2].map(k => cvMedian(qs.map(q => q.bg[k]))); for (const q of qs) q.highlighted = cvDist(q.bg[0], q.bg[1], q.bg[2], med) > min && (!yellow || (q.bg[0] - q.bg[2]) - (med[0] - med[2]) > 20); } }

const NOTE1 = cvHexToBits('007001f007f007f007f000700070007000700070007000700070007000700070', 16), NOTE8 = cvHexToBits('03c00fe01ff01ff81e781e781ff00ff00fe01ff01e781c781e781ff81ff007e0', 16), S8 = 80, N8 = 640;
const turn90 = (s, N) => { const o = new Uint8ClampedArray(s.length); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = ((N - 1 - x) * N + y) * 4, j = (y * N + x) * 4; o[j] = s[i]; o[j + 1] = s[i + 1]; o[j + 2] = s[i + 2]; o[j + 3] = 255; } return o; };
/** Polje r, c poravnane slike, zmanjšano na 32×32 s povprečenjem. */
function tile(d, r, c) {
  const x = new Float32Array(3072), k = S8 / 32, wgt = []; for (let i = 0; i < 32; i++) { const a = i * k, b = a + k, w = []; for (let p = Math.floor(a); p < b - 1e-6; p++) w.push([p, (Math.min(b, p + 1) - Math.max(a, p)) / k]); wgt.push(w); }
  for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) { let R = 0, G = 0, B = 0; for (const [p, a] of wgt[i]) for (const [q, b] of wgt[j]) { const o = ((r * S8 + p) * N8 + c * S8 + q) * 4, w = a * b; R += d[o] * w; G += d[o + 1] * w; B += d[o + 2] * w; } const t = i * 32 + j; x[t] = R / 255 - 0.5; x[1024 + t] = G / 255 - 0.5; x[2048 + t] = B / 255 - 0.5; } return x;
}
const sees = async d => { const P = []; for (let i = 0; i < 64; i++) { if (!(i % 8)) await new Promise(r => setTimeout(r)); P.push(look(tile(d, i >> 3, i & 7))); } let s = 0; for (const p of P) s += Math.log(Math.max(...p)); return { P, d, score: Math.exp(s / 64) }; };
/** Verjetnosti → figure; upošteva, da je kralj vsake barve natanko en in da kmet ne stoji na robu. */
function decide(P) {
  const g = P.map((p, i) => { let k = 0; for (let n = 1; n < 13; n++) if (p[n] > p[k] && !((i < 8 || i > 55) && (n === 1 || n === 7))) k = n; return k; });
  for (const K of [6, 12]) { let b = 0; for (let i = 1; i < 64; i++) if (P[i][K] > P[b][K]) b = i; if (P[b][K] < 0.02) return null; for (let i = 0; i < 64; i++) if (g[i] === K && i !== b) { let k = 0; for (let n = 1; n < 13; n++) if (n !== K && P[i][n] > P[i][k]) k = n; g[i] = k; } if (g[b] !== K) { if (g[b] === 18 - K) return null; g[b] = K; } } return g;
}
function grade({ P, d, score }, photo) {
  const g = decide(P); if (!g) return null; const n = k => g.filter(x => x === k).length; if (n(1) > 8 || n(7) > 8 || [2, 3, 4, 8, 9, 10].some(k => n(k) > 3) || n(5) > 2 || n(11) > 2) score *= 0.8; /* preveč enakih figur: to ni prava pozicija */  let min = 1; const info = []; for (let i = 0; i < 64; i++) { const r = i >> 3, c = i & 7, px = new Float32Array(S8 * S8 * 3); min = Math.min(min, P[i][g[i]]); for (let y = 0; y < S8; y++) for (let x = 0; x < S8; x++) { const a = ((r * S8 + y) * N8 + c * S8 + x) * 4, b = (y * S8 + x) * 3; px[b] = d[a]; px[b + 1] = d[a + 1]; px[b + 2] = d[a + 2]; } info.push({ r, c, p: KINDS[g[i]], bg: cvBandBg(px, S8, S8, true), px: i ? null : px }); }
  cvMarks(info, photo ? 40 : 25, photo); const avg = f => { const q = info.filter(x => x.p !== '.' && f(x.p)); return q.length ? q.reduce((t, x) => t + x.r, 0) / q.length : null; }, wp = avg(x => x === 'P'), bp = avg(x => x === 'p'), clear = wp !== null && bp !== null && Math.abs(wp - bp) >= 1.5;
  const gl = cvGlyph(info[0].px, S8, S8), s1 = cvIou(gl, NOTE1), s8 = cvIou(gl, NOTE8), sign = g[0] === 0 || !photo ? Math.max(s1, s8) >= (photo ? 0.7 : 0.5) && Math.abs(s1 - s8) >= (photo ? 0.15 : 0.03) : false;
  const strong = sign && Math.max(s1, s8) >= 0.7 && Math.abs(s1 - s8) >= 0.15; const top = clear && (photo || (!strong && Math.abs(wp - bp) >= 2.5)) ? wp < bp : sign ? s1 > s8 : clear ? wp < bp : avg(x => x < 'a') < avg(x => x > 'a');
  const hl = info.filter(q => q.highlighted), on = hl.filter(q => q.p !== '.'), turn = on.length === 1 && hl.length <= 3 ? (on[0].p < 'a' ? 'black' : 'white') : top ? 'black' : 'white';
  const grid = Array.from({ length: 8 }, (_, r) => g.slice(r * 8, r * 8 + 8).map(k => KINDS[k]).join('')); return { grid, turn, white_side: top ? 'top' : 'bottom', bottom_left_label: top ? 'h8' : 'a1', confidence: min > 0.6 && score > 0.93 ? 'high' : 'low', min, score, source: 'local' };
}
async function readLocal(img) {
  const W = img.width, H = img.height, d = img.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, B = cvDetectBoards(d, W, H); let best = null; const end = performance.now() + 7000;
  const attempt = async (D, w, h, q, photo) => { const wd = cvWarp(D, w, h, q, N8); const fit = cvQuadQuality(wd, N8, N8, [[0, 0], [N8, 0], [N8, N8], [0, N8]]); if (fit < 0.3) return best; /* ni šahovnice: polja se ne izmenjujejo */ let e = await sees(wd); if (photo && e.score < 0.9) { let r = wd; for (let k = 0; k < 3; k++) { r = turn90(r, N8); const f = await sees(r); if (f.score > e.score + 0.03) e = f; } } const o = grade(e, photo); if (o && (!best || o.score > best.score)) best = { ...o, fit, warp: e.d }; else if (!best) best = { score: e.score, warp: e.d }; return best; };
  const A = B.map(b => { const e = b.S * 8, q = [[b.x0, b.y0], [b.x0 + e, b.y0], [b.x0 + e, b.y0 + e], [b.x0, b.y0 + e]]; return { q, v: cvQuadQuality(d, W, H, q) }; }).filter(a => a.v > 0.3).sort((a, b) => b.v - a.v);
  for (const { q } of A.slice(0, 3)) { await attempt(d, W, H, q, false); if (best?.grid && best.score > 0.972) return best; }
  const k = Math.min(1, 1400 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height); const D = x.getImageData(0, 0, c.width, c.height).data;
  const Q = []; for (const mode of [0, 2, 3, 4, 1]) for (const q of cvDetectQuads(D, c.width, c.height, mode)) { const v = cvQuadQuality(D, c.width, c.height, q); if (!Q.some(z => z.q.every((a, i) => Math.hypot(a[0] - q[i][0], a[1] - q[i][1]) < 4))) Q.push({ q, v }); }
  const tryAll = async Q => { Q.sort((a, b) => b.v - a.v); for (const { q } of Q.slice(0, 3)) { if (performance.now() > end) break; await attempt(D, c.width, c.height, q, true); if (best?.grid && best.score > 0.965) return true; await attempt(D, c.width, c.height, cvRefineQuad(D, c.width, c.height, q).quad, true); if (best?.grid && best.score > 0.965) return true; } return false; };
  if (await tryAll(Q) || best?.score > 0.84) return best;
  // šahovnica čez (skoraj) celo širino poljubnih barv, na primer v posnetku z videom: premikaj okno in išči izmenjavanje polj
  const w = c.width, h = c.height, R = []; if (h > w * 1.1) for (const z of [1, 0.97, 0.94, 0.9]) { const e = w * z, x0 = (w - e) / 2; for (let y = 0; y + e <= h; y += e / 48) { const q = [[x0, y], [x0 + e, y], [x0 + e, y + e], [x0, y + e]], v = cvQuadQuality(D, w, h, q); if (v > 8) R.push({ q, v }); } await new Promise(r => setTimeout(r)); }
  if (R.length) { R.sort((a, b) => b.v - a.v); await tryAll(R.slice(0, 2)); } return best;
}
/** Zmanjša prevelike slike in jih obrne, kot jih je zapisal fotoaparat. */
async function toCanvas(file) {
  const bm = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d', { willReadFrequently: true }).drawImage(bm, 0, 0, c.width, c.height); bm.close?.(); return c;
}
const PROMPT = `Na sliki je šahovnica (posnetek zaslona, fotografija zaslona, knjige ali prave šahovnice). Samo PREPIŠI, kar vidiš. Šahovnice v glavi NE obračaj in NE zrcali.
"grid": 8 nizov, prvi je NAJVIŠJA vrsta polj na sliki. Vsak ima natanko 8 znakov od leve proti desni: K Q R B N P bele figure, k q r b n p črne, . prazno polje. Pike in obarvana polja niso figure.
"bottom_left_label": koordinata spodnjega levega polja, če jo vidiš na robu ("a1" ali "h8"), sicer "unknown".
"white_side": "bottom" ali "top", kje so na sliki večinoma bele figure.
"turn": "white" ali "black". Kdor je naredil zadnjo označeno potezo, NI na potezi. Če ni razvidno, "unknown".
Vrni samo JSON s temi štirimi polji.`;
async function readAI(c, key, model, aligned) {
  const k = Math.min(1, 1280 / Math.max(c.width, c.height)), s = document.createElement('canvas'); s.width = Math.round(c.width * k); s.height = Math.round(c.height * k); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
  const t = await gemini(key, model, PROMPT + (aligned ? '\nSlika je že obrezana: prikazuje natanko 8 × 8 polj od roba do roba.' : ''), { image: s.toDataURL('image/jpeg', 0.9).split(',')[1], json: true }), j = JSON.parse((/\{[\s\S]*\}/.exec(t) || ['{}'])[0]), g = (j.grid || []).map(r => String(r).replace(/\s/g, '').replace(/[^KQRBNPkqrbnp.]/g, '.'));
  if (g.length !== 8 || g.some(r => r.length !== 8)) throw new Error('Šahovnice na sliki ni bilo mogoče prebrati.'); return { ...j, grid: g, confidence: 'medium', source: 'ai' };
}
const rows = (g, flip) => (flip ? g.slice().reverse().map(r => [...r].reverse().join('')) : g).map(r => r.replace(/\.+/g, m => m.length)).join('/');
/**
 * Prebere sliko. Vrne { board (figure v zapisu FEN), turn: 'w' | 'b', bottom: kdo je spodaj, sure: je branje zanesljivo, src } ali vrže napako.
 */
export async function readBoard(file, { key = '', model = '', onState } = {}) {
  let c; try { c = await toCanvas(file); } catch (e) { throw new Error('Te datoteke ni mogoče odpreti kot sliko.'); }
  let r = null; try { r = await readLocal(c); } catch (e) { console.warn(e); } const ok = r?.grid && r.confidence === 'high';
  if (!ok && key) { onState?.('ai'); let src = c; if (r?.warp && r.score > 0.5) { src = document.createElement('canvas'); src.width = src.height = N8; src.getContext('2d').putImageData(new ImageData(r.warp, N8, N8), 0, 0); } try { r = await readAI(src, key, model, src !== c); } catch (e) { if (!r?.grid) throw e; } }
  if (!r?.grid || r.score < 0.72) throw new Error('Šahovnice na sliki nisem našel.');
  const lb = String(r.bottom_left_label || '').toLowerCase(), flip = lb === 'h8' || (lb !== 'a1' && r.white_side === 'top'), bottom = flip ? 'b' : 'w', t = String(r.turn || '')[0];
  return { board: rows(r.grid, flip), bottom, turn: t === 'w' || t === 'b' ? t : bottom, sure: r.confidence !== 'low', src: r.source, score: r.score, fit: r.fit };
}
