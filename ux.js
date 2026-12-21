// Drobni gradniki vmesnika: obvestila, predpomnilnik podatkov, grafi, datumi.
export function toast(msg, { action, onAction, ms = 2800 } = {}) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action; b.addEventListener('click', () => { t.remove(); if (onAction) onAction(); }); t.appendChild(b); }
  box.appendChild(t); while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 220); }, ms);
}
const CK = 'sah2000-cache';
export const cache = {
  get() { try { return JSON.parse(localStorage.getItem(CK)) || null; } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(CK, JSON.stringify(v)); } catch (e) { try { localStorage.removeItem(CK); } catch (e2) { /* poln pomnilnik */ } } },
};
const DAY = 86400000;
export function relDay(ts) {
  const d = new Date(ts), a = new Date(); a.setHours(0, 0, 0, 0); const diff = Math.floor((a - new Date(d).setHours(0, 0, 0, 0)) / DAY);
  return diff === 0 ? 'Danes' : diff === 1 ? 'Včeraj' : d.toLocaleDateString('sl-SI', { weekday: 'short', day: 'numeric', month: 'numeric' });
}
export function fmtTc(tc, cls) {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc || ''); if (!m) return cls || '';
  const min = +m[1] / 60; return `${Number.isInteger(min) ? min : min.toFixed(1)}${m[2] ? '+' + m[2] : ' min'}`;
}
// Črtni graf: points = [{ x: oznaka, y: število }]
export function lineChart(points, { h = 96, unit = '' } = {}) {
  if (points.length < 2) return '';
  const ys = points.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = Math.max(8, (hi - lo) * 0.15), a = lo - pad, b = hi + pad, n = points.length;
  const X = i => (i / (n - 1)) * 100, Y = v => 100 - ((v - a) / (b - a)) * 100;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)},${Y(p.y).toFixed(2)}`).join(' ');
  const last = points[n - 1], first = points[0], d = last.y - first.y;
  return `<div class="chart" style="height:${h}px"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Graf"><path class="carea" d="${path} L100,100 L0,100 Z"/><path class="cline" d="${path}"/></svg>
    <span class="cmax">${hi}${unit}</span><span class="cmin">${lo}${unit}</span></div>
    <div class="caxis"><span>${first.x}</span><b class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}${unit}</b><span>${last.x}</span></div>`;
}
export function bars(items, { max = 100, unit = ' %' } = {}) {
  return `<div class="hbars">${items.map(it => `<div class="hb"><span>${it.label}</span><div><i class="${it.cls || ''}" style="width:${Math.max(2, Math.min(100, (it.v / max) * 100))}%"></i></div><b>${it.v}${unit}</b></div>`).join('')}</div>`;
}
// Koledar opravljenih lekcij (kot na GitHubu): done = { 'YYYY-MM-DD': število }
export function heat(done, todayIso, weeks = 10) {
  const t = Date.parse(todayIso + 'T00:00:00Z'), wd = (new Date(t).getUTCDay() + 6) % 7, start = t - (wd + (weeks - 1) * 7) * DAY;
  let h = '';
  for (let w = 0; w < weeks; w++) { h += '<div>'; for (let d = 0; d < 7; d++) { const ts = start + (w * 7 + d) * DAY, iso = new Date(ts).toISOString().slice(0, 10), v = done[iso] === true ? 1 : +done[iso] || 0;
    h += `<i class="${ts > t ? 'fut' : v >= 3 ? 'l3' : v === 2 ? 'l2' : v === 1 ? 'l1' : ''}" title="${iso}: ${v}"></i>`; } h += '</div>'; }
  return `<div class="heat" role="img" aria-label="Opravljene lekcije po dnevih">${h}</div>`;
}
export const fmtClock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
