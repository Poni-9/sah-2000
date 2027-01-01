// Prepoznava figure na polju: majhna konvolucijska mreža v navadnem JavaScriptu (4 konvolucije + izhod), brez knjižnic in interneta.
import { SHAPE, W } from '../data/eye.js';

let L = null;
function load() {
  const b = Uint8Array.from(atob(W), c => c.charCodeAt(0)); let o = 0; const f32 = n => { const v = new Float32Array(b.slice(o, o + 4 * n).buffer); o += 4 * n; return v; };
  L = SHAPE.map(s => { const n = s.reduce((a, x) => a * x, 1), k = n / s[0], q = new Int8Array(b.buffer.slice(o, o + n)); o += n; const sc = f32(s[0]), bias = f32(s[0]), w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = q[i] * sc[i / k | 0]; return { s, w, bias }; });
}
/** Konvolucija 3×3 z ReLU; vhod ima rob ene točke. */
function conv(x, ci, S, { s, w, bias }) {
  const co = s[0], P = S + 2, pad = new Float32Array(ci * P * P), y = new Float32Array(co * S * S); for (let c = 0; c < ci; c++) for (let r = 0; r < S; r++) pad.set(x.subarray((c * S + r) * S, (c * S + r + 1) * S), (c * P + r + 1) * P + 1);
  for (let k = 0; k < co; k++) { const out = k * S * S; for (let c = 0; c < ci; c++) { const q = (k * ci + c) * 9, a = w[q], b = w[q + 1], d = w[q + 2], e = w[q + 3], f = w[q + 4], g = w[q + 5], h = w[q + 6], i = w[q + 7], j = w[q + 8]; for (let r = 0; r < S; r++) { let p = (c * P + r) * P, t = out + r * S; for (let n = 0; n < S; n++, p++, t++) y[t] += a * pad[p] + b * pad[p + 1] + d * pad[p + 2] + e * pad[p + P] + f * pad[p + P + 1] + g * pad[p + P + 2] + h * pad[p + 2 * P] + i * pad[p + 2 * P + 1] + j * pad[p + 2 * P + 2]; } } const z = bias[k]; for (let t = out; t < out + S * S; t++) y[t] = y[t] + z > 0 ? y[t] + z : 0; }
  return y;
}
function pool(x, c, S) { const H = S >> 1, y = new Float32Array(c * H * H); let t = 0; for (let k = 0; k < c; k++) for (let r = 0; r < S; r += 2) for (let n = 0; n < S; n += 2) { const p = (k * S + r) * S + n; y[t++] = Math.max(x[p], x[p + 1], x[p + S], x[p + S + 1]); } return y; }
/** x: 3×32×32, vrednosti −0,5 … 0,5 → verjetnosti za '.PNBRQKpnbrqk'. */
export function look(x) {
  if (!L) load(); let y = pool(conv(x, 3, 32, L[0]), 16, 32); y = pool(conv(y, 16, 16, L[1]), 32, 16); y = conv(y, 32, 8, L[2]); y = pool(conv(y, 48, 8, L[3]), 48, 8);
  const { s, w, bias } = L[4], z = new Float64Array(13); let m = -1e9; for (let k = 0; k < 13; k++) { let v = bias[k]; for (let i = 0; i < s[1]; i++) v += w[k * s[1] + i] * y[i]; z[k] = v; if (v > m) m = v; }
  let t = 0; for (let k = 0; k < 13; k++) t += z[k] = Math.exp(z[k] - m); return z.map(v => v / t);
}
export const KINDS = '.PNBRQKpnbrqk';
