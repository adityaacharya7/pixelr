"use strict";
/* Makes a GIF on its own thread, so the screen keeps moving. One palette of 255 colors for the whole clip, and a fixed dot pattern in place
   of missing colors: still parts stay exactly the same from frame to frame, and only what changed is stored. Started by clip.js.
   Messages, in order: { samples } once, { frame } for each frame, { order, wait } to finish. Every one is answered. */
let W = 0, H = 0, colors = null, near = null, frames = [];
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v - 7.5) * 1.5);

// median cut: the group of colors that is spread the widest is halved until there are 255
function palette(samples) {
  const count = new Uint32Array(32768); for (const s of samples) for (let i = 0; i < s.length; i += 4) count[(s[i] >> 3) << 10 | (s[i + 1] >> 3) << 5 | s[i + 2] >> 3]++;
  const all = []; count.forEach((n, k) => { if (n) all.push([k >> 10, k >> 5 & 31, k & 31, n]); });
  const group = l => { let axis = 0, wide = -1; for (let a = 0; a < 3; a++) { let lo = 32, hi = -1; for (const c of l) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; } if (hi - lo > wide) { wide = hi - lo; axis = a; } } const n = l.reduce((t, c) => t + c[3], 0); return { l, axis, n, rank: wide * Math.sqrt(n) }; };
  const groups = [group(all)];
  while (groups.length < 255) { let g = null; for (const q of groups) if (q.l.length > 1 && (!g || q.rank > g.rank)) g = q; if (!g) break;
    g.l.sort((a, b) => a[g.axis] - b[g.axis]); let t = 0, cut = 0; while (cut < g.l.length - 1 && (t += g.l[cut][3]) < g.n / 2) cut++; cut = Math.max(1, cut); groups.splice(groups.indexOf(g), 1, group(g.l.slice(0, cut)), group(g.l.slice(cut))); }
  colors = groups.map(({ l, n }) => [0, 1, 2].map(a => Math.round(l.reduce((t, c) => t + c[a] * c[3], 0) / n * 255 / 31)));
  near = new Int16Array(32768).fill(-1);
}
function nearest(k) { const r = (k >> 10) * 255 / 31, g = (k >> 5 & 31) * 255 / 31, b = (k & 31) * 255 / 31; let best = 0, least = 1e9; for (let i = 0; i < colors.length; i++) { const c = colors[i], d = (c[0] - r) ** 2 * 3 + (c[1] - g) ** 2 * 6 + (c[2] - b) ** 2; if (d < least) { least = d; best = i; } } return near[k] = best; }
const lim = v => v < 0 ? 0 : v > 255 ? 255 : v;
function pick(d) { const o = new Uint8Array(W * H); for (let y = 0, i = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, i++, p += 4) { const t = DOTS[(y & 3) << 2 | x & 3], k = (lim(d[p] + t) >> 3) << 10 | (lim(d[p + 1] + t) >> 3) << 5 | lim(d[p + 2] + t) >> 3; o[i] = near[k] < 0 ? nearest(k) : near[k]; } return o; }

/* ---------- the file ---------- */
class Bytes { constructor() { this.d = new Uint8Array(1 << 20); this.n = 0; } add(...v) { for (const b of v) { if (this.n === this.d.length) { const o = new Uint8Array(this.n * 2); o.set(this.d); this.d = o; } this.d[this.n++] = b; } } word(v) { this.add(v & 255, v >> 8 & 255); } text(s) { for (const c of s) this.add(c.charCodeAt(0)); } }
const keys = new Int32Array(16384), codes = new Int16Array(16384);
// GIF's own compression: runs seen before are replaced by a short number
function pack(out, px) {
  out.add(8); let code = 9, next = 258, hold = 0, bits = 0, at = out.n; out.add(0);
  const byte = b => { if (out.n - at === 256) { out.d[at] = 255; at = out.n; out.add(0); } out.add(b); }, put = c => { hold |= c << bits; bits += code; while (bits >= 8) { byte(hold & 255); hold >>>= 8; bits -= 8; } };
  keys.fill(-1); put(256); let run = px[0];
  for (let i = 1; i < px.length; i++) { const k = run << 8 | px[i]; let h = (k * 40503 >>> 4) & 16383; while (keys[h] !== -1 && keys[h] !== k) h = h + 1 & 16383;
    if (keys[h] === k) { run = codes[h]; continue; }
    put(run); if (next < 4096) { if (next === 1 << code) code++; keys[h] = k; codes[h] = next++; } else { put(256); keys.fill(-1); next = 258; code = 9; } run = px[i]; }
  put(run); if (next === 1 << code && code < 12) code++; put(257); if (bits) byte(hold & 255); out.d[at] = out.n - at - 1; out.add(0);
}
function build(order, wait) {
  const o = new Bytes(); o.text("GIF89a"); o.word(W); o.word(H); o.add(0xf7, 0, 0); for (let i = 0; i < 256; i++) o.add(...(colors[i] || [0, 0, 0]));
  o.add(0x21, 0xff, 11); o.text("NETSCAPE2.0"); o.add(3, 1, 0, 0, 0);
  let was = null; const same = 255;
  for (const n of order) { const f = frames[n]; let l = 0, t = 0, w = W, h = H, px = f;
    if (was) { let r = -1, b = -1; l = W; t = H; for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (f[i] !== was[i]) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; } if (r < 0) { l = t = r = b = 0; } w = r - l + 1; h = b - t + 1;
      px = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + t) * W + x + l; px[y * w + x] = f[i] === was[i] ? same : f[i]; } }
    o.add(0x21, 0xf9, 4, was ? 5 : 4); o.word(wait); o.add(same, 0, 0x2c); o.word(l); o.word(t); o.word(w); o.word(h); o.add(0); pack(o, px); was = f; }
  o.add(0x3b); return o.d.slice(0, o.n);
}
onmessage = ({ data: m }) => {
  if (m.samples) { W = m.w; H = m.h; frames = []; palette(m.samples); postMessage(1); }
  else if (m.frame) { frames.push(pick(m.frame)); postMessage(1); }
  else { const gif = build(m.order, m.wait); postMessage(gif, [gif.buffer]); }
};
