// Zapiše seznam datotek z zgoščenimi vrednostmi v sw.js in različico v js/main.js. Zaženi pred vsako objavo: node scripts/build.mjs [različica]
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, normalize } from 'node:path';
const root = new URL('..', import.meta.url).pathname, skip = /^(\.git|\.github|node_modules|scripts|tests|new|README\.md|LICENSE|pieces\/LICENSES\.md|fonts\/OFL\.txt|package\.json|config\.json|\.nojekyll|\.gitignore|sw\.js|.*LICENSE.*|.*COPYING.*)/, lazy = /^(data\/puzzles\/|data\/maia-|pieces\/(?!celtic))/;
const main = join(root, 'js/main.js'); let src = readFileSync(main, 'utf8'); const now = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Ljubljana' }).format(new Date()).replace(/-/g, '.'), cur = /VERSION = '([^']+)'/.exec(src)[1], v = process.argv[2] || (cur.startsWith(now) ? `${now}-${+cur.split('-')[1] + 1}` : `${now}-1`);
src = src.replace(/VERSION = '[^']+'/, `VERSION = '${v}'`); writeFileSync(main, src);
// Moduli, ki jih zagon potrebuje, se naložijo vzporedno in ne eden za drugim.
const need = new Set(); (function walk(f) { if (need.has(f)) return; need.add(f); for (const m of readFileSync(join(root, f), 'utf8').matchAll(/(?:^|\n)(?:import|export)[^'"\n]*?from\s*['"](\.[^'"]+)['"]/g)) walk(normalize(join(dirname(f), m[1]))); })('js/main.js');
const page = join(root, 'index.html'); writeFileSync(page, readFileSync(page, 'utf8').replace(/<!--PRE-->[\s\S]*?<!--\/PRE-->/, `<!--PRE-->${[...need].map(f => `<link rel="modulepreload" href="${f}">`).join('')}<!--/PRE-->`));
const core = {}, lz = {}; let a = 0, b = 0; (function walk(d) { for (const f of readdirSync(join(root, d)).sort()) { const p = d ? `${d}/${f}` : f; if (skip.test(p)) continue; const s = statSync(join(root, p)); if (s.isDirectory()) walk(p); else { const h = createHash('sha1').update(readFileSync(join(root, p))).digest('hex').slice(0, 10); if (lazy.test(p)) { lz[p] = h; b += s.size; } else { core[p] = h; a += s.size; } } } })('');
const sw = join(root, 'sw.js'); writeFileSync(sw, readFileSync(sw, 'utf8').replace(/\/\*BUILD\*\/[\s\S]*?\/\*END\*\//, `/*BUILD*/const V = '${v}', CORE = ${JSON.stringify(core)}, LAZY = ${JSON.stringify(lz)};/*END*/`));
console.log(`${v}: ${Object.keys(core).length} datotek (${(a / 1e6).toFixed(2)} MB) ob namestitvi, ${Object.keys(lz).length} (${(b / 1e6).toFixed(2)} MB) v ozadju`);
