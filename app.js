"use strict";
const $ = id => document.getElementById(id), body = document.body, vid = $("vid"), view = $("view");
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/.test(navigator.userAgent);
const S0 = { bright: 50, contrast: 50, color: 50, temp: 50, tint: 50, highs: 50, shadows: 50, sharp: 0, fade: 0, grain: 0, vignette: 0, flare: 0 };
const st = { screen: "camera", mode: "photo", fx: fxById("d_y2k"), cat: "Digicam", sizes: {}, adj: { ...S0 }, strength: 100, aspect: 0, facing: "user", device: null, timer: 0, screenFlash: false, mirror: true, horizon: false, review: false, eis: false, ois: true, photoMax: 2400, vidRes: 1080, fps: 60, sound: false, long: 1280, peek: false, zoom: 1, pan: [0, 0], meter: 1, grid: 0, saved: null, shot: 0, trail: null };
try {
  st.mirror = localStorage.mirror !== "0";
  st.horizon = localStorage.horizon === "1";
  st.review = localStorage.review === "1";
  st.eis = localStorage.eis === "1";
  st.ois = localStorage.ois !== "0";
  const pm = +localStorage.photoMax; if ([1280, 1600, 2400].includes(pm)) st.photoMax = pm;
  const vr = +localStorage.vidRes; if ([720, 1080].includes(vr)) st.vidRes = vr;
  const fr = +localStorage.vidFps; if ([24, 60].includes(fr)) st.fps = fr;
  if (localStorage.defaultFacing === "environment") st.facing = "environment";
} catch { }
const TIMERS = [0, 3, 5, 10, 15, 30];
let hasHwTorch = false;
const SHAPES = [["Full", 0, "original"], ["3:4", 3 / 4, "3 by 4"], ["1:1", 1, "square"], ["9:16", 9 / 16, "9 by 16"], ["16:9", 16 / 9, "16 by 9"], ["2.39", 2.39, "cinema widescreen"]];
const FX_MAP = new Map(ALL.map(f => [f.id, f]));
const lowEnd = !iOS && (((navigator.hardwareConcurrency || 4) <= 4) || ((navigator.deviceMemory || 4) <= 3));
let eng, picture = null, stream = null, mic = null, url = null, rec = null, token = 0, lev = [0, 1], levFresh = true, frames = 0, wake = null;
let _dirty = true, rafId = 0, stageW = 0, stageH = 0, fitKey = "", lastRecText = "";
function anyDialogOpen() { return $("plPick").open || $("plDone").open || $("rcPick").open || $("rcDone").open || $("moreBox").open || $("cropBox").open || $("updBox").open || $("layBox").open || $("gal").open || $("result").open || $("settings").open || $("legalBox").open || $("whatsNew").open || $("texbox").open || $("findBox").open || $("presetBox").open || $("viewer").open || $("clipBox").open || $("editBox").open; }
function wakeTick() { if (!rafId && eng && !document.hidden && !anyDialogOpen()) rafId = requestAnimationFrame(tick); }
Object.defineProperty(window, "dirty", {
  get: () => _dirty,
  set: v => { _dirty = !!v; if (_dirty) wakeTick(); }
});
function previewMax() {
  const dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2);
  const cssMax = Math.max(stageW || innerWidth, stageH || innerHeight);
  const cap = lowEnd ? 840 : (android || iOS) ? 1080 : 1280;
  return Math.max(540, Math.min(cap, Math.round(cssMax * dpr)));
}
st.long = previewMax();
function freeCanvas(c) { if (c) { c.width = 0; c.height = 0; } }

/* ---------- icons: 24 by 24, drawn with one line width. class f: filled in while its button is on ---------- */
const P = d => `<path d="${d}"/>`, DOT = (x, y, r = 1.1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`, RING = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, BOX = (x, y, w, h, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const ICONS = {
  pose: RING(12, 4.5, 2) + P("M5 9.5l7-1 7 1M12 8.5V14M12 14l-3.5 7M12 14l3.5 7"),
  recreate: BOX(3, 5, 7.5, 14) + BOX(13.5, 5, 7.5, 14),
  move: P("M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"),
  booth: BOX(6.5, 2.5, 11, 19) + P("M6.5 8.8h11M6.5 15.2h11"),
  camera: P("M4.5 7.5h3L9 5h6l1.5 2.5h3A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z") + RING(12, 13, 3.5),
  crop: P("M6.5 2.5v15h15M2.5 6.5h15v15"),
  turnLeft: P("M4 4v5h5M4.6 9A8 8 0 1 1 4 13"), turnRight: P("M20 4v5h-5M19.4 9A8 8 0 1 0 20 13"),
  mirror: P("M12 3v18M9 7L3.5 17H9zM15 7l5.5 10H15z"), close: P("M6 6l12 12M18 6L6 18"),
  timer: RING(12, 13.5, 7.5) + P("M12 9.5v4l2.5 1.5M9.5 2.5h5"), grid: BOX(3.5, 3.5, 17, 17) + P("M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"),
  torch: P("M13 2.5L5.5 13.5H11L10 21.5 18.5 10H13z"), sliders: P("M4 7h8M17 7h3M4 17h3M12 17h8") + RING(14.5, 7, 2.3) + RING(9.5, 17, 2.3),
  gallery: BOX(3.5, 4.5, 17, 15, 2.5) + RING(9, 9.8, 1.6) + P("M4 17l5-4 3.5 2.5L16 12l4.5 4"),
  flip: P("M4 11a8 8 0 0 1 14-4.5L20 8.5M20 4v4.5h-4.5M20 13a8 8 0 0 1-14 4.5L4 15.5M4 20v-4.5h4.5"),
  pause: P("M8.5 5.5v13M15.5 5.5v13"), open: P("M12 15V4M7.5 8L12 3.5 16.5 8M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"), play: P("M8 5l11 7-11 7z"),
  sound: P("M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"), mute: P("M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"),
  star: `<path class="f" d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>`,
  dice: BOX(4, 4, 16, 16, 3) + DOT(8.5, 8.5, 1.3) + DOT(15.5, 8.5, 1.3) + DOT(12, 12, 1.3) + DOT(8.5, 15.5, 1.3) + DOT(15.5, 15.5, 1.3),
  back: P("M15 5l-7 7 7 7"), heart: `<path class="f" d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11z"/>`, heartOff: P("M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11z"),
  info: RING(12, 12, 8.5) + P("M12 11v5.5") + DOT(12, 7.8), share: RING(6, 12, 2.5) + RING(17.5, 5.8, 2.5) + RING(17.5, 18.2, 2.5) + P("M8.3 10.8l7-3.8M8.3 13.2l7 3.8"),
  edit: P("M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5"), clip: RING(6.5, 6.5, 2.5) + RING(6.5, 17.5, 2.5) + P("M8.6 8L20 17.5M8.6 16L20 6.5"),
  undo: P("M8 4.5L4 8.5l4 4M4 8.5h10a5.5 5.5 0 0 1 0 11H8"), copy: BOX(8.5, 8.5, 12, 12) + P("M15.5 5.5v-.5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5"),
  note: RING(7, 17.5, 2.7) + RING(17, 15.5, 2.7) + P("M9.7 17.5V6.5l10-2v11"), plus: P("M12 5v14M5 12h14"), fill: P("M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3"),
  trash: P("M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l.8 13.5h9.4l.8-13.5M10 10.5v6M14 10.5v6"), more: DOT(12, 5, 1.7) + DOT(12, 12, 1.7) + DOT(12, 19, 1.7), search: RING(10.5, 10.5, 6.5) + P("M15.5 15.5L20.5 20.5"),
  gear: RING(12, 12, 3) + P("M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1") + RING(12, 12, 6.2),
  stamp: BOX(3.5, 5, 17, 15, 2.5) + P("M3.5 9.5h17M8 2.8v4M16 2.8v4M8 14h3M13.5 14H16"), frame: BOX(4, 3, 16, 18) + P("M7 6h10v9H7z"), film: P("M4 5.5h9v14H4zM6 5.5v-2h5v2M13 8h7.5v9H13M16 8v2M19 8v2M16 15v2M19 15v2")
};
function icon(b, name) {
  const svg = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`, host = b.querySelector(".m-ico");
  if (host) host.innerHTML = svg; else b.innerHTML = svg;
}
document.querySelectorAll("[data-i]").forEach(b => icon(b, b.dataset.i));

/* ---------- picture source ---------- */
const src = () => st.screen === "image" ? picture : nat.on && st.screen === "camera" ? nat.proxy : vid;
const dims = s => s === vid ? [vid.videoWidth, vid.videoHeight] : [s?.width || 0, s?.height || 0];
const ready = () => st.screen === "image" ? !!picture : nat.on && st.screen === "camera" ? nat.live : vid.readyState >= 2 && vid.videoWidth > 0;
const mirrored = () => st.screen === "camera" && st.facing !== "environment" && st.mirror;
function framing(plain) { const [w, h] = dims(src()); let a = w / h; const want = (typeof recreate !== "undefined" && recreate.aspect()) || SHAPES[st.aspect][1] || a;
  let cw = 1, ch = 1; if (want < a) cw = want / a; else ch = a / want; let x = (1 - cw) / 2; let y = (1 - ch) / 2; if (!plain) { const z = digital(), w0 = cw, h0 = ch; cw /= z; ch /= z; x += (w0 - cw) / 2 * (1 + st.pan[0]); y += (h0 - ch) / 2 * (1 + st.pan[1]); } return { aspect: want, crop: mirrored() ? [x + cw, y, -cw, ch] : [x, y, cw, ch] }; }

// gentle automatic levels, eased so video does not flicker (reusable typed array: zero GC)
const probe = document.createElement("canvas"); probe.width = probe.height = 48; const px = probe.getContext("2d", { willReadFrequently: true });
const lumBuf = new Float32Array(2304);
// measured on the whole picture, not the zoomed part, so zooming never changes the brightness
function levels() { const [W, H] = dims(src()), c = framing(true).crop, x = Math.min(c[0], c[0] + c[2]) * W | 0, y = c[1] * H | 0, d = eng.probe(x, y, Math.abs(c[2]) * W | 0, c[3] * H | 0, levFresh); if (!d) return;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) lumBuf[j] = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
  if (st.mode === "pro" && st.screen === "camera") histogram(lumBuf);
  lumBuf.sort();
  if (astroOn()) { const to = skyLevels(lumBuf), k = levFresh ? 1 : nat.on ? .6 : .3; lev = lev.map((v, i) => v + (to[i] - v) * k); levFresh = false; return; }
  const lo = Math.min(.12, lumBuf[46] / 255 * .5), hi = Math.max(.45, Math.min(1, lumBuf[2257] / 255 * 1.03)), k = levFresh ? 1 : .2; lev = [lev[0] + (lo - lev[0]) * k, lev[1] + (hi - lev[1]) * k]; levFresh = false; }
// turns the 0 to 100 sliders into numbers for the shader
const adjust = (a = st.adj, raw = false) => { const n = v => (v - 50) / 50; return { adj: [(raw ? 1 : .84) * (st.screen === "camera" ? st.meter : 1) * 2 ** ((50 - a.bright) / 32), 2 ** ((a.contrast - 50) / 40), a.color < 50 ? a.color / 50 : 1 + (a.color - 50) / 33], a2: [n(a.temp), n(a.tint), n(a.highs), n(a.shadows)], a3: [a.sharp / 100, a.fade / 100, a.grain / 100, a.vignette / 100], flare: (a.flare || 0) / 100 }; };
const RAW_ADJ = { adj: [1, 1, 1], a2: [0, 0, 0, 0], a3: [0, 0, 0, 0], flare: 0 };
// does the picture on screen get a date? A stamp on every filter is for new pix: one opened from a file may have its date already
const stamped = (fx = st.fx) => !st.peek && !astroOn() && prints.shows(fx, st.screen === "camera" || st.restamp);
const untouched = () => st.meter === 1 && Object.keys(S0).every(k => st.adj[k] === S0[k]);
const isExplicit24 = () => ((st.screen === "camera" && st.mode === "video") || (rec && !rec.file)) && st.fps === 24;
const nativeLive = () => !nat.on && st.screen === "camera" && ready() && !rec && !st.trail && !astroOn() && !isExplicit24() && (st.peek || (st.fx === FX[0] && untouched() && !stamped()));
let rawCamOn = false;
function syncRawCam() {
  const on = nativeLive();
  if (on !== rawCamOn) {
    rawCamOn = on;
    body.classList.toggle("raw-cam", on);
    if (!on) { const vw = $("vidWrap"); vw.style.width = ""; vw.style.height = ""; vid.style.transform = ""; }
    fitKey = "";
  }
  if (on) {
    const z = digital(), m = mirrored();
    const tr = m ? `scale(${-z}, ${z})` : z > 1 ? `scale(${z})` : "";
    if (vid.style.transform !== tr) vid.style.transform = tr;
  }
  return on;
}
const sizeOf = fx => st.sizes[fx.id] ?? fx.size ?? 50;
function colsFor(fx) { if (!fx.cols) return 100; const [a, d, z] = fx.cols, s = sizeOf(fx) / 50; return Math.round(s < 1 ? z * (d / z) ** s : d * (a / d) ** (s - 1)); }
const paint = (o = {}) => eng.render(paintArgs(o));
function paintArgs(o = {}) { const fx = o.fx || (st.peek ? FX[0] : st.fx), raw = fx === FX[0], night = raw && !st.peek && astroOn();
  return { fx, look: fx.look, cols: colsFor(fx), mix: (o.thumb ? fx.strength ?? 100 : st.strength) / 100, long: st.long, fixed: rec?.fixed, ...framing(), lev: raw && !night ? [0, 1] : lev, ...(night ? SKY_ADJ : raw && (st.peek || untouched()) ? RAW_ADJ : adjust(st.adj, raw)), time: performance.now() / 1000, stamp: o.thumbBtn ? prints.shows(fx, false) : stamped(fx), paper: fx.paper ? prints.paperFor() : null, ...o }; }

let last = 0, camFps = 30, camSuspended = false;
/* Preview size governor. Shrinks the preview only when this phone can't draw as fast as its camera really delivers.
   The browser reports the frame rate that was asked for, not the one the camera gives (which drops in dim light), so both sides are measured. */
const gov = { at: 0, ticks: 0, draws: 0, seen0: 0, bad: 0, good: 0, ceil: 1e9, from: 0, fromRate: 0, stuck: false, lastTick: 0 };
let seen = 0; const fxLong = new Map(); // seen: camera frames shown so far; fxLong: preview size each look settled on
function govWindow(now) { gov.at = now; gov.ticks = gov.draws = 0; gov.seen0 = seen; }
function resetFeed() { st.long = Math.min(fxLong.get(st.fx.id) || 1e9, previewMax()); gov.at = gov.bad = gov.good = gov.from = 0; gov.ceil = 1e9; gov.stuck = false; }
function setLong(v) { st.long = v; fxLong.set(st.fx.id, v); gov.bad = gov.good = 0; dirty = true; }
function govern(now) {
  const gap = now - gov.lastTick; gov.lastTick = now;
  // hands off while recording, zooming, compiling thumbnails or after a pause: those hitches say nothing about size
  if (st.screen === "image" || vid.paused || rec || rawCamOn || snapping || queue.length || eng.hasPendingThumb() || now - touched < 300 || gap > 400) { gov.at = 0; return; }
  if (!gov.at) return govWindow(now);
  gov.ticks++;
  const ms = now - gov.at; if (ms < 700) return;
  const per = n => n * 1000 / ms, ticks = per(gov.ticks), draws = per(gov.draws), cam = watch ? per(seen - gov.seen0) : camFps;
  govWindow(now);
  const rate = Math.min(ticks, 60), ok = ticks >= 48 && draws >= Math.min(cam, isExplicit24() ? 24 : 60) * .85, floor = lowEnd ? 480 : 600;
  if (ok) {
    gov.bad = 0; gov.from = 0;
    const next = Math.min(previewMax(), Math.round(st.long * 1.15));
    if (++gov.good >= 8 && next > st.long && next < gov.ceil) setLong(next);
    return;
  }
  gov.good = 0;
  if (++gov.bad < 2 || gov.stuck) return;
  if (!gov.from) { gov.from = st.long; gov.fromRate = rate; }
  // two sizes down and no faster: size isn't what's slow (for example a power saver holding the screen at 30), so stay sharp
  else if (st.long <= gov.from * .7 && rate < gov.fromRate * 1.12) { gov.stuck = true; return setLong(gov.from); }
  if (st.long > floor) { gov.ceil = st.long; setLong(Math.max(floor, Math.round(st.long * .82))); }
}
// send a frame to the graphics chip only when there is a new one
let newFrame = true, fed = [], touched = 0, watchGen = 0; const watch = "requestVideoFrameCallback" in vid;
// Chrome's frame callback often arrives a screen refresh late and skips a frame (about 1 in 6 at 60fps), so for the
// live camera read the video's own frame counter on every refresh instead. iOS keeps the callback.
let counted = -1; const byCount = () => !iOS && !!stream && st.screen === "camera" && !!vid.getVideoPlaybackQuality;
function checkCount() { if (!byCount()) return; const n = vid.getVideoPlaybackQuality().totalVideoFrames; if (n !== counted) { counted = n; newFrame = true; } }
function armVideoWatch() {
  newFrame = true; counted = -1;
  if (!watch) return;
  const gen = ++watchGen;
  let shown = 0;
  const f = (_, m) => { if (gen !== watchGen) return; const n = m?.presentedFrames || 0; seen += shown && n > shown ? n - shown : 1; shown = n; if (!byCount() || counted <= 0) newFrame = true; wakeTick(); vid.requestVideoFrameCallback(f); };
  vid.requestVideoFrameCallback(f);
}
armVideoWatch();
function feed() { const s = src(); if (fed[0] === s && fed[1] === eng.srcTex && (s === picture || (s === vid && watch && !newFrame))) return; eng.upload(s); if (st.trail) eng.gather(...dims(s)); fed = [s, eng.srcTex]; newFrame = false; }
function tick(now) {
  rafId = 0;
  if (!eng || document.hidden || anyDialogOpen()) return;
  const moving = st.screen !== "image";
  const animated = !!(st.fx.live || st.fx.look?.live || st.adj.grain);
  const pendingThumb = eng.hasPendingThumb();
  if (!moving && !_dirty && !animated && !queue.length && !pendingThumb) return;
  rafId = requestAnimationFrame(tick);
  if (!ready()) return;
  if (nat.on && st.screen === "camera") return nat.tick(now);
  govern(now); checkCount();
  const busy = now - touched < 300;
  // On 60/90/120Hz phones with a 30fps camera, don't re-shade a duplicate video frame. Moving grain and
  // scanlines step along with the camera too: redrawing them in between only takes time from the next real frame
  const needDraw = _dirty || (moving && (!watch || newFrame)) || (animated && (!moving || vid.paused));
  if (!needDraw) {
    if (!busy && (pendingThumb || queue.length)) thumbs();
    if (rec) recTick();
    return;
  }
  const explicit24 = isExplicit24();
  // True 60fps everywhere by default (never drop a fresh camera frame); exact 24.0fps cadence (3:2 pulldown on 60Hz) only when explicitly selected in Video mode
  if (explicit24) {
    if (now - last < 33.3) return;
    last = (now - last > 84) ? now : last + 41.667;
  } else {
    const minGap = (watch && newFrame) ? 0 : 14;
    if (now - last < minGap) return;
    last = now;
  }
  gov.draws++;
  try {
    const isRaw = syncRawCam();
    if (isRaw) {
      fit();
      _dirty = false;
      const needThumb = !busy && (pendingThumb || queue.length);
      const needPro = st.mode === "pro" && (frames % 18 === 0 || levFresh);
      if (needThumb || needPro) {
        feed();
        if (needPro) levels();
        if (needThumb) thumbs();
      }
      frames++;
    } else {
      feed();
      const levEvery = astroOn() ? 2 : explicit24 ? 8 : 18;
      if (!st.peek && (st.fx !== FX[0] || st.mode === "pro" || astroOn())) {
        if (st.screen === "image" ? levFresh : frames % levEvery === 0 || levFresh) levels();
      }
      frames++;
      paint();
      fit();
      _dirty = false;
      if (!busy && (pendingThumb || (queue.length && frames % 2 === 0))) thumbs();
      if (rec) recTick();
    }
  } catch (e) { console.error(e); }
}
function measureStage() {
  const r = $("stage").getBoundingClientRect();
  stageW = r.width; stageH = r.height;
  fit();
}
function fit() {
  if (!stageW || !stageH) { const r = $("stage").getBoundingClientRect(); stageW = r.width; stageH = r.height; }
  if (!stageW || !stageH) return;
  let a = 0;
  if (nat.on && st.screen === "camera") a = nat.aspect;
  else if (rawCamOn && ready()) a = framing().aspect;
  else if (view.width && view.height) a = view.width / view.height;
  if (!a) return;
  const two = typeof recreate !== "undefined" ? recreate.split() : "", gap = 6; // the meme beside or above the camera
  const key = `${stageW | 0}x${stageH | 0}:${Math.round(a * 1000)}:${rawCamOn ? 1 : 0}${two}`;
  if (key === fitKey) return;
  fitKey = key;
  const roomW = two === "side" ? (stageW - gap) / 2 : stageW, bar = two === "stack" ? Math.min(stageH * .32, $("menuBtn").offsetHeight + $("menuBtn").offsetTop + (recreate.several() ? 60 : 6)) : 0, roomH = two === "stack" ? (stageH - bar - gap) / 2 : stageH; // bar: the buttons along the top
  let w = roomW, h = w / a;
  if (h > roomH) { h = roomH; w = h * a; }
  $("stage").style.setProperty("--rx", (two === "side" ? Math.round((w + gap) / 2) : 0) + "px"); $("stage").style.setProperty("--ry", (two === "stack" ? Math.round((h + gap + bar) / 2) : 0) + "px"); $("stage").style.setProperty("--ty", (two === "stack" ? Math.round((bar - h - gap) / 2) : 0) + "px");
  const W = Math.round(w) + "px", H = Math.round(h) + "px";
  if (view.style.width !== W || view.style.height !== H) { view.style.width = W; view.style.height = H; }
  if (rawCamOn) {
    const vw = $("vidWrap");
    if (vw.style.width !== W || vw.style.height !== H) { vw.style.width = W; vw.style.height = H; }
  }
  $("plOver").style.width = W; $("plOver").style.height = H; $("rcOver").style.width = W; $("rcOver").style.height = H; $("ghost").style.width = W; $("ghost").style.height = H;
  if (typeof drawGrid === "function") drawGrid();
}
if (typeof ResizeObserver !== "undefined") new ResizeObserver(measureStage).observe($("stage"));
addEventListener("resize", () => { measureStage(); dirty = true; centerActiveInBar(false); });

/* ---------- effect picker (viewport-only lazy async thumbnails + short-term cache) ---------- */
let queue = [], thumbGen = 1, barScrollRaf = 0;
const thumbCache = new Map();
function clearThumbCache() {
  thumbGen++;
  for (const c of thumbCache.values()) freeCanvas(c);
  thumbCache.clear();
  eng?.cancelThumb();
  queue = [];
}
function cacheThumb(fxId, W, H, data) {
  let c = thumbCache.get(fxId);
  if (!c) {
    if (thumbCache.size >= 48) { const oldKey = thumbCache.keys().next().value; freeCanvas(thumbCache.get(oldKey)); thumbCache.delete(oldKey); }
    c = document.createElement("canvas");
    thumbCache.set(fxId, c);
  }
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  c.getContext("2d").putImageData(new ImageData(data, W, H), 0, 0);
  return c;
}
function thumbs() {
  // 1. Collect any finished async GPU PBO thumbnail with zero pipeline stall
  const done = eng.pollThumb();
  if (done) {
    const cached = cacheThumb(done.fxId, done.W, done.H, done.data);
    const b = done.btn;
    if (b && b.isConnected && b.dataset?.fx === done.fxId) {
      const c = b.firstChild;
      if (c.width !== done.W || c.height !== done.H) { c.width = done.W; c.height = done.H; }
      c.getContext("2d").drawImage(cached, 0, 0);
      b.dataset.td = String(thumbGen);
    }
  }
  if (eng.hasPendingThumb()) return;
  // 2. Kick off the next visible unrendered thumbnail
  while (queue.length) {
    const b = queue.shift();
    if (!b || !b.isConnected || !b.dataset?.fx || b.dataset.td === String(thumbGen)) continue;
    const fx = FX_MAP.get(b.dataset.fx); if (!fx) continue;
    if (!eng.warm(fx)) { queue.push(b); return; }
    const f = framing(), [w, h] = dims(src()), a = w / h;
    const s = a > 1 ? [1 / a, 1] : [1, a], m = f.crop[2] < 0;
    const cols = fx.snap === "block" ? 12 : fx.snap === "text" ? 16 : fx.lens ? fx.cols[1] : fx.cols ? Math.max(8, Math.round(fx.cols[1] * .28)) : 100;
    const own = fx.adj && adjust({ ...S0, ...fx.adj });
    paint({ fx, thumb: true, thumbBtn: b, fixed: null, long: 96, cols, ...own, aspect: 1, crop: [m ? .5 + s[0] / 2 : .5 - s[0] / 2, .5 - s[1] / 2, m ? -s[0] : s[0], s[1]] });
    return;
  }
}
function queueVisibleThumbs() {
  const bar = $("bar"), left = bar.scrollLeft - 180, right = bar.scrollLeft + bar.clientWidth + 180, mid = bar.scrollLeft + bar.clientWidth / 2;
  const g = String(thumbGen);
  const want = [];
  for (const b of bar.children) {
    if (!b.dataset?.fx || b.dataset.td === g) continue;
    const x = b.offsetLeft, w = b.offsetWidth;
    if (x + w >= left && x <= right) want.push(b);
  }
  if (!want.length) return;
  want.sort((a, b) => Math.abs((a.offsetLeft + a.offsetWidth / 2) - mid) - Math.abs((b.offsetLeft + b.offsetWidth / 2) - mid));
  queue = want;
  wakeTick();
}
function refreshThumbs(invalidate = true) {
  if (invalidate) clearThumbCache();
  queueVisibleThumbs();
}
$("bar").addEventListener("scroll", () => {
  if (barScrollRaf) return;
  barScrollRaf = requestAnimationFrame(() => { barScrollRaf = 0; queueVisibleThumbs(); });
}, { passive: true });
// Favorites & last-session restore
let favs = [];
try { favs = JSON.parse(localStorage.favs || "[]").filter(id => FX_MAP.has(id)); } catch { }
try {
  const savedAsp = +localStorage.lastAspect;
  if (savedAsp >= 0 && savedAsp < SHAPES.length) st.aspect = savedAsp;
  const savedFx = localStorage.lastFx && FX_MAP.get(localStorage.lastFx);
  if (savedFx) {
    st.fx = savedFx; st.strength = savedFx.strength ?? 100;
    if (savedFx.adj) {
      st.saved = { adj: { ...S0 }, aspect: st.aspect };
      st.adj = { ...S0, ...savedFx.adj };
      if (savedFx.shape != null) st.aspect = savedFx.shape;
    }
  }
  if (localStorage.lastCat && (localStorage.lastCat === "Favs" || localStorage.lastCat === "Mine" || CATS.includes(localStorage.lastCat))) st.cat = localStorage.lastCat;
  else if (savedFx && savedFx !== FX[0]) st.cat = savedFx.cat;
} catch { }
function syncFavBtn() {
  const on = favs.includes(st.fx.id);
  $("favBtn").setAttribute("aria-pressed", on);
  $("favBtn").setAttribute("aria-label", on ? "Remove from favorites" : "Favorite this look");
  $("favBtn").disabled = st.fx === FX[0];
}
$("favBtn").onclick = () => {
  if (st.fx === FX[0]) return;
  const i = favs.indexOf(st.fx.id);
  if (i >= 0) favs.splice(i, 1); else favs.unshift(st.fx.id);
  try { localStorage.favs = JSON.stringify(favs); } catch { }
  sfx.click(); syncFavBtn();
  if (st.cat === "Favs") buildBar();
};
$("rndBtn").onclick = () => {
  const pool = ALL.filter(f => f !== FX[0] && f !== st.fx);
  if (pool.length) choose(pool[Math.random() * pool.length | 0]);
};
// Original comes first in every group (except Favs)
const looksIn = cat => cat === "Favs" ? ALL.filter(f => favs.includes(f.id)) : [FX[0], ...ALL.filter(f => f.cat === cat && f !== FX[0])];
const catScroll = {};
function centerActiveInBar(smooth = false) {
  const bar = $("bar"), active = [...bar.children].find(b => b.dataset?.fx === st.fx.id);
  if (!active) { bar.scrollLeft = catScroll[st.cat] || 0; return; }
  const left = Math.max(0, active.offsetLeft + active.offsetWidth / 2 - bar.clientWidth / 2);
  if (smooth && !calm) bar.scrollTo({ left, behavior: "smooth" });
  else bar.scrollLeft = left;
}
function buildBar() {
  const list = looksIn(st.cat);
  if (!list.length) {
    const p = document.createElement("p"); p.id = "barEmpty"; p.textContent = "Tap ★ on any look to pin it here.";
    $("bar").replaceChildren(p);
  } else {
    const g = String(thumbGen);
    $("bar").replaceChildren(...list.map(f => {
      const b = document.createElement("button"); b.dataset.fx = f.id; b.setAttribute("aria-label", f.name); b.setAttribute("aria-pressed", f === st.fx);
      const c = document.createElement("canvas");
      const hit = thumbCache.get(f.id);
      if (hit) { c.width = hit.width; c.height = hit.height; c.getContext("2d").drawImage(hit, 0, 0); b.dataset.td = g; }
      const n = document.createElement("span"); n.textContent = f.name;
      b.append(c, n); b.onclick = () => choose(f); return b;
    }));
  }
  if (st.cat === "Mine") {
    const b = document.createElement("button"), i = document.createElement("i"), n = document.createElement("span"); b.className = "add"; i.textContent = "+"; n.textContent = "Save or edit"; b.setAttribute("aria-label", "Save or edit presets");
    b.append(i, n); b.onclick = () => { sfx.click(); openPresets(); }; $("bar").prepend(b);
    if (list.length < 2) { const p = document.createElement("p"); p.id = "barEmpty"; p.textContent = "Save a filter with your own settings."; $("bar").append(p); }
  }
  for (const c of $("cats").children) { const on = c.dataset.cat === st.cat; c.setAttribute("aria-selected", on); c.tabIndex = on ? 0 : -1; if (on) c.scrollIntoView({ inline: "center", block: "nearest" }); }
  centerActiveInBar(false); syncFavBtn(); if (list.length) queueVisibleThumbs();
}
["Favs", "Mine", ...CATS].forEach(c => { const b = document.createElement("button"); b.dataset.cat = c; b.textContent = c === "Favs" ? "★ Favs" : c; b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "bar"); b.onclick = () => { catScroll[st.cat] = $("bar").scrollLeft; st.cat = c; try { localStorage.lastCat = c; } catch { } sfx.tick(true); buildBar(); }; $("cats").append(b); });
$("cats").onkeydown = e => {
  const l = [...$("cats").children], at = l.indexOf(document.activeElement), to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: l.length - 1 }[e.key];
  if (to === undefined || at < 0) return; e.preventDefault(); e.stopPropagation(); const b = l[(to + l.length) % l.length]; b.click(); b.focus();
};
let nameT; function choose(f) { const prev = st.fx; st.fx = f; if (f !== prev) { st.strength = f.strength ?? 100; if (typeof wheel !== "undefined") wheel.chosen(f); if (!rec) resetFeed(); } sfx.tick(); dirty = true; try { localStorage.lastFx = f.id; } catch { } if (st.cat !== "Favs" && f !== FX[0] && f.cat !== st.cat) { catScroll[st.cat] = $("bar").scrollLeft; st.cat = f.cat; try { localStorage.lastCat = f.cat; } catch { } buildBar(); }
  // switching to Original always gives a clean, unfiltered camera; modes bring their own settings and shape
  if (f === FX[0]) { st.adj = { ...S0 }; st.strength = 100; st.meter = 1; levFresh = true; if (typeof resetProHw === "function") resetProHw(); if (st.saved) { if (!rec) setShape(st.saved.aspect, false); st.saved = null; } }
  else if (f.adj) { st.saved ??= { adj: { ...st.adj }, aspect: st.aspect }; st.adj = { ...S0, ...f.adj }; if (!rec) setShape(f.shape ?? st.saved.aspect, false); }
  else if (st.saved) { st.adj = st.saved.adj; if (!rec) setShape(st.saved.aspect, false); st.saved = null; }
  for (const b of $("bar").children) { const on = b.dataset?.fx === f.id; if (b.dataset?.fx) b.setAttribute("aria-pressed", on); }
  centerActiveInBar(true);
  syncFavBtn();
  $("fxname").textContent = f.name; $("fxname").classList.add("on"); clearTimeout(nameT); nameT = setTimeout(() => $("fxname").classList.remove("on"), 1300); if (!$("adjbox").hidden) buildKnobs(); syncTex(); if (typeof stampUi !== "undefined") stampUi.sync(); syncRawCam(); fit(); }
function setShape(i, persist = true) { st.aspect = i; levFresh = true; ($("aspectVal") || $("aspect")).textContent = SHAPES[i][0]; $("aspect").setAttribute("aria-label", "Shape: " + SHAPES[i][2]); if (persist) { try { localStorage.lastAspect = i; } catch { } if (st.saved) st.saved.aspect = i; } dirty = true; }
setShape(st.aspect, false);
$("aspect").onclick = () => { sfx.click(); setShape((st.aspect + 1) % SHAPES.length, true); };
function syncMenuDot() { $("menuBtn").classList.toggle("has-active", !!(st.timer || st.grid > 0 || st.shot)); }
function setMenu(open) { $("camMenu").hidden = !open; $("menuBtn").setAttribute("aria-expanded", open); if (!open) $("gridmenu").hidden = true; }
$("menuBtn").onclick = () => { sfx.click(); setMenu($("camMenu").hidden); };
addEventListener("keydown", e => { if (e.key === "Escape" && !$("camMenu").hidden) setMenu(false); });
function syncSfx() { icon($("sfxBtn"), sfx.on ? "sound" : "mute"); $("sfxBtn").setAttribute("aria-pressed", sfx.on); $("sfxBtn").setAttribute("aria-label", sfx.on ? "Camera sounds: on" : "Camera sounds: muted"); if ($("setSfx")) $("setSfx").checked = sfx.on; }
syncSfx();
$("sfxBtn").onclick = () => { sfx.on = !sfx.on; syncSfx(); };

/* ---------- screens ---------- */
let toastT; function toast(m, ms = 5000) { $("toast").textContent = m; clearTimeout(toastT); if (m && ms) toastT = setTimeout(() => $("toast").textContent = "", ms); }
function syncVolumeShutter() {
  const ms = window.Capacitor?.Plugins?.MediaSaver;
  if (nativeApp && ms?.setVolumeShutter) {
    const enabled = st.screen === "camera" && !document.querySelector("dialog[open]");
    ms.setVolumeShutter({ enabled }).catch(() => { });
  }
}
function go(screen) { st.screen = screen; st.restamp = false; body.dataset.screen = screen; if (screen !== "camera") stopMic(); if (screen === "image") st.long = previewMax(); levFresh = dirty = true; st.peek = false; $("peekBadge").hidden = true; resetZoom(); setMenu(false); showAdj(screen === "camera" && st.mode === "pro"); buildBar();
  syncTex(); syncVolumeShutter(); if (typeof syncHorizon === "function") syncHorizon(); if (typeof syncShot === "function") syncShot(); if (typeof recreate !== "undefined") recreate.sync(); if (typeof poselab !== "undefined") poselab.sync(); if (typeof stampUi !== "undefined") stampUi.sync();
  if (screen === "image") $("save").textContent = "Save pix"; if (screen === "video") $("save").textContent = "Save video"; }
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; hw.track = null; hasHwTorch = false; $("torch").hidden = true; $("torch").setAttribute("aria-pressed", false); }
function stopMic() { mic?.getTracks().forEach(t => t.stop()); mic = null; }
function clearSource() { token++; if (typeof cropper !== "undefined") cropper.forget(); stopCam(); vid.pause(); vid.srcObject = null; vid.removeAttribute("src"); vid.load(); if (url) URL.revokeObjectURL(url); url = null; if (picture) { freeCanvas(picture); picture = null; } fed = []; newFrame = true; clearThumbCache(); syncRawCam(); }
function leave() { if (rec) return; giveLook(); openCamera(); }
// editing a finished pix starts without a filter; going back to the camera brings its own look back
let heldLook = null;
const holdLook = () => ({ fx: st.fx, adj: st.adj, strength: st.strength, saved: st.saved, aspect: st.aspect });
function putLook(h) { choose(h.fx); st.adj = h.adj; st.strength = h.strength; st.saved = h.saved; setShape(h.aspect, false); }
function keepLook() { heldLook ??= holdLook(); choose(FX[0]); setShape(0, false); }
function giveLook() { const h = heldLook; heldLook = null; if (h) putLook(h); }
$("back").onclick = leave;

/* ---------- camera ---------- */
let openingCam = false, camOp = 0, pickingFile = false, pickTimer = 0, loadingFile = false;
function baseConstraints() {
  const isVid = st.mode === "video";
  return isVid
    ? { width: { ideal: st.vidRes === 720 ? 1280 : 1920 }, height: { ideal: st.vidRes === 720 ? 720 : 1080 }, frameRate: { ideal: st.fps } }
    : { width: { ideal: 1920 }, height: { ideal: 1440 }, frameRate: { ideal: st.mode === "astro" && !nat.on ? (skyShooting ? 15 : 30) : 60 } }; // slower frames let a browser expose each one for longer
}
async function openCamera(device) {
  if (rec) return;
  clearSource(); const mine = token, op = ++camOp; openingCam = true; go("camera"); view.style.visibility = "hidden"; noCam(""); toast("Starting camera…", 0);
  if (!navigator.mediaDevices?.getUserMedia) { if (op === camOp) openingCam = false; toast(""); return noCam("The camera only works on a secure (https) address."); }
  const size = baseConstraints();
  try { const s = await nat.open(size) || await navigator.mediaDevices.getUserMedia({ audio: false, video: device ? { deviceId: { exact: device }, ...size } : { facingMode: { ideal: st.facing }, ...size } });
    if (mine !== token) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; camSuspended = false; resetFeed(); const t = s.getVideoTracks()[0], set = t.getSettings(); camFps = set.frameRate || 30; st.device = set.deviceId; if (set.facingMode) st.facing = set.facingMode === "environment" ? "environment" : "user"; else if (device) st.facing = "user";
    t.onended = () => { if (mine === token && st.screen === "camera" && !document.hidden && !rec) openCamera(); };
    if (nat.on) syncVidSpecUI(); else { vid.muted = true; vid.loop = false; vid.srcObject = s; await vid.play(); } if (mine !== token) return;
    armVideoWatch(); fed = [];
    toast(""); view.style.visibility = ""; levFresh = dirty = true; camReady(t); setTimeout(() => mine === token && refreshThumbs(true), 700);
    hasHwTorch = !!t.getCapabilities?.().torch;
    const useScreenFlash = !hasHwTorch && st.facing === "user";
    $("torch").hidden = !hasHwTorch && !useScreenFlash;
    $("torch").setAttribute("aria-label", useScreenFlash ? "Screen flash" : "Flashlight");
    $("torch").setAttribute("aria-pressed", useScreenFlash ? st.screenFlash : false);
    const cams = nat.on ? nat.cameras : (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput").length; $("flip").style.visibility = cams > 1 ? "" : "hidden"; if (mine !== token) return;
    // Safari opens the camera that switches lenses by itself but doesn't say which lenses it has. Only iPhones with a telephoto list this many cameras
    if (iOS && !nat.on && st.facing === "environment" && range("zoom") && cams >= 6) hw.tele = true;
    if (st.mode === "video") startMic();
  } catch (e) { if (mine !== token) return; clearSource(); toast("");
    noCam(e.name === "NotAllowedError" ? "Pixelr needs your camera. Allow it for this site in your browser settings, then try again." : e.name === "NotFoundError" ? "No camera found. You can still open a pix or video." : "The camera is busy. Close other apps using it, then try again."); }
  finally { if (op === camOp) openingCam = false; } }
// shown over the camera area when it can't start
function noCam(m) { $("nocam").hidden = !m; $("nocamText").textContent = m; $("shutter").disabled = !!m; }
$("openCam").onclick = () => openCamera();
$("flip").onclick = async () => { if (rec || st.trail) return; sfx.click(); const set = stream?.getVideoTracks()[0]?.getSettings() || {}; if (set.facingMode || android || iOS) { st.facing = st.facing === "user" ? "environment" : "user"; return openCamera(); }
  const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput"), i = cams.findIndex(c => c.deviceId === st.device); openCamera(cams[(i + 1) % cams.length]?.deviceId); };
$("torch").onclick = async () => {
  if (!hasHwTorch) {
    st.screenFlash = !st.screenFlash;
    sfx.click();
    $("torch").setAttribute("aria-pressed", st.screenFlash);
    return;
  }
  const on = $("torch").getAttribute("aria-pressed") !== "true";
  try { if (!await camSet({ torch: on })) throw 0; sfx.click(); $("torch").setAttribute("aria-pressed", on); } catch { toast("The flashlight isn't available on this camera."); }
};
function syncTimer() { const t = st.timer; $("timer").setAttribute("aria-pressed", t > 0); $("timer").setAttribute("aria-label", t ? `${t} second timer` : "Timer: off"); ($("timerVal") || $("timer")).textContent = t ? `${t}s` : "Off"; syncMenuDot(); }
$("timer").onclick = () => { st.timer = TIMERS[(TIMERS.indexOf(st.timer) + 1) % TIMERS.length]; sfx.click(); syncTimer(); };
async function startMic() {
  if (st.mode !== "video" || st.screen !== "camera" || mic) return;
  try {
    const m = nat.ok ? await nat.mic() : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
    if (mic || st.mode !== "video" || st.screen !== "camera") return m.getTracks().forEach(t => t.stop());
    mic = m;
  } catch {
    toast("Microphone is off, so videos will have no sound.");
  }
}
const modeBtns = document.querySelectorAll("#modes [data-mode], #moreModes [data-mode]");
/* Pix and Video are always in front. Every other mode is a tile in More, whose button shows the one in use. */
$("moreBtn").onclick = () => { if (rec || snapping) return; if (counting) countCancel = true; sfx.click(); setMenu(false); $("moreBox").showModal(); syncVolumeShutter(); };
$("moreClose").onclick = () => { sfx.click(); $("moreBox").close(); };
$("moreBox").onclick = e => { if (e.target !== $("moreBox")) return; const r = $("moreBox").getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) $("moreBox").close(); };
$("moreBox").onclose = () => { syncVolumeShutter(); dirty = true; };
function syncMore() { const b = document.querySelector("#moreModes [aria-pressed=true] b"), m = $("moreBtn"); m.textContent = b ? b.textContent : "More"; m.setAttribute("aria-pressed", !!b); m.setAttribute("aria-label", b ? b.textContent + " mode. More modes" : "More modes"); }
modeBtns.forEach(b => b.onclick = async () => { if (rec || snapping) return; if ($("moreBox").open) $("moreBox").close(); if (counting) countCancel = true; sfx.click(); st.mode = body.dataset.mode = b.dataset.mode; modeBtns.forEach(o => o.setAttribute("aria-pressed", o === b)); syncMore(); $("shutter").setAttribute("aria-label", st.mode === "video" ? "Record video" : st.mode === "booth" ? "Start 4-shot photo booth" : st.mode === "astro" ? "Start the long exposure" : "Take a pix"); showAdj(st.mode === "pro"); syncShot(); syncAstro(); recreate.sync(); poselab.sync();
  applyFps(); syncRawCam(); dirty = true;
  if (st.mode !== "video") return stopMic(); startMic(); });

/* ---------- open a file ---------- */
$("openFile").onclick = $("pick").onclick = () => { pickingFile = true; clearTimeout(pickTimer); $("file").click(); };
$("file").addEventListener("cancel", () => { pickingFile = false; clearTimeout(pickTimer); if (!document.hidden) resumeApp(); });
$("file").onchange = e => { pickingFile = false; clearTimeout(pickTimer); const f = e.target.files[0]; e.target.value = ""; if (f) load(f); else if (!document.hidden) resumeApp(); };
async function load(f) {
  if (!f || rec) return;
  pickingFile = false; clearTimeout(pickTimer); loadingFile = true; camSuspended = false;
  clearSource(); const mine = token; noCam(""); url = URL.createObjectURL(f); toast("Opening…", 0);
  const asImage = async () => {
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 2560 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.max(1, bmp.width * k | 0); c.height = Math.max(1, bmp.height * k | 0);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
      return c;
    } catch {
      const im = new Image(); im.src = url; await im.decode();
      const k = Math.min(1, 2560 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.max(1, im.naturalWidth * k | 0); c.height = Math.max(1, im.naturalHeight * k | 0);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      return c;
    }
  };
  const asVideo = async () => {
    st.sound = false; sync(); vid.muted = !ac;
    await new Promise((ok, no) => { vid.onloadeddata = ok; vid.onerror = no; vid.loop = true; vid.src = url; vid.load(); });
    if (mine !== token) return false;
    if (!vid.videoWidth) throw 0;
    go("video"); view.style.visibility = "";
    await vid.play().catch(() => { }); armVideoWatch(); fed = []; playIcon();
    return true;
  };
  try {
    const isVid = f.type.startsWith("video/") || (!f.type && /\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(f.name));
    if (isVid) {
      if (!await asVideo()) return;
    } else {
      try {
        const c = await asImage();
        if (mine !== token) { freeCanvas(c); return; }
        picture = c; go("image"); view.style.visibility = "";
      } catch (imgErr) {
        if (f.type.startsWith("image/")) throw imgErr;
        if (!await asVideo()) return;
      }
    }
    toast("");
  } catch {
    if (mine !== token) return;
    loadingFile = false;
    openCamera().then(() => toast("This file can't be opened here. Try a JPG or PNG pix, or an MP4 (H.264) video.", 8000));
    return;
  } finally {
    if (mine === token) loadingFile = false;
  }
}
addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); load(e.dataTransfer.files[0]); });
const playIcon = () => { icon($("play"), vid.paused ? "play" : "pause"); $("play").setAttribute("aria-label", vid.paused ? "Play" : "Pause"); };
$("play").onclick = () => { vid.paused ? vid.play() : vid.pause(); playIcon(); };
// uploaded video sound goes through Web Audio so it can be heard and recorded
let ac = null, gain, tap; function sync() { if (gain) gain.gain.value = st.sound ? 1 : 0; icon($("sound"), st.sound ? "sound" : "mute"); $("sound").setAttribute("aria-pressed", st.sound); }
async function wire() { if (!ac) { ac = new AudioContext(); const s = ac.createMediaElementSource(vid); gain = ac.createGain(); tap = ac.createMediaStreamDestination(); s.connect(gain).connect(ac.destination); s.connect(tap); } sync(); vid.muted = false; await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 600))]); }
$("sound").onclick = async () => { st.sound = !st.sound; await wire(); };

/* ---------- take, record, save ---------- */
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `pixelr-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
// quick: on the native camera, come back as soon as the shot is taken; .done is the finished JPEG
// plain: the camera picture before any filter or adjustment
async function snapCanvas(longSize, quick = false, plain = false) {
  const s = src();
  const flashOn = st.screen === "camera" && st.facing === "user" && st.screenFlash && !hasHwTorch;
  if (flashOn) { $("screenFlash").classList.add("on"); await wait(220); if (!ready()) { $("screenFlash").classList.remove("on"); throw Error("the camera closed during the flash"); } }
  sfx.shutter();
  const fl = $("flash"); if (fl && !calm && !flashOn) { fl.classList.remove("on"); void fl.offsetWidth; fl.classList.add("on"); }
  const c = document.createElement("canvas");
  if (nat.on && st.screen === "camera") {
    try { if (quick) { const shot = nat.shoot(longSize); await shot.taken; return shot; } const shot = await nat.photo(longSize, false, plain ? { fx: FX[0], look: undefined, lev: [0, 1], ...RAW_ADJ, stamp: false } : {}); dirty = true; return shot; } finally { if (flashOn) setTimeout(() => $("screenFlash").classList.remove("on"), 120); }
  }
  // Direct native capture for untouched Original camera: bypasses WebGL sRGB conversion completely
  if (st.screen === "camera" && (plain || (st.fx === FX[0] && untouched() && !stamped()))) {
    const [vw, vh] = dims(vid), cr = framing().crop;
    const sx = Math.min(cr[0], cr[0] + cr[2]) * vw, sy = cr[1] * vh, sw = Math.abs(cr[2]) * vw, sh = cr[3] * vh;
    const k = Math.min(1, longSize / Math.max(sw, sh));
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    const x = c.getContext("2d");
    if (cr[2] < 0) { x.translate(c.width, 0); x.scale(-1, 1); }
    x.drawImage(vid, sx, sy, sw, sh, 0, 0, c.width, c.height);
  } else {
    eng.upload(s); paint({ long: longSize });
    c.width = view.width; c.height = view.height; c.getContext("2d").drawImage(view, 0, 0);
    paint();
  }
  dirty = true;
  if (flashOn) setTimeout(() => $("screenFlash").classList.remove("on"), 120);
  return c;
}
let snapping = false;
const lookName = () => st.fx === FX[0] ? "" : st.fx.name;
async function photo() { if (snapping || !ready()) return; if (shotOn()) return shotOn() === 1 ? doubleExposure() : lightTrails(); snapping = true;
  try {
    const s = src(), [w, h] = dims(s), name = stamp() + ".jpg", look = lookName();
    // a camera pix goes straight to the gallery button, unless Settings says to open each one
    const open = st.screen !== "camera" ? undefined : st.review;
    const c = await snapCanvas(st.fx.id === "none" ? (nat.on && st.screen === "camera" ? 2560 : Math.max(w, h)) : st.photoMax, true).catch(e => { console.error(e); toast("That pix couldn't be taken. Try again.", 2400); }); if (!c) return;
    const job = savePix(c.done || new Promise(r => c.toBlob(r, "image/jpeg", .94)).finally(() => freeCanvas(c)), name, open, look);
    // when nothing covers the camera, the next pix can be taken while this one saves; three at once is all a phone's memory should hold
    if ((open ?? !autoSave) || saving >= 3) await job;
  } finally { snapping = false; } }
// finishes pix one after another, in the order they were taken
let saves = Promise.resolve(), saving = 0;
function savePix(made, name, open, look) {
  saving++; stampUi.next(); made.catch(() => { });
  return saves = saves.then(() => made).then(blob => blob ? finish(blob, name, open, look) : toast("The pix couldn't be saved. Try a larger Size setting."))
    .catch(e => { console.error(e); toast("That pix couldn't be taken. Try again.", 2400); }).finally(() => { saving--; });
}
const wait = ms => new Promise(r => setTimeout(r, ms)); let counting = false, countCancel = false;
async function countdown(secs = st.timer) { counting = true; countCancel = false; const mine = token; for (let i = secs; i && mine === token && !countCancel && !document.hidden && !anyDialogOpen(); i--) { $("count").textContent = i; if (i <= 3 || i === secs || i % 5 === 0) sfx.countdown(i); await wait(1000); } $("count").textContent = ""; counting = false; return mine === token && !countCancel && !document.hidden && !anyDialogOpen(); }
async function booth() {
  if (snapping || counting || !ready()) return;
  snapping = true;
  const mine = token, shots = [];
  $("rectime").hidden = false; $("rectime").classList.add("paused");
  try {
    for (let n = 1; n <= 4; n++) {
      $("rectime").textContent = `SHOT ${n}/4`;
      const secs = n === 1 ? (st.timer || 3) : 2;
      if (!await countdown(secs) || mine !== token) return;
      shots.push(await snapCanvas(1280));
      if (n < 4) await wait(260);
    }
    if (shots.length < 4 || mine !== token) return;
    // Stitch 4 frames into a classic vertical photo booth strip (1080px wide)
    const W = 1080, pad = 42, gap = 26, foot = 112, fw = W - pad * 2;
    const aspect = Math.max(0.75, Math.min(1.5, shots[0].width / shots[0].height));
    const fh = Math.round(fw / aspect);
    const H = pad + fh * 4 + gap * 3 + foot;
    const outC = document.createElement("canvas"); outC.width = W; outC.height = H;
    const x = outC.getContext("2d");
    const tint = prints.paperOf(), ink = tint && prints.inkOn(tint);
    if (tint) prints.fill(x, W, H, tint);
    else { x.fillStyle = "#181c22"; x.fillRect(0, 0, W, H); x.strokeStyle = "#3a434f"; x.lineWidth = 4; x.strokeRect(2, 2, W - 4, H - 4); }
    shots.forEach((sc, i) => {
      const y = pad + i * (fh + gap);
      x.fillStyle = "#0b0d10"; x.fillRect(pad - 3, y - 3, fw + 6, fh + 6);
      const k = Math.max(fw / sc.width, fh / sc.height), sw = fw / k, sh = fh / k;
      x.drawImage(sc, (sc.width - sw) / 2, (sc.height - sh) / 2, sw, sh, pad, y, fw, fh);
    });
    x.textBaseline = "middle";
    const fy = H - foot / 2;
    if (tint?.kind > 2) { x.fillStyle = prints.css(tint.a); x.fillRect(pad - 3, fy - 30, fw + 6, 60); } // a plain strip, so the words can be read on a pattern
    const gapX = tint?.kind > 2 ? 14 : 0;
    x.font = '700 30px "Silkscreen", ui-monospace, monospace'; x.fillStyle = ink ? ink[0] : "#f5c542"; x.textAlign = "left";
    x.fillText("PIXELR", pad + gapX, fy);
    x.font = '700 22px "Chakra Petch", system-ui, sans-serif'; x.fillStyle = ink ? ink[1] : "#9aa6b5"; x.textAlign = "right";
    x.fillText(`PHOTO BOOTH · ${wmFmtTime(Date.now())}`, W - pad - gapX, fy);
    const blob = await new Promise(r => outC.toBlob(r, "image/jpeg", .94));
    freeCanvas(outC); stampUi.next();
    if (blob) await finish(blob, stamp() + "-booth.jpg", undefined, lookName());
  } finally {
    shots.forEach(freeCanvas);
    snapping = false;
    $("rectime").hidden = true; $("rectime").classList.remove("paused");
  }
}
/* The buttons answer at once; the recorder finishes its file behind them. The browser's recorder films the canvas itself, so there rec stays
   set, and the size of the picture with it, for the moment it takes. */
function stopRec() { const r = rec; if (!r || r.state === "inactive") return; sfx.vibe("medium"); r.stop(); if (!r.file) r.idle(); }
// a pix in the middle of a video: the frame on screen, without a shutter sound that the microphone would hear
$("recSnap").onclick = () => {
  if (!rec || rec.file || !ready()) return; if (saving >= 3) return sfx.vibe("tick"); sfx.vibe("medium");
  const fl = $("flash"); if (fl && !calm) { fl.classList.remove("on"); void fl.offsetWidth; fl.classList.add("on"); }
  let made; if (nat.on) made = nat.shoot(st.long, true).done; else { eng.upload(src()); paint(); const c = document.createElement("canvas"); c.width = view.width; c.height = view.height; c.getContext("2d").drawImage(view, 0, 0); made = new Promise(r => c.toBlob(r, "image/jpeg", .94)).finally(() => freeCanvas(c)); }
  savePix(made, stamp() + ".jpg", false, lookName());
};
$("shutter").onclick = async () => { if (rec) return stopRec(); if (st.trail) return st.trail.stop(true); if (counting) { countCancel = true; sfx.click(); return; } if (snapping || !ready()) return; if (st.mode === "booth") return booth(); if (astroOn()) return astroShot(); if (st.timer && !await countdown()) return; if (st.mode === "recreate") return recreate.shoot(); if (st.mode === "pose") return poselab.shoot(); st.mode === "video" ? record(false) : photo(); };
$("save").onclick = () => { if (rec) { rec.cancelled = true; rec.stop(); } else st.screen === "image" ? photo() : record(true); };

let starting = false;
async function record(file) {
  if (starting || rec) return;
  const native = nat.on && !file, type = native ? "video/mp4" : ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type || (!native && !view.captureStream)) return toast("This browser can't record video. Update it, or try Chrome or Safari.");
  starting = true; const mine = token; let r, s;
  try { if (file) { await wire(); vid.pause(); vid.loop = false; if (vid.currentTime > 0) { const p = new Promise(k => vid.addEventListener("seeked", k, { once: true })); vid.currentTime = 0; await Promise.race([p, wait(3000)]); } if (mine !== token) return; }
    const recAspect = framing().aspect;
    const recFps = file ? 30 : st.fps;
    const recLong = file ? st.long : Math.min(st.vidRes === 720 ? 1280 : 1920, Math.round(st.vidRes * Math.max(recAspect, 1 / recAspect)));
    // no rate for the camera: the picture is already paced, and a second timer beating against it would drop frames
    const size = native ? nat.spec(paintArgs({ long: recLong })) : null;
    if (!native) { eng.upload(src()); paint({ long: recLong }); s = file || iOS ? view.captureStream(recFps) : view.captureStream(); (file ? tap.stream : mic)?.getAudioTracks().forEach(t => s.addTrack(t.clone())); }
    const [rw, rh] = native ? [size.W, size.H] : [view.width, view.height];
    const bps = Math.round(Math.min(14e6, Math.max(3.5e6, rw * rh * (recFps >= 60 ? 7.5 : 4.5))));
    r = native ? nat.recorder({ width: rw, height: rh, fps: Math.min(st.fps, nat.maxFps), bitrate: bps, audio: !!mic }) : new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: bps }); const parts = []; r.fixed = [rw, rh]; r.file = file; r.ms = 0; lastRecText = "";
    r.ondataavailable = e => e.data.size && parts.push(e.data); r.onerror = () => { r.failed = true; if (r.state !== "inactive") r.stop(); };
    r.idle = () => { if (r.idled) return; r.idled = true; if (native && rec === r) rec = null;
      if (!file && !r.cancelled && !r.failed) { try { paint(); r.thumb = thumbOf(view, view.width, view.height); r.thumb.catch(() => { }); } catch (e) { console.warn(e); } } $("recSnap").hidden = true; syncRawCam(); dirty = true; body.classList.remove("recording"); $("rectime").hidden = true; $("rectime").classList.remove("paused"); $("recPause").hidden = true; $("save").textContent = "Save video"; $("shutter").setAttribute("aria-label", "Record video"); wake?.release().catch(() => { }); wake = null; vid.onended = null; };
    r.onstop = () => { r.idle(); if (rec === r) rec = null; s?.getTracks().forEach(t => t.stop()); syncRawCam(); dirty = true; if (!file && !rec) sfx.recStop();
      if (file) { vid.loop = true; }
      if (r.cancelled || r.failed || !parts.length) { if (file) vid.play().catch(() => { }); playIcon(); return toast(r.cancelled ? "Saving cancelled." : "Recording failed. Try a larger Size setting."); }
      // if something else has begun by now, the video waits behind the gallery button instead of covering it
      const base = type.split(";")[0]; finish(new Blob(parts, { type: base }), stamp() + (base === "video/mp4" ? ".mp4" : ".webm"), rec || starting || anyDialogOpen() || document.hidden ? false : undefined, "", r); };
    if (!file) sfx.recStart();
    setMenu(false);
    rec = r; syncRawCam(); r.start(1000); r.last = performance.now(); body.classList.add("recording"); $("rectime").hidden = false; $("rectime").classList.remove("paused");
    if (!file && typeof r.pause === "function") { $("recPause").hidden = false; icon($("recPause"), "pause"); $("recPause").setAttribute("aria-label", "Pause recording"); }
    $("recSnap").hidden = !!file;
    navigator.wakeLock?.request("screen").then(w => rec ? wake = w : w.release()).catch(() => { });
    if (file) { $("save").textContent = "Cancel"; vid.onended = () => r.state !== "inactive" && r.stop(); await vid.play(); } else $("shutter").setAttribute("aria-label", "Stop recording");
  } catch (e) { console.error(e); if (r && r.state !== "inactive") { r.failed = true; r.stop(); } else { s?.getTracks().forEach(t => t.stop()); rec = null; syncRawCam(); vid.loop = file; toast("Recording couldn't start. Try again."); } } finally { starting = false; } }
$("recPause").onclick = () => {
  if (!rec || rec.file) return;
  sfx.click();
  if (rec.state === "recording") {
    rec.pause();
    $("rectime").classList.add("paused");
    icon($("recPause"), "play");
    $("recPause").setAttribute("aria-label", "Resume recording");
  } else if (rec.state === "paused") {
    rec.last = performance.now();
    rec.resume();
    $("rectime").classList.remove("paused");
    icon($("recPause"), "pause");
    $("recPause").setAttribute("aria-label", "Pause recording");
  }
};
function recTick() { const n = performance.now(); if (rec.state === "recording") rec.ms += n - rec.last; rec.last = n; const s = rec.ms / 1000 | 0; const t = `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`; const next = rec.file ? `Saving ${Math.min(100, vid.currentTime / vid.duration * 100 | 0) || 0}%` : rec.state === "paused" ? `PAUSED ${t}` : t; if (next !== lastRecText) { lastRecText = next; $("rectime").textContent = next; } }
function suspendApp() {
  sfx.suspend?.();
  st.trail?.stop(false);
  if (rec && !rec.file) stopRec();
  else if (rec) { rec.pause(); vid.pause(); }
  if (st.screen === "camera" && !rec && !openingCam) {
    camSuspended = true;
    stopCam();
    stopMic();
    if (typeof syncHorizon === "function") syncHorizon(false);
    vid.pause();
    vid.srcObject = null;
    fed = [];
  }
}
function resumeApp() {
  if (rec?.state === "paused") { rec.last = performance.now(); rec.resume(); vid.play().catch(() => { }); }
  if (typeof syncHorizon === "function") syncHorizon();
  if (loadingFile) return;
  if (pickingFile) {
    // Returning from OS file picker: wait briefly for file.onchange before assuming cancel
    clearTimeout(pickTimer);
    pickTimer = setTimeout(() => {
      if (pickingFile) { pickingFile = false; if (!loadingFile && !document.hidden) resumeApp(); }
    }, 650);
    return;
  }
  if (st.screen === "camera" && !rec && !openingCam) {
    const t = stream?.getVideoTracks?.()[0];
    if (camSuspended || !stream || !t || t.readyState !== "live" || t.muted) {
      camSuspended = false;
      openCamera();
      return;
    }
    if (nat.on) { dirty = true; return; }
    armVideoWatch(); fed = [];
    vid.play().catch(() => openCamera());
  }
  dirty = true;
}
document.addEventListener("visibilitychange", () => document.hidden ? suspendApp() : resumeApp());
addEventListener("pixelr:pause", suspendApp);
addEventListener("pixelr:resume", () => { if (!document.hidden) resumeApp(); });

/* ---------- result, print frames & watermark ---------- */
let out = null, outUrl = null, origBlob = null, origBmp = null, origName = "", origLook = "", origTime = 0, wmSeq = 0, wmDeb = 0, reframeT = 0, wmFrame = "none";
try {
  wmFrame = localStorage.wmFrame || (localStorage.wmOn === "1" ? "stamp" : "none");
  if (!["none", "stamp", "polaroid", "film35"].includes(wmFrame)) wmFrame = "none";
  $("wmName").value = localStorage.wmName || "";
  $("wmLoc").value = localStorage.wmLoc || "";
  $("wmTime").checked = localStorage.wmTime !== "0";
  $("wmLook").checked = localStorage.wmLook !== "0";
} catch { }
function wmFmtTime(ts) {
  const d = new Date(ts || Date.now()), mo = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][d.getMonth()];
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())} ${mo} '${String(d.getFullYear()).slice(-2)}  ${p(d.getHours())}:${p(d.getMinutes())}`;
}
// look: the filter it was taken with, printed on the frame unless that is switched off
async function stampWatermark(blob, ts, frame = wmFrame, look = "") {
  // the open pix is already decoded, but another one may be saving in the background
  const owned = !origBmp || blob !== origBlob;
  const im = !owned ? origBmp : await createImageBitmap(blob), iw = im.width, ih = im.height;
  if (!$("wmLook").checked) look = "";
  const by = $("wmName").value.trim(), name = [look, by].filter(Boolean).join(" · "), loc = $("wmLoc").value.trim(), showTime = $("wmTime").checked;
  const rightParts = [];
  if (loc) rightParts.push(loc);
  if (showTime) rightParts.push(wmFmtTime(ts));
  const rightText = rightParts.join(" · ");
  const c = document.createElement("canvas");
  let x;

  if (frame === "polaroid") {
    const side = Math.max(24, Math.round(Math.min(iw, ih) * 0.055));
    const chin = Math.max(88, Math.round(Math.min(iw, ih) * 0.18));
    const W = iw + side * 2, H = ih + side + chin;
    c.width = W; c.height = H; x = c.getContext("2d");
    const tint = prints.paperOf(ts) || { kind: 1, a: [.957, .945, .91], b: [0, 0, 0] }, ink = prints.inkOn(tint), plate = tint.kind > 2;
    prints.fill(x, W, H, tint);
    x.fillStyle = "rgba(0, 0, 0, 0.11)"; x.fillRect(side - 2, side - 2, iw + 4, ih + 4);
    x.drawImage(im, side, side, iw, ih); if (owned) im.close();
    const base = Math.max(18, Math.round(Math.min(iw, ih) * 0.028));
    const fBrand = `700 ${base}px "Silkscreen", ui-monospace, monospace`;
    const fMeta = `700 ${Math.round(base * 0.86)}px "Chakra Petch", system-ui, sans-serif`;
    const cy = side + ih + chin * 0.52;
    x.textBaseline = "middle";
    x.font = fBrand; const bw = x.measureText("PIXELR").width;
    x.font = fMeta; const nw = name ? x.measureText(" · " + name).width : 0, rw = rightText ? x.measureText(rightText).width : 0;
    const in1 = plate ? base * 0.7 : 0, left = side + in1, right = W - side - in1; // on a pattern the words sit on a plain plate
    const stacked = rightText && (bw + nw + rw + side * 2.5 + in1 * 2 > W);
    if (plate) { const ph = base * (stacked ? 3.3 : 2); x.fillStyle = prints.css(tint.a); x.fillRect(side, cy - ph / 2, iw, ph); }
    const y1 = stacked ? side + ih + chin * 0.36 : cy;
    x.textAlign = "left"; x.font = fBrand; x.fillStyle = ink[0]; x.fillText("PIXELR", left, y1);
    if (name) { x.font = fMeta; x.fillStyle = ink[1]; x.fillText(" · " + name, left + bw, y1); }
    if (rightText) {
      x.font = fMeta; x.fillStyle = ink[2];
      if (stacked) { x.textAlign = "left"; x.fillText(rightText, left, side + ih + chin * 0.68); }
      else { x.textAlign = "right"; x.fillText(rightText, right, cy); }
    }
    const outB = await new Promise(r => c.toBlob(r, "image/jpeg", .94));
    freeCanvas(c);
    return outB;
  }

  if (frame === "film35") {
    const bar = Math.max(46, Math.round(Math.min(iw, ih) * 0.095));
    const side = Math.max(18, Math.round(Math.min(iw, ih) * 0.032));
    const W = iw + side * 2, H = ih + bar * 2;
    c.width = W; c.height = H; x = c.getContext("2d");
    const tint = prints.paperOf(ts), ink = tint && prints.inkOn(tint);
    if (tint) prints.fill(x, W, H, tint); else { x.fillStyle = "#101317"; x.fillRect(0, 0, W, H); }
    if (tint?.kind > 2) { x.fillStyle = prints.css(tint.a); const q = Math.round(bar * 0.34); x.fillRect(0, bar - q, W, q); x.fillRect(0, bar + ih, W, q); }
    x.fillStyle = tint ? "rgba(0, 0, 0, 0.3)" : "#2b323b"; x.fillRect(side - 2, bar - 2, iw + 4, ih + 4);
    x.drawImage(im, side, bar, iw, ih); if (owned) im.close();
    // Sprocket holes along top and bottom film borders
    const sh = Math.round(bar * 0.42), sw = Math.round(sh * 0.72), pitch = Math.round(sw * 2.2);
    const syTop = Math.round(bar * 0.16), syBot = H - syTop - sh;
    x.fillStyle = tint ? ink[0] === "#ffffff" ? "#f4f1e8" : "#1b1b1e" : "#262c35";
    for (let sx = side; sx + sw <= W - side; sx += pitch) {
      x.fillRect(sx, syTop, sw, sh);
      x.fillRect(sx, syBot, sw, sh);
    }
    const base = Math.max(13, Math.round(bar * 0.24));
    x.textBaseline = "middle";
    x.font = `700 ${base}px "Silkscreen", ui-monospace, monospace`;
    x.fillStyle = ink ? ink[0] : "#f5c542";
    x.textAlign = "left"; x.fillText("36A", side, Math.round(bar * 0.78));
    x.textAlign = "right"; x.fillText(look ? look.toUpperCase() : "PIXELR 400", W - side, Math.round(bar * 0.78));
    const botY = H - Math.round(bar * 0.78);
    const leftText = by ? `PIXELR · ${by.toUpperCase()}` : "PIXELR";
    const leftFont = k => `700 ${base * k}px "Silkscreen", ui-monospace, monospace`, rightFont = k => `700 ${Math.round(base * 0.95) * k}px "Chakra Petch", system-ui, sans-serif`;
    // a long name and place share one line, so shrink both until they fit
    x.font = leftFont(1); let need = x.measureText(leftText).width;
    if (rightText) { x.font = rightFont(1); need += base + x.measureText(rightText).width; }
    const k = Math.min(1, (W - side * 2) / need);
    x.font = leftFont(k); x.textAlign = "left"; x.fillText(leftText, side, botY);
    if (rightText) { x.font = rightFont(k); x.textAlign = "right"; x.fillText(rightText, W - side, botY); }
    const outB = await new Promise(r => c.toBlob(r, "image/jpeg", .94));
    freeCanvas(c);
    return outB;
  }

  // Default "stamp": classic Y2K digicam overlay at bottom edge
  c.width = iw; c.height = ih; x = c.getContext("2d");
  x.drawImage(im, 0, 0); if (owned) im.close();
  const base = Math.max(18, Math.round(Math.min(iw, ih) * 0.025)), pad = Math.round(base * 0.95);
  const fBrand = `700 ${base}px "Silkscreen", ui-monospace, monospace`;
  const fMeta = `700 ${Math.round(base * 0.84)}px "Chakra Petch", system-ui, sans-serif`;
  x.font = fBrand; const brandW = x.measureText("PIXELR").width;
  x.font = fMeta; const nameW = name ? x.measureText(" · " + name).width : 0, rightW = rightText ? x.measureText(rightText).width : 0;
  const stacked = rightText && (brandW + nameW + rightW + pad * 3 > iw);
  const bandH = Math.round(base * (stacked ? 4.4 : 3.1));
  const grad = x.createLinearGradient(0, ih - bandH, 0, ih);
  grad.addColorStop(0, "rgba(13, 16, 20, 0)");
  grad.addColorStop(0.55, "rgba(13, 16, 20, 0.52)");
  grad.addColorStop(1, "rgba(13, 16, 20, 0.82)");
  x.fillStyle = grad; x.fillRect(0, ih - bandH, iw, bandH);
  x.textBaseline = "bottom"; x.shadowColor = "rgba(0, 0, 0, 0.85)"; x.shadowBlur = Math.max(3, Math.round(base * 0.16)); x.shadowOffsetY = 2;
  const y1 = stacked ? ih - pad - Math.round(base * 1.15) : ih - pad;
  x.textAlign = "left"; x.font = fBrand; x.fillStyle = "#f5c542"; x.fillText("PIXELR", pad, y1);
  if (name) { x.font = fMeta; x.fillStyle = "#eef2f6"; x.fillText(" · " + name, pad + brandW, y1); }
  if (rightText) {
    x.font = fMeta; x.fillStyle = "rgba(238, 242, 246, 0.92)";
    if (stacked) { x.textAlign = "left"; x.fillText(rightText, pad, ih - pad); }
    else { x.textAlign = "right"; x.fillText(rightText, iw - pad, ih - pad); }
  }
  const outB = await new Promise(r => c.toBlob(r, "image/jpeg", .94));
  freeCanvas(c);
  return outB;
}
function syncWmUI(video) {
  $("wmbox").hidden = video;
  const on = !video && wmFrame !== "none";
  $("wmFields").hidden = !on;
  $("wmTimeWrap").hidden = !on;
  $("wmLookWrap").hidden = !on || !origLook;
  document.querySelectorAll("#frameBar button").forEach(b => b.setAttribute("aria-pressed", b.dataset.frame === wmFrame));
  $("wmInks").hidden = video || !["polaroid", "film35"].includes(wmFrame); if (typeof stampUi !== "undefined") stampUi.sync();
}
function queueReframe(blob, mine, name) {
  clearTimeout(reframeT); ready2 = {};
  // On native Android APK, sharing has no browser gesture timeout — generate Story/Post on demand only!
  if (nativeApp || !navigator.canShare?.({ files: [mine] })) return;
  const run = async () => {
    for (const [k, h] of [["story", 1920], ["post", 1350]]) {
      if (out !== mine) return;
      const f = await reframe(blob, 1080, h, name).catch(() => null);
      if (f && out === mine) ready2[k] = f; else return;
    }
  };
  reframeT = setTimeout(() => { if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 1500 }); else run(); }, 900);
}
let wmPending = null;
async function renderOut() {
  if (!origBlob || origBlob.type.startsWith("video")) return;
  const seq = ++wmSeq, expectedBlob = origBlob, expectedName = origName, expectedTime = origTime, expectedLook = origLook;
  const useWm = wmFrame !== "none";
  const job = (async () => {
    if (!origBmp && useWm) {
      const bmp = await createImageBitmap(expectedBlob).catch(() => null);
      if (seq !== wmSeq || origBlob !== expectedBlob) { bmp?.close(); return; }
      origBmp = bmp;
    }
    const activeBlob = useWm ? await stampWatermark(expectedBlob, expectedTime, wmFrame, expectedLook) : expectedBlob;
    if (seq !== wmSeq || origBlob !== expectedBlob) return;
    if (outUrl) URL.revokeObjectURL(outUrl);
    out = new File([activeBlob], expectedName, { type: activeBlob.type });
    outUrl = URL.createObjectURL(activeBlob);
    const img = $("shot").querySelector("img");
    if (img) img.src = outUrl;
    queueReframe(activeBlob, out, expectedName);
  })();
  wmPending = job;
  try { await job; } finally { if (wmPending === job) wmPending = null; }
}
function saveWmPrefs() {
  try {
    localStorage.wmFrame = wmFrame;
    localStorage.wmName = $("wmName").value.trim();
    localStorage.wmLoc = $("wmLoc").value.trim();
    localStorage.wmTime = $("wmTime").checked ? "1" : "0";
    localStorage.wmLook = $("wmLook").checked ? "1" : "0";
  } catch { }
}
document.querySelectorAll("#frameBar button").forEach(b => b.onclick = () => { wmFrame = b.dataset.frame; sfx.click(); saveWmPrefs(); syncWmUI(false); renderOut(); });
$("wmTime").onchange = $("wmLook").onchange = () => { sfx.click(); saveWmPrefs(); renderOut(); };
for (const id of ["wmName", "wmLoc"]) $(id).oninput = () => { saveWmPrefs(); clearTimeout(wmDeb); wmDeb = setTimeout(renderOut, 150); };
$("wmPin").onclick = () => {
  sfx.click();
  if (!navigator.geolocation) return $("saveHint").textContent = "Location isn't supported in this browser. Type it manually.";
  const btn = $("wmPin"); btn.disabled = true; btn.textContent = "…";
  navigator.geolocation.getCurrentPosition(async pos => {
    try {
      const { latitude, longitude } = pos.coords;
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=12`);
      const j = await r.json(), a = j.address || {};
      const city = a.city || a.town || a.village || a.suburb || a.county || "";
      const region = a.state || a.country || "";
      const label = [city, region].filter(Boolean).join(", ") || `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`;
      $("wmLoc").value = label.slice(0, 40); saveWmPrefs(); renderOut();
    } catch {
      const { latitude, longitude } = pos.coords;
      $("wmLoc").value = `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`; saveWmPrefs(); renderOut();
    } finally { btn.disabled = false; btn.textContent = "GPS"; }
  }, () => {
    btn.disabled = false; btn.textContent = "GPS";
    $("saveHint").textContent = "Couldn't get GPS location. You can type a place manually.";
  }, { timeout: 8000, maximumAge: 300000 });
};
const nativeApp = !!window.Capacitor?.isNativePlatform?.();
async function blobToBase64(blob) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
}
async function nativeTransfer(file, action) {
  const ms = window.Capacitor?.Plugins?.MediaSaver;
  if (!nativeApp || !ms || !file) return false;
  const mimeType = file.type || "image/jpeg";
  // a video from the native recorder is still on the phone as a file, so it can be copied as it is instead of passing through here
  const own = nat.files.get(file.name);
  if (own && own.size === file.size && ms.fromRecording) { try { await ms.fromRecording({ recording: own.name, filename: file.name, mimeType, action }); return true; } catch (e) { console.warn(e); nat.files.delete(file.name); } }
  // Stream large files (>= 1.5 MB, e.g. videos) in 512 KB chunks to avoid OOM on low-RAM Android devices
  if (file.size >= 1.5 * 1024 * 1024 && ms.beginUpload && ms.appendChunk && ms.finishUpload) {
    const { id } = await ms.beginUpload({ filename: file.name, mimeType });
    try {
      const CHUNK = 512 * 1024;
      for (let off = 0; off < file.size; off += CHUNK) {
        const data = await blobToBase64(file.slice(off, off + CHUNK));
        await ms.appendChunk({ id, data });
      }
      await ms.finishUpload({ id, action });
      return true;
    } catch (e) {
      ms.abortUpload?.({ id }).catch(() => { });
      throw e;
    }
  }
  const data = await blobToBase64(file);
  if (action === "share") await ms.shareMedia({ data, filename: file.name, mimeType });
  else await ms.saveMedia({ data, filename: file.name, mimeType });
  return true;
}
async function nativeSave(file) { return nativeTransfer(file, "save"); }
async function download() {
  if (wmPending) await wmPending;
  if (!out) return;
  try {
    if (await nativeSave(out)) { sfx.pop(); $("saveHint").textContent = "Saved to your Gallery (Pixelr album)."; return; }
  } catch (e) { console.warn(e); $("saveHint").textContent = "Couldn't save to Gallery. Try again."; return; }
  const a = document.createElement("a"); a.href = outUrl; a.download = out.name; a.click(); $("saveHint").textContent = android ? "Saved to Downloads. Your gallery shows it in the Download album." : "Saved to your downloads.";
}
async function share(f) {
  if (!f && wmPending) await wmPending;
  f = f || out;
  if (!f) return;
  if (nativeApp && f) {
    try {
      if (await nativeTransfer(f, "share")) return;
    } catch (e) { console.warn(e); $("saveHint").textContent = "Sharing didn't open. Save it first, then add it from the app."; return; }
  }
  try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== "AbortError") { console.warn(e); $("saveHint").textContent = "Sharing didn't open. Save it first, then add it from the app."; } }
}
// fits a photo into a story or post size, with a soft blurred copy of itself behind
async function reframe(blob, W, H, name = origName || "pixelr.jpg") { const im = await createImageBitmap(blob), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), a = im.width / im.height; x.imageSmoothingQuality = "high";
  if (Math.abs(a / (W / H) - 1) > .02) { const t = document.createElement("canvas"); t.width = 18; t.height = Math.round(18 * H / W); const k = Math.max(t.width / im.width, t.height / im.height); t.getContext("2d").drawImage(im, (t.width - im.width * k) / 2, (t.height - im.height * k) / 2, im.width * k, im.height * k); x.drawImage(t, -W * .06, -H * .06, W * 1.12, H * 1.12); freeCanvas(t); x.fillStyle = "rgba(20,25,28,.35)"; x.fillRect(0, 0, W, H); }
  const k = Math.min(W / im.width, H / im.height); x.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); im.close(); const b = await new Promise(r => c.toBlob(r, "image/jpeg", .93)); freeCanvas(c); return new File([b], name.replace(/\.jpg$/i, `-${H === 1920 ? "story" : "post"}.jpg`), { type: "image/jpeg" }); }
let ready2 = {}, shown = { item: null, at: -1 };
function shareList(video) { const pick = (app, then) => `In the menu that opens, choose ${app}${then ? `, then ${then}` : ""}.`;
  return [["WhatsApp", pick("WhatsApp")], ["Instagram story", pick("Instagram", "Story"), "story"], video ? ["Instagram Reels", pick("Instagram", "Reels")] : ["Instagram post", pick("Instagram", "Post or Feed"), "post"], ["Snapchat", pick("Snapchat")], video ? ["YouTube Shorts", pick("YouTube")] : ["Facebook", pick("Facebook")], ["More apps", ""]]; }
function show(blob, name, item = null, at = -1, look = item?.look || "") { wmSeq++; if (outUrl) URL.revokeObjectURL(outUrl); if (origBmp) { origBmp.close(); origBmp = null; } clearTimeout(reframeT); shown = { item, at }; origBlob = blob; origName = name; origLook = look; origTime = item?.id || Date.now(); $("rDel").hidden = !item; $("rDel").textContent = "Delete"; out = new File([blob], name, { type: blob.type }); outUrl = URL.createObjectURL(blob); const video = blob.type.startsWith("video"), can = nativeApp || !!navigator.canShare?.({ files: [out] }), viaShare = iOS && can, webm = blob.type.includes("webm"), mine = out; ready2 = {};
  syncWmUI(video);
  const m = document.createElement(video ? "video" : "img"); m.src = outUrl; if (video) { m.controls = m.loop = m.playsInline = true; vid.pause(); } else m.alt = "Your pix"; $("shot").replaceChildren(m);
  $("rSave").textContent = nativeApp ? "Save to Gallery" : viaShare ? "Save to Photos" : android ? "Save to phone" : "Download"; $("rSave").onclick = viaShare && !nativeApp ? () => { $("saveHint").textContent = `In the menu that opens, choose Save ${video ? "Video" : "Image"}.`; share(); } : download;
  $("rAlt").textContent = "Download"; $("rAlt").onclick = download; $("rAlt").hidden = !viaShare; $("sharebox").hidden = !can;
  if (!video && wmFrame !== "none") renderOut();
  else if (!video) queueReframe(blob, mine, name);
  $("apps").replaceChildren(...shareList(video).map(([label, hint, kind]) => { const b = document.createElement("button"); b.textContent = label; b.onclick = async () => { $("saveHint").textContent = hint; if (wmPending) await wmPending; if (!video && kind && !ready2[kind] && out) ready2[kind] = await reframe(out, 1080, kind === "story" ? 1920 : 1350, origName).catch(() => null); share((!video && ready2[kind]) || out); }; return b; }));
  $("saveHint").textContent = !can ? "To share it, save it first, then add it from the app." : video && webm ? "This browser records WebM video. Instagram may not accept it." : ""; $("rBack").textContent = at >= 0 ? "Back to your pix" : st.screen === "camera" ? "Back to camera" : "Keep editing"; if (!$("result").open) $("result").showModal(); syncVolumeShutter(); }
$("rBack").onclick = () => $("result").close();
$("result").onclose = () => { wmSeq++; wmPending = null; clearTimeout(reframeT); origBlob = null; if (origBmp) { origBmp.close(); origBmp = null; } $("shot").replaceChildren(); if (outUrl) URL.revokeObjectURL(outUrl); out = outUrl = null; syncVolumeShutter(); if (st.screen !== "image") vid.play().then(playIcon, playIcon); dirty = true; };

/* ---------- the person's own Minecraft textures ---------- */
let packName = "";
function syncTex() { if (typeof wheel !== "undefined") wheel.sync(); $("tex").hidden = st.fx.snap !== "block"; }
function texNow(m) { $("texNow").textContent = m || (packName ? `Using ${packName}` : "Using the built-in blocks."); $("texReset").hidden = !packName; }
function applyPack(tiles, name) { eng.useTiles(tiles); packName = name; dirty = true; refreshThumbs(); }
$("tex").onclick = () => { texNow(); $("texbox").showModal(); syncVolumeShutter(); };
$("texClose").onclick = () => $("texbox").close(); $("texbox").onclose = () => { syncVolumeShutter(); dirty = true; }; $("texPick").onclick = () => { pickingFile = true; clearTimeout(pickTimer); $("packFile").click(); };
$("texReset").onclick = async () => { applyPack(null, ""); texNow(); try { await dropPack(); } catch { } };
$("packFile").addEventListener("cancel", () => { pickingFile = false; clearTimeout(pickTimer); if (!document.hidden) resumeApp(); });
$("packFile").onchange = e => { pickingFile = false; clearTimeout(pickTimer); const f = e.target.files[0]; e.target.value = ""; if (f) usePack(f); else if (!document.hidden) resumeApp(); };
async function usePack(f) { $("texPick").disabled = true; texNow("Reading blocks…");
  try { const tiles = await readPack(f); applyPack(tiles, f.name); $("texbox").close(); toast(`${tiles.length} blocks loaded from ${f.name}.`); try { await savePack({ name: f.name, tiles }); } catch { toast("Blocks loaded, but this browser won't remember them next time."); } }
  catch (e) { console.warn(e); texNow(e.say || "That file couldn't be read. Try another texture pack."); } finally { $("texPick").disabled = false; } }

// Native Android volume-button shutter & hardware Back handler
addEventListener("pixelr:volume", () => {
  if (document.querySelector("dialog[open]") || st.screen !== "camera") return;
  $("shutter").click();
});
window.__pixelrBack = () => {
  if ($("updBox").open) return updater.back();
  if ($("layBox").open) { layout.shut(); return true; }
  if ($("cropBox").open) { $("cropBox").close(); return true; }
  if ($("editBox").open) { if (!editor.back()) $("editBox").close(); return true; }
  if ($("clipBox").open) { if (!clipper.back()) $("clipBox").close(); return true; }
  for (const id of ["plDone", "plPick", "rcDone", "rcPick", "moreBox", "findBox", "presetBox"]) if ($(id).open) { $(id).close(); return true; }
  if (st.trail) { st.trail.stop(false); return true; }
  if ($("whatsNew").open) { $("whatsNew").close(); return true; }
  if ($("legalBox").open) { $("legalBox").close(); return true; }
  if ($("settings").open) { $("settings").close(); return true; }
  if ($("texbox").open) { $("texbox").close(); return true; }
  if ($("result").open) { $("result").close(); return true; }
  if ($("viewer").open) { if (!$("vSheet").hidden) vSheet(null); else $("viewer").close(); return true; }
  if ($("gal").open) { $("gal").close(); return true; }
  if (!$("camMenu").hidden) { setMenu(false); return true; }
  if (!$("huebox").hidden) { wheel.show(false); return true; }
  if (stampUi.opened) { stampUi.close(); return true; }
  if (!$("adjbox").hidden) { showAdj(false); refreshThumbs(); return true; }
  if (st.screen !== "camera") { leave(); return true; }
  return false;
};

/* ---------- Settings & In-App Updater ---------- */
const REPO_RELEASES_PAGE = "https://github.com/adityaacharya7/pixelr/releases/latest";
const REPO_RELEASES_API = "https://api.github.com/repos/adityaacharya7/pixelr/releases/latest";
let latestApkUrl = "";
function openExternal(u) {
  const ms = window.Capacitor?.Plugins?.MediaSaver;
  if (nativeApp && ms?.openUrl) {
    ms.openUrl({ url: u }).catch(() => window.open(u, "_blank", "noopener"));
  } else {
    window.open(u, "_blank", "noopener");
  }
}
// what the camera will really run at: some phones give apps no more than 30
const shownFps = () => nat.on ? Math.min(st.fps, nat.maxFps) : st.fps;
function syncVidSpecUI() {
  $("qPill").textContent = st.vidRes + "P";
  $("qPill").setAttribute("aria-label", `Video quality: ${st.vidRes}p`);
  $("fpsPill").textContent = shownFps() + "FPS";
  $("fpsPill").setAttribute("aria-label", `Framerate: ${shownFps()} fps`);
  document.querySelectorAll("#setVidRes button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.vres === st.vidRes));
  document.querySelectorAll("#setFps button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.fps === st.fps));
}
function applyFps() {
  if (typeof camPush === "function" && hw.track) {
    camPush().then(() => {
      camFps = hw.track?.getSettings?.().frameRate || (st.mode === "video" ? st.fps : 30);
      fitKey = ""; fed = []; dirty = true;
    });
  }
}
function setVidRes(v) {
  if (![720, 1080].includes(v)) return;
  st.vidRes = v; try { localStorage.vidRes = v; } catch { }
  if (st.mode === "video") applyFps();
  syncVidSpecUI();
}
function setFps(v) {
  if (![24, 60].includes(v)) return;
  st.fps = v; resetFeed(); try { localStorage.vidFps = v; } catch { }
  applyFps(); syncVidSpecUI(); syncRawCam(); dirty = true;
}
syncVidSpecUI();
$("qPill").onclick = () => { if (rec) return; sfx.click(); setVidRes(st.vidRes === 1080 ? 720 : 1080); toast(`Video quality: ${st.vidRes}p`, 1400); };
$("fpsPill").onclick = () => { if (rec) return; sfx.click(); setFps(st.fps === 60 ? 24 : 60); toast(`Framerate: ${shownFps()} fps`, 1400); };
function syncSettingsUI() {
  $("setSfx").checked = sfx.on;
  $("setHaptics").checked = sfx.haptics;
  $("setMirror").checked = st.mirror;
  $("setReview").checked = st.review;
  syncSteadyUI();
  $("setLevel").checked = st.horizon;
  $("setAutoRow").hidden = iOS;
  $("setAutoSave").checked = $("autoSave").checked;
  let defF = "user"; try { if (localStorage.defaultFacing === "environment") defF = "environment"; } catch { }
  document.querySelectorAll("#setQuality button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.q === st.photoMax));
  document.querySelectorAll("#setFacing button").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === defF));
  document.querySelectorAll("#setFrame button").forEach(b => b.setAttribute("aria-pressed", b.dataset.frame === wmFrame));
  syncVidSpecUI();
  const bi = window.PIXELR_BUILD || { version: "1.0.0", build: 0, sha: "dev" };
  $("setVer").textContent = `v${bi.version}${bi.build ? ` · Build #${bi.build}` : ""} · ${nativeApp ? "Android APK" : "Web / PWA"}${nat.on && nat.info.lenses?.length ? ` · Rear lenses ${nat.info.lenses.map(r => +r + "×").join(" ")}` : ""}${nat.on && nat.rate ? ` · Native camera ${nat.rate.drawn} fps${nat.rate.steady >= 0 ? ` · OIS ${nat.rate.steady ? "on" : "off"}` : ""}${st.mode === "video" && st.eis ? ` · EIS ${nat.rate.eis ? "on" : "off"}` : ""}${nat.fault ? ` (${nat.fault})` : ""}` : ""}`;
  $("setReset").textContent = "Reset all settings";
}
$("setBtn").onclick = () => {
  sfx.click(); setMenu(false); syncSettingsUI();
  if (!$("settings").open) $("settings").showModal();
  syncVolumeShutter();
};
$("setClose").onclick = () => { sfx.click(); $("settings").close(); };
$("settings").onclose = () => { syncVolumeShutter(); dirty = true; };
$("setSfx").onchange = e => { sfx.on = e.target.checked; syncSfx(); };
$("setHaptics").onchange = e => { sfx.haptics = e.target.checked; };
// lens (OIS) and electronic (EIS) stabilization: only the Android app can ask for them, and only on cameras that have them
// the switches are for the whole phone, whichever camera is open: a front camera without them mustn't hide the rear one's
function syncSteadyUI() {
  const i = "oisRear" in nat.info ? nat.info : null; // nothing until a camera has been open
  const show = (id, kind, on, works, about) => {
    const front = !!i?.[kind + "Front"], rear = !!i?.[kind + "Rear"], can = works && (front || rear);
    $(id).disabled = !can || !!rec; $(id).checked = on && (can || !i);
    $(id + "Note").textContent = !i || (can && front && rear) ? about : !works ? "Doesn't work on this phone" : !can ? "This phone doesn't offer it to apps" : `${rear ? "Rear" : "Front"} camera only. ${about}`;
  };
  $("setSteady").hidden = !nat.ok;
  show("setOis", "ois", st.ois, true, "Less blur from shaky hands");
  show("setEis", "eis", st.eis, nat.eisOk, "Smooths walking in videos, crops in a little");
}
$("setOis").onchange = e => { sfx.click(); st.ois = e.target.checked; try { localStorage.ois = st.ois ? "1" : "0"; } catch { } if (st.screen === "camera" && !rec) camPush(); };
$("setEis").onchange = e => { sfx.click(); st.eis = e.target.checked; try { localStorage.eis = st.eis ? "1" : "0"; } catch { } if (st.mode === "video" && st.screen === "camera" && !rec) camPush(); };
$("setReview").onchange = e => { sfx.click(); st.review = e.target.checked; try { localStorage.review = st.review ? "1" : "0"; } catch { } };
$("setMirror").onchange = e => { sfx.click(); st.mirror = e.target.checked; try { localStorage.mirror = st.mirror ? "1" : "0"; } catch { } refreshThumbs(true); dirty = true; };
$("setLevel").onchange = async e => {
  sfx.click();
  if (e.target.checked && typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
    try { if (await DeviceMotionEvent.requestPermission() !== "granted") { e.target.checked = false; return toast("Motion sensor permission denied."); } }
    catch { e.target.checked = false; return; }
  }
  st.horizon = e.target.checked;
  try { localStorage.horizon = st.horizon ? "1" : "0"; } catch { }
  if (typeof syncHorizon === "function") syncHorizon();
};
$("setAutoSave").onchange = e => { $("autoSave").checked = e.target.checked; $("autoSave").dispatchEvent(new Event("change")); };
document.querySelectorAll("#setQuality button").forEach(b => b.onclick = () => {
  sfx.click(); st.photoMax = +b.dataset.q;
  try { localStorage.photoMax = st.photoMax; } catch { }
  syncSettingsUI();
});
document.querySelectorAll("#setVidRes button").forEach(b => b.onclick = () => { sfx.click(); setVidRes(+b.dataset.vres); });
document.querySelectorAll("#setFps button").forEach(b => b.onclick = () => { sfx.click(); setFps(+b.dataset.fps); });
document.querySelectorAll("#setFacing button").forEach(b => b.onclick = () => {
  sfx.click(); const f = b.dataset.f;
  try { localStorage.defaultFacing = f; } catch { }
  syncSettingsUI();
  if (st.screen === "camera" && !rec && st.facing !== f) { st.facing = f; openCamera(); }
});
document.querySelectorAll("#setFrame button").forEach(b => b.onclick = () => {
  sfx.click(); wmFrame = b.dataset.frame; saveWmPrefs(); syncSettingsUI();
});
$("updCheck").onclick = async () => {
  sfx.click();
  if (updater.ok) return updater.manual();
  const btn = $("updCheck"); btn.disabled = true; btn.textContent = "Checking…";
  $("updStatus").textContent = "Checking GitHub Releases…";
  try {
    const r = await fetch(REPO_RELEASES_API, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    const rel = await r.json();
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apk = assets.find(a => a.name === "pixelr.apk") || assets.find(a => /\.apk$/i.test(a.name));
    if (!apk) {
      $("updStatus").textContent = "No APK asset found on the latest release yet.";
      $("updGet").hidden = true;
      return;
    }
    latestApkUrl = apk.browser_download_url;
    const mb = (apk.size / (1024 * 1024)).toFixed(1);
    const m = String(rel.name || rel.body || "").match(/Build\s*#(\d+)/i);
    const remoteBuild = m ? +m[1] : 0;
    const localBuild = (window.PIXELR_BUILD && window.PIXELR_BUILD.build) || 0;
    const label = rel.name || apk.name;
    if (remoteBuild && localBuild && remoteBuild <= localBuild) {
      $("updStatus").textContent = `You're up to date (${label} · ${mb} MB).`;
      $("updGet").textContent = `Re-download (${mb} MB)`;
    } else if (remoteBuild && localBuild && remoteBuild > localBuild) {
      $("updStatus").textContent = `Update available: ${label} (${mb} MB).`;
      $("updGet").textContent = `Download update (${mb} MB)`;
    } else {
      $("updStatus").textContent = `Latest release: ${label} (${mb} MB).`;
      $("updGet").textContent = `Download APK (${mb} MB)`;
    }
    $("updGet").hidden = false;
  } catch (e) {
    console.warn(e);
    $("updStatus").textContent = "Couldn't check for updates right now. Check your connection or open Releases.";
  } finally {
    btn.disabled = false; btn.textContent = "Check updates";
  }
};
$("updGet").onclick = () => { sfx.click(); if (latestApkUrl) openExternal(latestApkUrl); };
$("updReleases").onclick = () => { sfx.click(); openExternal(REPO_RELEASES_PAGE); };
$("setWhatsNew").onclick = () => { sfx.click(); $("settings").close(); openWhatsNew(CHANGELOG, null, "Release history"); };
// The terms and the privacy policy are ordinary pages with their own links; inside the app they open on top of the settings.
async function openLegal(page) {
  const box = $("legalBody");
  try {
    const r = await fetch(page); if (!r.ok) throw Error(`HTTP ${r.status}`);
    box.replaceChildren(...new DOMParser().parseFromString(await r.text(), "text/html").querySelector("main").children);
  } catch (e) { console.warn(e); box.textContent = "This page couldn't be opened. Check your connection and try again."; }
  if (!$("legalBox").open) $("legalBox").showModal();
  box.scrollTop = 0; box.focus({ preventScroll: true });
}
document.querySelectorAll("[data-legal]").forEach(b => b.onclick = () => { sfx.click(); openLegal(b.dataset.legal); });
$("legalClose").onclick = () => { sfx.click(); $("legalBox").close(); };
$("legalBody").onclick = e => {
  const a = e.target.closest("a"); if (!a) return;
  e.preventDefault(); const to = a.getAttribute("href");
  if (/^(terms|privacy)\.html$/.test(to)) openLegal(to); else openExternal(a.href);
};
$("setReset").onclick = () => {
  sfx.click();
  const b = $("setReset");
  if (!b.textContent.startsWith("Tap")) { b.textContent = "Tap again to reset"; return; }
  try {
    ["sfx", "haptics", "mirror", "horizon", "review", "eis", "ois", "photoMax", "vidRes", "vidFps", "defaultFacing", "autosave", "wmFrame", "wmOn", "wmName", "wmLoc", "wmTime", "wmLook", "contrast", "astro", "updLater", "layout", "tones", "lastFx", "lastCat", "lastAspect", "grid"].forEach(k => localStorage.removeItem(k));
  } catch { }
  sfx.on = true; sfx.haptics = true; st.mirror = true; st.horizon = false; st.review = false; st.eis = false; st.ois = true; st.photoMax = 2400; st.vidRes = 1080; st.fps = 60; applyFps(); st.strength = 100; st.adj = { ...S0 }; st.saved = null; wmFrame = "none";
  for (const k in catScroll) delete catScroll[k];
  setShot(0); Object.assign(sky, { type: "stars", secs: 30, shutter: 0, iso: 0, ev: 0, follow: true, red: false, open: true }); syncAstro();
  prints.clear(); stampUi.sync(); setContrast(false); layout.clear(); wheel.clear(); st.grid = 0; markGrid(); drawGrid(); if (typeof syncHorizon === "function") syncHorizon();
  if (!$("adjbox").hidden) buildKnobs();
  $("wmName").value = ""; $("wmLoc").value = ""; $("wmTime").checked = $("wmLook").checked = true;
  $("autoSave").checked = false; $("autoSave").dispatchEvent(new Event("change"));
  syncSfx(); setShape(0, false); syncSettingsUI(); refreshThumbs(true);
  toast("Settings reset to defaults.", 2200);
};

/* ---------- Desktop / Keyboard shortcuts ---------- */
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]") || e.target.closest("input,textarea,select,[contenteditable]")) return;
  if (e.key === "Escape" && stampUi.opened) return stampUi.close();
  if (e.code === "Space" && st.screen === "camera") {
    if (e.target.closest("button:focus-visible")) return; // reached with the keyboard, so it presses that button
    if (e.target.closest("button")) e.target.blur();
    e.preventDefault(); $("shutter").click();
  } else if (astroOn() && e.key.startsWith("Arrow")) {
    return; // no filters in Astro
  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    const l = looksIn(st.cat === "Favs" ? "Favs" : st.fx === FX[0] ? st.cat : st.fx.cat);
    if (l.length) { e.preventDefault(); choose(l[(l.indexOf(st.fx) + (e.key === "ArrowRight" ? 1 : -1) + l.length) % l.length]); }
  } else if ((e.key === "f" || e.key === "F") && st.screen === "camera" && !rec && $("flip").style.visibility !== "hidden") {
    $("flip").click();
  } else if ((e.key === "g" || e.key === "G") && !rec) {
    setMenu(true); $("gridBtn").click();
  } else if ((e.key === "m" || e.key === "M") && !rec) {
    $("menuBtn").click();
  }
});

/* ---------- What's New (cumulative across skipped updates) ---------- */
const CHANGELOG = [
  {
    build: 31,
    label: "v1.1.1",
    items: [
      ["A date stamp your way:", "Tap Date stamp, then drag it anywhere on the picture. Choose its color, size, format and day, turn it sideways, or put it on every filter."],
      ["Colored frames:", "Tap Frame for 16 colors and patterns, one of your own, or a surprise for every pix. They work on print filters, Polaroid, 35mm and Booth strips."],
      ["A new look:", "A matte black camera with a round shutter, clearer icons and larger buttons."],
      ["All filters in one place:", "Tap the filter's name to see every filter with a live picture, and star the ones you like."],
      ["Easier to read:", "Settings has a High contrast switch."],
      ["Put a video together:", "In your pix, tap Select, choose videos and pix, then Make a video. Split, trim, move, speed up, mute or copy each one, with undo and a song under it all."],
      ["Clip your videos:", "Open a video in your pix and tap Clip. Drag the ends to choose a part, then keep it as a new video. The original stays as it is."],
      ["Instant GIFs:", "In Clip, choose GIF to turn up to 6 seconds into a looping GIF, with your filter on it."],
      ["Boomerang:", "Switch it on in Clip and your video or GIF plays forward, then backward."],
      ["Add music:", "In Clip, tap Music to use a song file or the sound from another video. Pick the part you want and how loud it plays."]
    ]
  },
  {
    build: 30,
    label: "v1.1.0",
    items: [
      ["Pose Lab:", "A new mode under More. Pick one of 150 aesthetic solo poses, from wall leans and squats to mirror pix, and its outline appears over the camera. Drag, pinch or turn it into place, line yourself up, shoot, and compare. Works without internet, and the outline is never in your pix unless you choose to save it."],
      ["Recreate:", "A new mode under More. Search hundreds of memes or use your own picture, line yourself up with it on the camera, and get both side by side. Show it over the camera, beside it or above it. Memes with several panels are shot one pose at a time and put back together with you in them."],
      ["Fisheye filter:", "In the new Lens group: a round, bulging skate video look. Strength changes how much it bends, and Size changes how big the circle is."],
      ["Miniature world filter:", "Also in Lens: makes real streets and crowds look like tiny models. Shoot from high up and keep your subject in the sharp strip across the middle. Size makes the strip taller."],
      ["Star lights filter:", "In Lens: every small light throws a sparkling star. Best at night, with street lights, candles or fairy lights. Size sets how long the rays are."],
      ["Heart lights filter:", "In Lens: every small light turns into a soft heart. Size sets how big they are."],
      ["Dreamy glow filter:", "In Lens: a soft mist over the lens. Lights glow, skin turns smooth, and the picture stays sharp underneath. Works day and night. Size sets how far the glow spreads."],
      ["Simpler mode bar:", "Pix and Video stay in front. Booth, Pro and Astro are now under More, and new modes will be added there too."]
    ]
  },
  {
    build: 29,
    label: "v1.0.29",
    items: [
      ["Astro shutter up to 20s:", "The Shutter slider in Astro now always reaches 20 seconds. If your camera can't hold one frame that long, Pixelr adds shorter ones up to match."],
      ["Smarter Auto in the dark:", "Under a really dark sky, Auto now picks a shutter of up to 20 seconds. Set Time to 90s or more to give it room."]
    ]
  },
  {
    build: 28,
    label: "v1.0.28",
    items: [
      ["Instant stop:", "The record button answers the moment you tap it, and the video finishes behind it. You can start the next one right away. On Android, saving a video to your phone is much faster too."],
      ["Pix while recording:", "Tap the camera button during a video to take a pix without stopping. There is no shutter sound, so it can't be heard in the video."],
      ["Day terminal filter:", "In Letters: Night terminal without the darkness. The same text strokes, in the normal colors and brightness of your scene."],
      ["Turn, straighten and crop:", "Open a pix and tap the crop button: quarter turns, flip, a straighten slider and a frame you can drag. Open it again to change your mind."],
      ["Astro follows the stars:", "On Android, Stars now turns every frame to match the moving sky, so stars stay sharp dots for minutes and fainter ones show up. Trees and buildings blur in long shots; pick Keep still to hold them sharp instead."],
      ["Hot pixels removed:", "The tiny bright dots that camera sensors add in long exposures are found and taken out while Astro follows the stars."],
      ["Beta versions:", "Want new features early? On Android, tap Try the beta in Settings. Pixelr never offers a beta by itself, and the next full release replaces it."]
    ]
  },
  {
    build: 27,
    label: "v1.0.27",
    items: [
      ["Color wheel:", "Give 15 filters any color you like, such as a pink terminal, blue night vision or green synthwave. Pick one and tap the small wheel on the picture."],
      ["Remembered:", "Each filter keeps its color, and your presets save it too. Reset brings back the original."],
      ["Pixel art filter:", "In Retro: clean areas of color with dark outlines, like a scene from an old adventure game. Change Size in Adjust for bigger or smaller pixels."],
      ["Night terminal filter:", "In Letters: your scene drawn in glowing text on black, with strokes that follow the edges. Best with sunsets, neon and city lights."],
      ["Telephoto cameras:", "Phones with a telephoto now zoom to 30×. On Android, Pixelr also finds telephotos that the phone lists as a separate camera. Settings shows which rear lenses your phone offers, while the rear camera is open."],
      ["Better Astro shots:", "Long shutter times now use nearly every frame, for cleaner skies. Touching the picture can no longer spoil a running exposure, and star trails are brightened more evenly on Android."]
    ]
  },
  {
    build: 26,
    label: "v1.0.26",
    items: [
      ["Stabilization switches fixed:", "OIS and EIS no longer look missing when the front camera is open. Settings now says which camera has them."],
      ["Tidier Settings:", "The bottom of Settings is cleaner and easier to read."]
    ]
  },
  {
    build: 25,
    label: "v1.0.25",
    items: [
      ["Updates inside the app:", "On Android, Pixelr now finds, downloads and installs its own updates. No more browser, and nothing left in your Downloads folder."],
      ["Checked before installing:", "Every update is checked to be complete and really from Pixelr. Your pix and settings stay where they are."],
      ["Move your buttons:", "Settings > Move buttons lets you drag the shutter and every other camera button to where your thumb wants it, on a grid. Reset puts them back."],
      ["Camera controls no longer get stuck:", "Zoom, focus and manual settings could stop responding after the camera closed at the wrong moment. Videos started right as the camera opens now always use the phone's microphone."],
      ["Terms and privacy policy:", "Both are at the bottom of Settings, in plain words. In short: your pix stay on your device."]
    ]
  },
  {
    build: 24,
    label: "v1.0.24",
    items: [
      ["Astro mode, reworked:", "Time, shutter, ISO and brightness are now sliders, and the view shows what they will do as you move them."],
      ["Auto shutter and ISO:", "Astro can now pick both from the light around you, so shots come out right in any scene."],
      ["Much smoother Astro:", "The view no longer crawls while you frame, restarts when you switch modes, or freezes after a shot."]
    ]
  },
  {
    build: 23,
    label: "v1.0.23",
    items: [
      ["A real photo viewer:", "Pix in your gallery now open full screen. Pinch or double-tap to zoom, swipe between them, and use Share, Edit, Delete and More along the bottom. Tap the heart to keep favorites together."],
      ["Astro mode:", "Photograph the night sky with timed long exposures from 10 seconds to 10 minutes. Focus is locked at infinity, with manual ISO and shutter where your camera allows it, a Star trails option, and a red screen to protect your night vision."],
      ["Smoother zoom on Android:", "Pinching no longer jumps in and snaps back, and zooming out is even."],
      ["Natural film grain:", "Grain and noise no longer slide toward the corner in videos and the live view. They now flicker in place, like real film."]
    ]
  },
  {
    build: 22,
    label: "v1.0.22",
    items: [
      ["Movies:", "31 new filters inspired by the color of films like Blade Runner 2049, Drive, Dune and The Grand Budapest Hotel."],
      ["Find any filter:", "Tap the magnifier next to the groups and type a name, a color or a mood."],
      ["My Presets:", "Save a filter with your own settings from Adjust, and use it again from the Mine group."],
      ["Double exposure and light trails:", "Pick them with Shot in the MENU. For trails, keep the phone still, tap to start and tap again to finish."],
      ["Lens flare and widescreen:", "Add film-style streaks to bright lights with Flare in Adjust, and shoot in the 2.39 cinema shape."],
      ["Faster shooting:", "Pix now save in the background, so you can take the next one right away. Tap the gallery button to see them, or turn on Open each pix after shooting in Settings."],
      ["Print frames show the filter:", "Stamp, Polaroid and 35mm frames can print the name of the filter you used."],
      ["Brightness slide:", "After tapping to focus, slide up for brighter and down for darker."],
      ["Stabilization on Android:", "Turn lens (OIS) and video (EIS) stabilization on or off in Settings, on cameras that have them."]
    ]
  },
  {
    build: 21,
    label: "v1.0.21",
    items: [
      ["New native camera on Android:", "The Android app now draws the camera feed itself instead of going through a web view, so the rear camera is smoother and holds its frame rate better in dim light."],
      ["Real photo stills on Android:", "Pix are taken as proper camera stills instead of video frames."],
      ["Live filter thumbnails on Android:", "The filter previews now keep up with what your camera sees."]
    ]
  },
  {
    build: 20,
    label: "v1.0.20",
    items: [
      ["Smoother, sharper live preview:", "Camera frames now take the fast path through the graphics chip, and the preview stays sharp when your camera slows down in dim light."],
      ["Fewer hitches:", "Looks you scroll to are prepared in the background instead of freezing the camera."],
      ["Steadier recording:", "Fewer dropped frames in Android recordings, with even 24 fps pacing."],
      ["Smoother pinch zoom on iPhone:", "The picture now follows your fingers while the lens catches up, and pinching near the buttons no longer zooms the whole app."]
    ]
  },
  {
    build: 19,
    label: "v1.0.19",
    items: [
      ["Unlocked 60 fps live feed:", "Removed frame-drop throttling so 60 fps cameras stay crisp across Pix, Booth, Pro, and Video modes, with true 24.0 fps cadence only when explicitly chosen in Video mode."],
      ["Sensor-aware adaptive scaling:", "Adaptive preview resolution now matches your actual camera sensor framerate (60 fps vs 30 fps) so 30 fps selfie cameras stay sharp while heavy filters stay fluid."],
      ["Stability & race-condition fixes:", "Fixed instant Save/Share waiting for print frames, uploaded video frame watch, timer cancellation on dialog/mode switch, mic cleanup on failed recordings, Gallery swipe/delete leaks, and WebGL sync cleanup."]
    ]
  },
  {
    build: 18,
    label: "v1.0.18",
    items: [
      ["Fixed iOS video blur on FPS switch:", "Toggling 60 ↔ 24 fps or 720p ↔ 1080p now preserves full HD resolution and continuous autofocus instead of dropping to VGA on iPhone."]
    ]
  },
  {
    build: 17,
    label: "v1.0.17",
    items: [
      ["Optical Ultra-Wide & Telephoto zoom:", "Pinch and zoom buttons now engage your phone's real hardware lenses (0.5× Ultra-Wide, 1× Main, 2×/3×/5×/10× Telephoto) on supported iPhone and Android cameras, with smooth digital zoom beyond the lens max."]
    ]
  },
  {
    build: 16,
    label: "v1.0.16",
    items: [
      ["100% native Original camera:", "Original mode and hold-to-compare now display and capture the raw hardware camera feed directly, bypassing WebGL completely so iPhone & Android get true native color with zero filter bleed."],
      ["iPhone & PWA fixes:", "Fixed iOS WebKit WebGL2 video texture upload, stopped classifying iPhones as low-end devices, and ensured Home Screen web apps always pull fresh updates online."]
    ]
  },
  {
    build: 15,
    label: "v1.0.15",
    items: [
      ["Video quality & framerate:", "Choose 720p or 1080p and 24 or 60 fps for videos via the new Video-mode HUD pills or MENU → Settings → Video."],
      ["Fixed external photo upload:", "Prevented Android camera resume from interrupting photo/video picker imports and added full support for extensionless Android Photo Picker files."]
    ]
  },
  {
    build: 14,
    label: "v1.0.14",
    items: [
      ["Faster startup & smoother camera:", "Lazy-loaded block/emoji LUTs, zero-realloc WebGL frame uploads, and removed GPU-heavy live blur passes for silky performance on low-end phones."],
      ["Async thumbnails & smart scaling:", "Filter thumbnails now render off-thread for visible slots with instant tab-switch caching, while live preview auto-scales without touching full-res photo quality."],
      ["Lower battery & memory use:", "Pauses GPU rendering behind dialogs and idle photos, streams videos directly as Blobs in gallery storage, and uses adaptive recording bitrate."]
    ]
  },
  {
    build: 13,
    label: "v1.0.13",
    items: [
      ["Cumulative What's new:", "Skipping updates now lists every release you missed in between (newest first), instead of only the latest build."],
      ["Full release history:", "Open MENU → Settings → What's new anytime to browse the full scrollable update log."]
    ]
  },
  {
    build: 12,
    label: "v1.0.12",
    items: [
      ["Auto-save print frames:", "Auto-save to phone now applies your chosen default Stamp, Polaroid, or 35mm frame automatically."],
      ["Desktop centering & Android camera fix:", "Fixed active-filter centering offset on wide screens and prevented duplicate camera opens on first-launch permission prompts."],
      ["Settings reset polish:", "Resetting settings now resets your default print frame and restarts the viewfinder cleanly."]
    ]
  },
  {
    build: 11,
    label: "v1.0.11",
    items: [
      ["Active filter stays centered:", "Switching tabs keeps your active look centered, remembers scroll per tab, and renders visible thumbnails first."],
      ["Filter Strength slider (0–100%):", "Dial back the intensity of any of the 130+ filters right inside Adjust."],
      ["Hold-to-compare & Horizon level:", "Holding the viewfinder shows an ORIGINAL badge; enable the accelerometer Horizon level in Settings."],
      ["Keyboard shortcuts:", "Use Space to shoot, ←/→ to switch filters, F to flip, G for grid, and M for menu."]
    ]
  },
  {
    build: 10,
    label: "v1.0.10",
    items: [
      ["True Original camera:", "Direct single-pass raw feed with zero leftover filters and full resolution restored."],
      ["Fixed camera freeze on resume:", "Cleanly pauses and restarts the camera when backgrounding or reopening Pixelr."],
      ["Settings & in-app updates:", "New MENU → Settings & Updates for mirror selfies, photo quality, haptics, and 1-tap APK updates."]
    ]
  }
];
function readSeenBuild() {
  try {
    if (localStorage.seenBuild != null) return +localStorage.seenBuild || 0;
    const old = localStorage.seenUpdate;
    if (!old) return 0;
    const m = String(old).match(/^b(\d+)$/);
    if (m) return +m[1];
    if (old === "2026-12-24-r1") return 10;
    if (old === "2026-12-24-r2") return 12;
    return 0;
  } catch { return 0; }
}
function openWhatsNew(entries, markBuild = null, title = "What's new") {
  const bi = window.PIXELR_BUILD || { version: "1.0.0", build: 0 };
  $("wnTitle").textContent = title;
  $("wnVer").textContent = bi.build ? `v${bi.version}` : CHANGELOG[0].label;
  $("wnBody").replaceChildren(...entries.map(rel => {
    const box = document.createElement("div"); box.className = "wn-rel";
    const h = document.createElement("h3"); h.textContent = rel.label;
    const ul = document.createElement("ul");
    rel.items.forEach(([lead, body]) => {
      const li = document.createElement("li");
      const b = document.createElement("b"); b.textContent = lead + " ";
      li.append(b, document.createTextNode(body));
      ul.append(li);
    });
    box.append(h, ul);
    return box;
  }));
  $("whatsNew").onclose = () => {
    if (markBuild != null) { try { localStorage.seenBuild = String(markBuild); } catch { } }
    syncVolumeShutter();
    dirty = true;
  };
  $("wnClose").onclick = () => { sfx.click(); $("whatsNew").close(); };
  if (!$("whatsNew").open) { $("whatsNew").showModal(); syncVolumeShutter(); }
}
function maybeShowWhatsNew() {
  const bi = window.PIXELR_BUILD || { version: "1.0.0", build: 0 };
  const current = Math.max(bi.build || 0, CHANGELOG[0].build);
  const seen = readSeenBuild();
  if (seen >= current) return;
  // Fresh install shows only the latest entry; updaters see every skipped entry since `seen`
  const entries = seen > 0 ? CHANGELOG.filter(r => r.build > seen) : [CHANGELOG[0]];
  if (!entries.length) { try { localStorage.seenBuild = String(current); } catch { } return; }
  openWhatsNew(entries, current, entries.length > 1 ? `What's new (${entries.length} updates)` : "What's new");
}

function boot() { try { eng = new Engine(view); if (nat.ok) eng.keep = nat.keep; view.addEventListener("webglcontextrestored", () => { fed = []; levFresh = true; fitKey = ""; refreshThumbs(true); dirty = true; }); measureStage(); wakeTick(); openCamera(); loadPack().then(p => p && !packName && applyPack(p.tiles, p.name)).catch(() => { }); setTimeout(maybeShowWhatsNew, 450); } catch (e) { console.error(e); toast("This browser can't run the effects. Update it, or try Chrome or Safari.", 0); } }
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
