"use strict";
/* Browsers record MP4 in separate chunks of a few seconds, with no total length in the header. Many
   gallery apps then play only the first chunk. This rewrites the index as one normal MP4. The picture
   and sound data are untouched, so nothing is re-encoded. Returns the same blob if there is nothing to do. */
async function wholeVideo(blob) {
  if (!blob.type.startsWith("video/mp4")) return blob;
  const bytes = async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
  const u32 = (d, p) => ((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]) >>> 0, u64 = (d, p) => u32(d, p) * 4294967296 + u32(d, p + 4), tag = (d, p) => String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]);
  const kids = (d, from = 8) => { const o = []; for (let p = from; p + 8 <= d.length;) { let n = u32(d, p); if (n === 0) n = d.length - p; if (n < 8 || p + n > d.length) throw Error("bad mp4"); o.push({ t: tag(d, p + 4), d: d.subarray(p, p + n) }); p += n; } return o; };
  const one = (d, t) => kids(d).find(k => k.t === t)?.d;
  let moov, ftyp, at = 0; const moofs = [], mdats = [];
  while (at + 8 <= blob.size) { const h = await bytes(at, at + 16), t = tag(h, 4); let n = u32(h, 0), head = 8; if (n === 1) { n = u64(h, 8); head = 16; } else if (n === 0) n = blob.size - at; if (n < head) throw Error("bad mp4"); const end = Math.min(blob.size, at + n);
    if (t === "moov") moov = await bytes(at, end); else if (t === "ftyp") ftyp = await bytes(at, end); else if (t === "moof") moofs.push({ at, d: await bytes(at, end) }); else if (t === "mdat") mdats.push({ from: at + head, to: end }); at += n; }
  if (!moov || !moofs.length) return blob;

  const num = (...v) => list(v), list = v => { const o = new Uint8Array(v.length * 4), w = new DataView(o.buffer); v.forEach((x, i) => w.setUint32(i * 4, x >>> 0)); return o; };
  const box = (t, ...parts) => { const n = parts.reduce((a, p) => a + p.length, 8), o = new Uint8Array(n); o.set(num(n)); for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i); let p = 8; for (const x of parts) { o.set(x, p); p += x.length; } return o; };
  const table = (t, rows, wide, first = [0]) => box(t, num(...first, rows.length / wide), list(rows));
  const scaleOf = d => u32(d, d[8] ? 28 : 20), setLength = (d, p32, p64, v) => { const o = d.slice(), w = new DataView(o.buffer); if (o[8]) { w.setUint32(p64, v / 4294967296); w.setUint32(p64 + 4, v >>> 0); } else w.setUint32(p32, v); return o; };

  const mvhd = one(moov, "mvhd"), movieScale = scaleOf(mvhd), trex = {}; for (const k of kids(one(moov, "mvex") || new Uint8Array(8))) if (k.t === "trex") trex[u32(k.d, 12)] = [u32(k.d, 20), u32(k.d, 24), u32(k.d, 28)];
  const tracks = kids(moov).filter(k => k.t === "trak").map(({ d }) => { const tkhd = one(d, "tkhd"), mdia = one(d, "mdia"), elst = one(d, "edts") && one(one(d, "edts"), "elst"); let skip = 0;
    if (elst) for (let i = 0, p = 16; i < u32(elst, 12); i++) { const v = elst[8], m = v ? u64(elst, p + 8) : u32(elst, p + 4); if (v ? u32(elst, p + 8) !== 0xffffffff : m !== 0xffffffff) { skip = m; break; } p += v ? 20 : 12; }
    return { id: u32(tkhd, tkhd[8] ? 28 : 20), tkhd, mdia, scale: scaleOf(one(mdia, "mdhd")), skip, dur: [], size: [], sync: [], cto: [], chunks: [], start: null, time: 0 }; });

  for (const { at, d } of moofs) { let after = at; for (const k of kids(d)) { if (k.t !== "traf") continue; const h = one(k.d, "tfhd"), hf = u32(h, 8) & 0xffffff, T = tracks.find(t => t.id === u32(h, 12)); if (!T) continue; let p = 16, base = hf & 0x20000 ? at : after; const def = [...(trex[T.id] || [0, 0, 0])];
      if (hf & 1) { base = u64(h, p); p += 8; } if (hf & 2) p += 4; if (hf & 8) { def[0] = u32(h, p); p += 4; } if (hf & 16) { def[1] = u32(h, p); p += 4; } if (hf & 32) { def[2] = u32(h, p); p += 4; }
      const tfdt = one(k.d, "tfdt"); if (tfdt) { const t = tfdt[8] ? u64(tfdt, 12) : u32(tfdt, 12); if (T.start === null) T.start = T.time = t; else if (T.dur.length) { const last = T.dur.length - 1, fix = Math.max(0, T.dur[last] + t - T.time); T.time += fix - T.dur[last]; T.dur[last] = fix; } } T.start ??= 0;
      let pos = base; for (const r of kids(k.d)) { if (r.t !== "trun") continue; const f = u32(r.d, 8) & 0xffffff, n = u32(r.d, 12); let q = 16, first = null; if (f & 1) { pos = base + (u32(r.d, q) | 0); q += 4; } if (f & 4) { first = u32(r.d, q); q += 4; } if (n) T.chunks.push({ at: pos, n });
        for (let i = 0; i < n; i++) { let [du, sz, fl] = def, c = 0; if (f & 0x100) { du = u32(r.d, q); q += 4; } if (f & 0x200) { sz = u32(r.d, q); q += 4; } if (f & 0x400) { fl = u32(r.d, q); q += 4; } else if (i === 0 && first !== null) fl = first; if (f & 0x800) { c = u32(r.d, q) | 0; q += 4; }
          T.dur.push(du); T.size.push(sz); T.sync.push(!(fl & 0x10000)); T.cto.push(c); T.time += du; pos += sz; } } after = pos; } }

  const live = tracks.filter(t => t.size.length); if (!live.length) return blob; const zero = Math.min(...live.map(t => t.start / t.scale)), len = t => t.time - t.start, inMovie = t => Math.round((len(t) - t.skip) / t.scale * movieScale), delay = t => Math.round((t.start / t.scale - zero) * movieScale);
  const runs = a => { const o = []; for (const v of a) if (o.length && o[o.length - 1] === v) o[o.length - 2]++; else o.push(1, v); return o; };
  const total = Math.max(...live.map(t => delay(t) + inMovie(t)));
  const build = shift => box("moov", setLength(mvhd, 24, 32, total), ...live.map(t => { const minf = one(t.mdia, "minf"), wait = delay(t), stsc = []; t.chunks.forEach((c, i) => { if (!i || c.n !== t.chunks[i - 1].n) stsc.push(i + 1, c.n, 1); });
    const edits = [...(wait ? [wait, 0xffffffff, 0x10000] : []), inMovie(t), t.skip, 0x10000], keys = t.sync.flatMap((s, i) => s ? [i + 1] : []);
    const stbl = box("stbl", one(one(minf, "stbl"), "stsd"), table("stts", runs(t.dur), 2), ...(t.cto.some(c => c) ? [table("ctts", runs(t.cto), 2, [0x1000000])] : []), table("stsc", stsc, 3), box("stsz", num(0, 0, t.size.length), list(t.size)), table("stco", t.chunks.map(c => shift(c.at)), 1), ...(keys.length < t.sync.length ? [table("stss", keys, 1)] : []));
    return box("trak", setLength(t.tkhd, 28, 36, wait + inMovie(t)), ...(wait || t.skip ? [box("edts", table("elst", edits, 3))] : []), box("mdia", setLength(one(t.mdia, "mdhd"), 24, 32, len(t)), ...kids(t.mdia).filter(k => k.t !== "mdhd" && k.t !== "minf").map(k => k.d), box("minf", ...kids(minf).filter(k => k.t !== "stbl").map(k => k.d), stbl))); }));
  const data = mdats.reduce((a, m) => a + m.to - m.from, 8), head = box("ftyp", new TextEncoder().encode("isom"), num(512), new TextEncoder().encode("isomiso2avc1mp41")); if (data > 4e9) return blob;
  let next = head.length + build(() => 0).length + 8; for (const m of mdats) { m.now = next; next += m.to - m.from; }
  const index = build(p => { const m = mdats.find(m => p >= m.from && p < m.to); if (!m) throw Error("bad mp4"); return m.now + p - m.from; });
  return new Blob([head, index, num(data), new TextEncoder().encode("mdat"), ...mdats.map(m => blob.slice(m.from, m.to))], { type: "video/mp4" });
}
