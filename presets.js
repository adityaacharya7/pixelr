"use strict";
/* My Presets: a look plus the person's own settings, kept on this device. Each one becomes an ordinary look in the "Mine"
   group, so the camera, thumbnails, favorites and the Android app treat it like any other. Loaded before app.js. */
const presets = (() => {
  const KEY = "presets", clamp = (v, d) => Number.isFinite(+v) ? Math.min(100, Math.max(0, +v)) : d;
  const read = () => { try { const l = JSON.parse(localStorage[KEY] || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
  function make(r) {
    const base = r && ALL.find(f => f.id === r.base && f.cat !== "Mine"); if (!base || !r.id || !r.name) return null;
    const { adj, shape, p32, tone, toneSaved, ...look } = base, own = {};
    for (const k in r.adj || {}) own[k] = clamp(r.adj[k], 50);
    const f = { ...look, id: String(r.id), name: String(r.name).slice(0, 24), cat: "Mine", base: base.id, adj: own, strength: clamp(r.strength, 100), size: clamp(r.size, 50), ...(r.shape ? { shape: +r.shape } : {}) };
    if (f.wheel) { setTone(f, r.tone); f.toneSaved = f.tone; }
    return f;
  }
  const list = () => ALL.filter(f => f.cat === "Mine");
  const write = l => { localStorage[KEY] = JSON.stringify(l.map(({ id, name, base, adj, strength, size, shape, toneSaved }) => ({ id, name, base, adj, strength, size, shape, ...(toneSaved ? { tone: toneSaved } : {}) }))); };
  for (const r of read()) { const f = make(r); if (f && !ALL.some(o => o.id === f.id)) ALL.push(f); }
  return {
    list,
    /** Saves a preset, replacing the one with the same name. Throws if this device won't store it. */
    save(r) {
      const f = make({ ...r, id: "my_" + Date.now().toString(36) }), old = list().find(o => o.name.toLowerCase() === f.name.toLowerCase());
      write([...list().filter(o => o !== old), f]);
      if (old) ALL.splice(ALL.indexOf(old), 1);
      ALL.push(f); return { made: f, old };
    },
    drop(f) { write(list().filter(o => o !== f)); ALL.splice(ALL.indexOf(f), 1); }
  };
})();
