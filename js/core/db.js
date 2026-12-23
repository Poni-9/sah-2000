// Večji podatki (partije, analize) gredo v IndexedDB, da shranjevanje napredka ostane hitro. Brez IndexedDB dela v pomnilniku.
const NAME = 'sah2000', VER = 1; let dbp = null; const mem = { an: new Map(), kv: new Map() };
function open() {
  if (dbp) return dbp;
  dbp = new Promise(res => {
    try {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => { for (const s of ['an', 'kv']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
      r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open(); if (!db) return undefined;
  return new Promise(res => { try { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); let v; if (q) q.onsuccess = () => { v = q.result; }; t.oncomplete = () => res(v); t.onerror = () => res(undefined); t.onabort = () => res(undefined); } catch (e) { res(undefined); } });
}
export const get = async (s, k) => (mem[s].has(k) ? mem[s].get(k) : tx(s, 'readonly', o => o.get(k)));
export const set = async (s, k, v) => { mem[s].set(k, v); await tx(s, 'readwrite', o => o.put(v, k)); if (await open()) mem[s].delete(k); };
export const del = async (s, k) => { mem[s].delete(k); return tx(s, 'readwrite', o => o.delete(k)); };
export async function all(s) {
  const out = new Map(), db = await open();
  if (db) await new Promise(res => { try { const t = db.transaction(s, 'readonly'), c = t.objectStore(s).openCursor(); c.onsuccess = () => { const x = c.result; if (x) { out.set(x.key, x.value); x.continue(); } }; t.oncomplete = res; t.onerror = res; t.onabort = res; } catch (e) { res(); } });
  for (const [k, v] of mem[s]) out.set(k, v); return out;
}
export const wipe = async () => { for (const s of ['an', 'kv']) { mem[s].clear(); await tx(s, 'readwrite', o => o.clear()); } };
