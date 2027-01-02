"use strict";
/* Camera hardware, zoom, tap to focus, composition grids and the adjust panel. Loaded after app.js. */

/* ---------- hardware controls, only where the phone's browser offers them ---------- */
const hw = { track: null, caps: {}, cons: {}, busy: false, again: false, zoom: 1, unit: 1, zMin: 1, zMax: 1, tele: false };
async function camPush() { if (!hw.track) return false; if (hw.busy) { hw.again = true; return true; } hw.busy = true; let ok = true;
  do { hw.again = false; const t = hw.track, want = { ...hw.cons }; if (!t) break; // closed while this was waiting
    const cons = { ...baseConstraints(), ...(Object.keys(want).length ? { advanced: [want] } : {}) };
    try { await t.applyConstraints(cons); } catch (e) { console.warn(e); ok = false; }
    if (t === hw.track && want.zoom !== undefined) await lensAt(t, t.getSettings?.().zoom ?? (ok ? want.zoom : hw.unit)); } while (hw.again);
  hw.busy = false; dirty = true; return ok; }
// hw.zoom is where the lens really is, never where we asked it to go: digital() makes up the rest, so the picture follows
// the fingers however slow the lens is. Frames already on their way still show the old lens, so let two go by first.
async function lensAt(t, raw) { const z = Math.max(hw.zMin, Math.min(hw.zMax, raw / hw.unit)); if (Math.abs(z - hw.zoom) < .005) return;
  if (nat.on) { hw.zoom = z; dirty = true; return; } // the Android app matches every frame to its lens itself
  const from = seen, until = performance.now() + 150; while (seen < from + 2 && performance.now() < until) await new Promise(r => setTimeout(r, 8));
  if (t === hw.track) { hw.zoom = z; dirty = true; } }
function camSet(o) { for (const k in o) o[k] === undefined ? delete hw.cons[k] : hw.cons[k] = o[k]; return camPush(); }
const has = (k, v) => Array.isArray(hw.caps[k]) && hw.caps[k].includes(v);
const range = k => { const c = hw.caps[k]; return c && typeof c === "object" && c.max > c.min ? c : null; };
function camReady(track) { hw.track = track; hw.caps = track?.getCapabilities?.() || {}; hw.cons = {}; hw.zoom = 1;
  const z = range("zoom"), s = track?.getSettings?.() || {};
  // Detect hardware 1x unit: Android percentage (>=10), iOS multi-cam (min=1, default 1x=2), or standard (1)
  hw.unit = !z ? 1 : z.min >= 10 ? z.min : (z.min === 1 && s.zoom > 1.2 && s.zoom <= 2.5) ? s.zoom : 1;
  hw.zMin = z ? z.min / hw.unit : 1;
  hw.zMax = z ? z.max / hw.unit : 1;
  hw.tele = nat.on && (nat.info.lenses || []).some(r => r >= 1.8);
  st.meter = 1;
  if (z) hw.cons.zoom = Math.min(z.max, Math.max(z.min, hw.unit));
  if (has("focusMode", "continuous")) hw.cons.focusMode = "continuous";
  if (has("exposureMode", "continuous")) hw.cons.exposureMode = "continuous";
  if (Object.keys(hw.cons).length) camPush(); pro = {}; proFrom = s; lastHwZoomSent = hw.cons.zoom || 0; resetZoom(); if (!$("adjbox").hidden) buildKnobs(); skyReady(); }

/* ---------- hybrid optical + digital zoom ----------
   Uses real hardware lens zoom (Ultra-Wide <1x, Main 1x, Telephoto 2x/3x/5x+ on iOS & Android)
   across [hw.zMin, hw.zMax] with zero digital overlap, and seamlessly adds digital crop beyond hw.zMax. */
const hasHwZoom = () => st.screen === "camera" && !!range("zoom") && hw.zMax > hw.zMin;
const wide = () => st.screen === "camera" && hw.zMin < .95 ? hw.zMin : 0;
const zMin = () => nat.widest?.() || wide() || 1, zMax = () => st.screen !== "camera" ? 10 : hw.tele ? 30 : Math.max(10, Math.min(20, Math.round(hw.zMax))); // a telephoto still has detail to enlarge where the main lens has none; Safari stops its lens at 10
const digital = () => Math.max(1, st.zoom / (st.screen === "camera" ? hw.zoom : 1));
let zoomRun = 0, lastHwZoomSent = 0, lensT = 0, lensSentAt = 0, lensRaw = 1;
// zooming in is shown digitally at once and the lens follows when the fingers settle; zooming out past the lens needs the lens now
function moveLens(raw) {
  clearTimeout(lensT);
  const send = () => { lensSentAt = performance.now(); lastHwZoomSent = raw; if (pro.zoom !== undefined) pro.zoom = raw; camSet({ zoom: raw }); };
  if (nat.on) { // while zooming out, the lens goes a little wider than asked, so the picture can keep shrinking evenly between its steps
    const send = v => { lensSentAt = performance.now(); lastHwZoomSent = v; if (pro.zoom !== undefined) pro.zoom = raw; camSet({ zoom: v }); };
    const out = raw < lensRaw, ahead = +Math.max(range("zoom").min, raw >= 1 ? Math.max(1, raw * .8) : raw * .8).toFixed(4); lensRaw = raw;
    if (out && ahead < lastHwZoomSent * .95 && performance.now() - lensSentAt > 60) send(ahead);
    if (Math.abs(raw - lastHwZoomSent) > .01) lensT = setTimeout(send, 160, raw); return;
  }
  if (Math.abs(raw - lastHwZoomSent) < Math.max(range("zoom").step || .01, .02)) return;
  const wait = raw / hw.unit < hw.zoom - .005 ? 120 - (performance.now() - lensSentAt) : 140;
  if (wait <= 0) send(); else lensT = setTimeout(send, wait);
}
function setZoom(v, fromPro = false) {
  st.zoom = Math.min(zMax(), Math.max(zMin(), v));
  if (st.zoom <= 1) st.pan = [0, 0];
  if (hasHwZoom()) {
    const z = range("zoom");
    const wantLens = Math.min(hw.zMax, Math.max(hw.zMin, st.zoom));
    let raw = wantLens * hw.unit;
    if (z.step > 0) raw = z.min + Math.round((raw - z.min) / z.step) * z.step;
    raw = +Math.min(z.max, Math.max(z.min, raw)).toFixed(4);
    if (fromPro) clearTimeout(lensT); else moveLens(raw);
  } else {
    hw.zoom = 1;
  }
  $("zoom").textContent = +st.zoom.toFixed(1) + "×";
  $("zoom").setAttribute("aria-label", `Zoom, now ${st.zoom.toFixed(1)} times`);
  if (!fromPro && !$("adjbox").hidden && knob === "zoom") syncKnob();
  touched = performance.now(); dirty = true;
}
function resetZoom() { zoomRun++; st.pan = [0, 0]; setZoom(1); }
// hardware optical steps switch cleanly without intermediate constraint spam; digital-only smoothly eases
function zoomTo(v) {
  const run = ++zoomRun, a = st.zoom, t0 = performance.now();
  if (calm || (!nat.on && hasHwZoom() && v <= hw.zMax + .05 && a <= hw.zMax + .05)) return setZoom(v);
  const f = now => { if (run !== zoomRun) return; const t = Math.min(1, Math.max(0, (now - t0) / 180)); setZoom(a * (v / a) ** (1 - (1 - t) ** 3)); if (t < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
$("zoom").onclick = () => {
  if (st.trail) return; // a long exposure is adding up frames, which must all show the same view
  const base = [...(wide() ? [wide()] : []), 1, 2, 3, 5];
  if (hw.tele || hasHwZoom() && hw.zMax >= 9.5) base.push(10); if (hw.tele) base.push(20);
  const next = base.find(v => v > st.zoom + .05) ?? base[0];
  sfx.zoom(next > st.zoom); zoomTo(next);
};
const middle = () => { const p = [...fingers.values()], r = view.getBoundingClientRect(); return [((p[0].x + p[1].x) / 2 - r.left) / r.width, ((p[0].y + p[1].y) / 2 - r.top) / r.height]; };
function pinch() { if (st.trail) return; const [d0, z0, m0, c0] = g.pinch; setZoom(z0 * gap() / d0); if (st.screen === "camera" || st.zoom <= 1) return;
  // on uploads, keep the spot between your fingers under your fingers
  const b = framing(true).crop, m = middle(); st.pan = [0, 1].map(i => { const w = b[i + 2] / st.zoom, at = c0[i] + m0[i] * c0[i + 2] - m[i] * w; return Math.max(-1, Math.min(1, (at - b[i]) / ((b[i + 2] - w) / 2) - 1)); }); }

/* ---------- touch: tap to focus, pinch to zoom, drag to move, swipe to change, hold to compare ---------- */
const fingers = new Map(); let g = null, lastTap = { at: 0, x: 0, y: 0 }, focusLiveUntil = 0; const stageEl = $("stage");
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
// st.meter is a gamma, so a smaller number is a brighter picture; the bar fills up as it gets brighter
const expPct = () => Math.max(0, Math.min(100, ((1.85 - st.meter) / (1.85 - 0.45)) * 100));
function syncExpFill() { const pct = expPct(); const f = $("expFill"); if (f) f.style.height = pct + "%"; }
stageEl.addEventListener("pointerdown", e => { if (e.target.closest("button,#camMenu") || !ready() || st.trail) return; setMenu(false);
  // a first finger means none were down: forget any touch the phone never told us had ended
  if (e.isPrimary && fingers.size) { fingers.clear(); clearTimeout(g?.hold); g = null; st.peek = false; $("peekBadge").hidden = true; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 1) g = { x: e.clientX, y: e.clientY, at: performance.now(), pan: [...st.pan], meter0: st.meter, hold: setTimeout(() => { if (g) { g.used = true; st.peek = true; $("peekBadge").hidden = false; sfx.vibe("tick"); dirty = true; } }, 420) };
  else if (g && fingers.size === 2) { clearTimeout(g.hold); st.peek = false; $("peekBadge").hidden = true; g.used = true; zoomRun++; g.pinch = [gap(), st.zoom, middle(), framing().crop]; } });
addEventListener("pointermove", e => { if (!g || !fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (g.pinch && fingers.size === 2) return pinch(); if (g.pinch) return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (Math.hypot(dx, dy) > 12 && !st.peek) {
    clearTimeout(g.hold); g.moved = true; touched = performance.now();
    // Vertical drag after tap-to-focus adjusts viewfinder exposure: up is brighter, down is darker
    if (st.screen === "camera" && (g.expDrag || (performance.now() < focusLiveUntil && Math.abs(dy) > Math.abs(dx) * 1.35))) {
      g.expDrag = g.used = true;
      st.meter = Math.max(0.45, Math.min(1.85, g.meter0 + dy / 220));
      focusLiveUntil = performance.now() + 3500;
      $("focus").classList.add("exp-drag");
      syncExpFill(); sfx.dial(expPct());
      clearTimeout(meterT); meterT = setTimeout(() => { st.meter = 1; }, 16000);
      dirty = true; return;
    }
    if (st.screen !== "camera" && st.zoom > 1 && !g.pinch) { g.used = true; const r = view.getBoundingClientRect(), k = 2 / (digital() - 1); st.pan = [g.pan[0] - dx / r.width * k, g.pan[1] - dy / r.height * k].map(v => Math.max(-1, Math.min(1, v))); dirty = true; }
  } });
function lift(e) { if (!fingers.delete(e.pointerId) || !g || fingers.size) return; const q = g; g = null; clearTimeout(q.hold); if (st.peek) { st.peek = false; $("peekBadge").hidden = true; dirty = true; }
  if (q.expDrag) { const box = $("focus"); box.classList.remove("exp-drag", "on"); void box.offsetWidth; box.classList.add("on"); return; }
  if (q.used || e.type !== "pointerup" || astroOn()) return; // Astro has no filters to swipe, and its focus stays put
  const dx = e.clientX - q.x, dy = e.clientY - q.y;
  if (q.moved) { if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { const l = looksIn(st.cat === "Favs" ? "Favs" : st.fx === FX[0] ? st.cat : st.fx.cat); if (l.length) choose(l[(l.indexOf(st.fx) + (dx < 0 ? 1 : -1) + l.length) % l.length]); } }
  else if (st.screen === "camera") {
    const now = performance.now();
    if (!rec && now - lastTap.at < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 38 && $("flip").style.visibility !== "hidden") {
      lastTap = { at: 0, x: 0, y: 0 };
      $("flip").click();
      return;
    }
    lastTap = { at: now, x: e.clientX, y: e.clientY };
    focusAt(e.clientX, e.clientY);
  } }
addEventListener("pointerup", lift); addEventListener("pointercancel", lift); stageEl.addEventListener("contextmenu", e => e.preventDefault());
// iPhone: a pinch that starts on the buttons would zoom the whole app page; only a finished photo may be pinched that way
for (const t of ["gesturestart", "gesturechange"]) document.addEventListener(t, e => { if (!e.target.closest?.("#shot")) e.preventDefault(); }, { passive: false });
stageEl.addEventListener("wheel", e => { e.preventDefault(); if (!ready() || st.trail) return; zoomRun++; setZoom(st.zoom * Math.exp(-e.deltaY * .0016)); }, { passive: false });

let focusT, meterT;
function focusAt(X, Y) { const r = view.getBoundingClientRect(); let a = (X - r.left) / r.width, b = (Y - r.top) / r.height; if (a < 0 || b < 0 || a > 1 || b > 1) return;
  if (st.fx.base === "fisheye" || st.fx.id === "fisheye") [a, b] = unbend(a, b, r.width / r.height, colsFor(st.fx), st.strength / 100);
  sfx.focus(); focusLiveUntil = performance.now() + 4000;
  const s = stageEl.getBoundingClientRect(), box = $("focus"), c = framing().crop, x = c[0] + a * c[2], y = c[1] + b * c[3]; box.style.left = X - s.left + "px"; box.style.top = Y - s.top + "px"; box.classList.remove("exp-drag", "on"); void box.offsetWidth; box.classList.add("on"); clearTimeout(focusT);
  // brighten or darken for the tapped spot, unless the camera can do that itself
  const point = !!navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest && (has("focusMode", "single-shot") || has("focusMode", "continuous")); clearTimeout(meterT);
  const meters = point && (has("exposureMode", "single-shot") || has("exposureMode", "continuous")) && !pro.iso && !pro.exposureTime;
  if (!meters) { const [w, h] = dims(src()), k = Math.min(w, h) * .14 / digital(); px.drawImage(src(), Math.max(0, x * w - k / 2), Math.max(0, y * h - k / 2), k, k, 0, 0, 48, 48); const d = px.getImageData(0, 0, 48, 48).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += (.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]) / 587520;
    m = Math.min(.93, Math.max(.04, m)); st.meter = Math.min(1.7, Math.max(.45, 1 + (Math.log(.46) / Math.log(m) - 1) * .7)); meterT = setTimeout(() => { st.meter = 1; }, 12000); } else st.meter = 1;
  syncExpFill();
  if (point) { delete pro.focusDistance; camSet({ focusDistance: undefined, pointsOfInterest: [{ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }], focusMode: has("focusMode", "single-shot") ? "single-shot" : "continuous", ...(meters ? { exposureMode: has("exposureMode", "single-shot") ? "single-shot" : "continuous" } : {}) });
    focusT = setTimeout(() => { if (st.screen === "camera" && !pro.focusDistance) camSet({ pointsOfInterest: undefined, ...(has("focusMode", "continuous") ? { focusMode: "continuous" } : {}), ...(meters && !pro.iso && !pro.exposureTime && has("exposureMode", "continuous") ? { exposureMode: "continuous" } : {}) }); }, 6000); if (!$("adjbox").hidden) syncKnob(); } }

/* ---------- composition grids: on screen only, never saved ---------- */
const GRIDS = ["Off", "Thirds", "Golden ratio", "Golden spiral", "Spiral, flipped", "Golden triangles", "Diagonals", "Square", "Center"];
let gridAt = "";
function drawGrid() { const W = parseFloat(view.style.width) || 0, H = parseFloat(view.style.height) || 0, key = !ready() ? "" : [st.grid, W, H].join(); if (key === gridAt) return; gridAt = key; const el = $("grid"); el.style.width = W + "px"; el.style.height = H + "px"; el.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const l = (a, b, c, d) => `M${a * W} ${b * H}L${c * W} ${d * H}`, cross = v => v.map(t => l(t, 0, t, 1) + l(0, t, 1, t)).join(""), f = .381966; let p = "";
  if (key) switch (st.grid) {
    case 1: p = cross([1 / 3, 2 / 3]); break; case 2: p = cross([f, 1 - f]); break; case 3: case 4: p = spiral(W, H, st.grid === 4); break;
    case 5: { const k = W * W / (W * W + H * H); p = l(0, 1, 1, 0) + l(0, 0, 1 - k, k) + l(1, 1, k, 1 - k); break; }
    case 6: { const m = Math.min(W, H); p = `M0 0L${m} ${m}M${W} 0L${W - m} ${m}M0 ${H}L${m} ${H - m}M${W} ${H}L${W - m} ${H - m}`; break; }
    case 7: p = cross([.25, .5, .75]); break; case 8: { const s = Math.min(W, H) * .07; p = l(.5, 0, .5, 1) + l(0, .5, 1, .5) + `M${W / 2 - s} ${H / 2 - s}h${2 * s}v${2 * s}h${-2 * s}z`; } }
  el.innerHTML = `<path d="${p}" class="under"/><path d="${p}"/>`; }
function spiral(W, H, flip) { const tall = H > W, PHI = 1.618034; let x = 0, y = 0, w = PHI, h = 1, d = ""; const P = (a, b) => { a /= PHI; if (flip) { a = 1 - a; } return tall ? `${b * W} ${a * H}` : `${a * W} ${b * H}`; }, sx = tall ? W : W / PHI, sy = tall ? H / PHI : H, sw = tall === flip ? 1 : 0;
  for (let i = 0; i < 9; i++) { const k = i % 4, s = Math.min(w, h), arc = (a, b, c, e) => d += `M${P(a, b)}A${s * sx} ${s * sy} 0 0 ${sw} ${P(c, e)}`, cut = (a, b, c, e) => d += `M${P(a, b)}L${P(c, e)}`;
    if (k === 0) { arc(x, y + h, x + s, y); cut(x + s, y, x + s, y + h); x += s; w -= s; } else if (k === 1) { arc(x, y, x + s, y + s); cut(x, y + s, x + w, y + s); y += s; h -= s; }
    else if (k === 2) { arc(x + w, y, x + w - s, y + s); cut(x + w - s, y, x + w - s, y + h); w -= s; } else { arc(x + w, y + h, x, y + h - s); cut(x, y + h - s, x + w, y + h - s); h -= s; } } return d; }
GRIDS.forEach((n, i) => { const b = document.createElement("button"); b.textContent = n; b.onclick = () => { sfx.click(); st.grid = i; $("gridmenu").hidden = true; markGrid(); drawGrid(); try { localStorage.grid = i; } catch { } }; $("gridmenu").append(b); });
function markGrid() { [...$("gridmenu").children].forEach((b, i) => b.setAttribute("aria-pressed", i === st.grid)); $("gridBtn").setAttribute("aria-pressed", st.grid > 0); syncMenuDot(); }
$("gridBtn").onclick = () => { sfx.click(); $("gridmenu").hidden = !$("gridmenu").hidden; };
try { st.grid = +localStorage.grid % GRIDS.length || 0; } catch { } markGrid();

/* ---------- adjust panel; in Pro mode the camera's own controls come first ---------- */
let pro = {}, proFrom = {}, knob = "bright";
const signed = v => (v > 50 ? "+" : "") + Math.round(v - 50), plain = v => String(Math.round(v));
const SOFTWARE = [["strength", "Strength", v => Math.round(v) + "%"], ["size", "Size", signed], ["bright", "Brightness", signed], ["contrast", "Contrast", signed], ["highs", "Highlights", signed], ["shadows", "Shadows", signed], ["temp", "Warmth", signed], ["tint", "Tint", signed], ["color", "Color", signed], ["sharp", "Sharpness", plain], ["fade", "Fade", plain], ["grain", "Grain", plain], ["vignette", "Vignette", plain], ["flare", "Flare", plain]];
const HARDWARE = [
  ["iso", "ISO", v => Math.round(v), true, { exposureMode: "manual" }, "exposureMode"], ["exposureTime", "Shutter", v => v < 5000 ? `1/${Math.max(1, Math.round(10000 / v))} s` : (v / 10000).toFixed(1) + " s", true, { exposureMode: "manual" }, "exposureMode"],
  ["focusDistance", "Focus", v => v < 1 ? `${Math.round(v * 100)} cm` : v > 50 ? "Far" : v.toFixed(1) + " m", true, { focusMode: "manual" }, "focusMode"], ["colorTemperature", "White balance", v => Math.round(v) + " K", false, { whiteBalanceMode: "manual" }, "whiteBalanceMode"], ["exposureCompensation", "Exposure", v => (v > 0 ? "+" : "") + v.toFixed(1) + " EV", false, {}, null],
  ["zoom", "Lens zoom", v => (v / hw.unit).toFixed(1) + "×", true, {}, null]];
const hwKnobs = () => st.screen === "camera" ? HARDWARE.filter(([k, , , , , mode]) => range(k) && (!mode || has(mode, "manual"))) : [];
const logs = k => range(k).min > 0 && HARDWARE.find(h => h[0] === k)[3];
const toVal = (k, t) => { const { min, max } = range(k); t /= 100; return logs(k) ? min * (max / min) ** t : min + (max - min) * t; }, toPos = (k, v) => { const { min, max } = range(k); v = Math.min(max, Math.max(min, v)); return 100 * (logs(k) ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min)); };
function buildKnobs() { const list = [...(st.mode === "pro" ? hwKnobs() : []), ...SOFTWARE.filter(([k]) => (k !== "size" || st.fx.cols) && (k !== "strength" || st.fx !== FX[0]))]; if (!list.some(k => k[0] === knob)) knob = list.find(k => k[0] === "strength") && st.mode !== "pro" ? "strength" : list.find(k => k[0] === "bright") && st.mode !== "pro" ? "bright" : list[0][0];
  $("knobs").replaceChildren(...list.map(([k, n]) => { const b = document.createElement("button"); b.dataset.k = k; b.textContent = n; b.onclick = () => { sfx.tick(true); knob = k; syncKnob(); b.scrollIntoView({ inline: "center", block: "nearest" }); }; return b; })); syncKnob(); }
function syncKnob() { const h = hwKnobs().find(k => k[0] === knob), s = SOFTWARE.find(k => k[0] === knob); let pos, text, auto = false;
  if (h) { const now = proFrom[knob]; auto = pro[knob] === undefined; const v = pro[knob] ?? now ?? toVal(knob, 50); pos = toPos(knob, v); text = auto ? "Auto" : h[2](v); } else { pos = knob === "strength" ? st.strength : knob === "size" ? sizeOf(st.fx) : st.adj[knob]; text = s[2](pos); }
  $("dial").value = pos; $("dial").style.setProperty("--pct", pos + "%"); $("dial").step = h ? .5 : 1; $("dial").setAttribute("aria-label", (h || s)[1]); $("dial").setAttribute("aria-valuetext", text); $("dialVal").textContent = text; $("aReset").textContent = h ? "Auto" : "Reset"; $("aReset").disabled = h ? auto : false;
  for (const b of $("knobs").children) { const k = b.dataset.k, on = k === knob; b.setAttribute("aria-pressed", on); b.classList.toggle("set", pro[k] !== undefined || (k === "strength" ? st.strength !== 100 : k === "size" ? (sizeOf(st.fx)) !== 50 : k in S0 && st.adj[k] !== S0[k])); }
  $("proNote").hidden = !(st.mode === "pro" && st.screen === "camera" && !hwKnobs().length); }
$("dial").oninput = e => { const v = +e.target.value, h = hwKnobs().find(k => k[0] === knob); sfx.dial(v); if (h) { pro[knob] = toVal(knob, v); if (knob === "zoom") { lastHwZoomSent = pro.zoom; setZoom(pro.zoom / hw.unit, true); } const o = { ...h[4], [knob]: pro[knob] };
    if (h[5] === "exposureMode") for (const k of ["iso", "exposureTime"]) if (range(k)) { const s = pro[k] ?? proFrom[k]; if (s) o[k] = s; } if (h[5] === "focusMode") { clearTimeout(focusT); o.pointsOfInterest = undefined; } camSet(o); }
  else if (knob === "strength") st.strength = v; else if (knob === "size") st.sizes[st.fx.id] = v; else st.adj[knob] = v; dirty = true; syncKnob(); };
$("aReset").onclick = () => { sfx.click(); const h = hwKnobs().find(k => k[0] === knob); if (h) { const o = { [knob]: undefined }; delete pro[knob]; if (h[5] === "exposureMode") { delete pro.iso; delete pro.exposureTime; o.iso = o.exposureTime = undefined; } if (h[5]) o[h[5]] = has(h[5], "continuous") ? "continuous" : undefined; else o[knob] = knob === "zoom" ? Math.min(range("zoom").max, Math.max(range("zoom").min, hw.unit)) : Math.min(range(knob).max, Math.max(range(knob).min, 0)); if (knob === "zoom") { lastHwZoomSent = o.zoom; setZoom(1, true); } camSet(o); }
  else if (knob === "strength") st.strength = st.fx.strength ?? 100; else if (knob === "size") delete st.sizes[st.fx.id]; else st.adj[knob] = S0[knob]; dirty = true; syncKnob(); };
function showAdj(on) { if (typeof stampUi !== "undefined") stampUi.hide(); $("huebox").hidden = true; $("hueBtn").setAttribute("aria-expanded", false); $("adjbox").hidden = !on; $("fxbox").hidden = on; $("adjust").setAttribute("aria-pressed", on); if (on) buildKnobs(); }
$("adjust").onclick = () => { sfx.click(); showAdj($("adjbox").hidden); }; $("aDone").onclick = () => { sfx.click(); showAdj(false); refreshThumbs(); };
function resetProHw() {
  if (!Object.keys(pro).length && !hw.cons.pointsOfInterest) return;
  pro = {};
  hw.cons = { ...(hw.cons.zoom ? { zoom: hw.cons.zoom } : {}), ...(hw.cons.torch !== undefined ? { torch: hw.cons.torch } : {}) };
  for (const k of ["focusMode", "exposureMode", "whiteBalanceMode"]) if (has(k, "continuous")) hw.cons[k] = "continuous";
  if (range("exposureCompensation")) hw.cons.exposureCompensation = Math.max(0, range("exposureCompensation").min);
  camPush();
}
$("aAll").onclick = () => { sfx.click(); const f = st.fx; st.adj = { ...S0, ...f.adj }; st.strength = f.strength ?? 100; delete st.sizes[f.id]; wheel.reset(); if (st.mode === "pro" && Object.keys(pro).length) resetProHw(); dirty = true; syncKnob(); };

/* accelerometer-powered pixel horizon level (decoupled from 60-200Hz sensor events via rAF) */
let horOn = false, horAng = 0, horShown = 999, horLevel = false, horRaf = 0;
const horEl = $("horizon"), horSpan = horEl.firstChild;
function flushHorizon() {
  horRaf = 0;
  if (!horOn) return;
  if (Math.abs(horAng - horShown) >= 0.2) {
    horShown = horAng;
    horSpan.style.transform = `rotate(${horAng.toFixed(1)}deg)`;
  }
  const lvl = Math.abs(horAng) <= 1.5;
  if (lvl !== horLevel) { horLevel = lvl; horEl.classList.toggle("level", lvl); }
}
function onMotion(e) {
  const g = e.accelerationIncludingGravity;
  if (!g || g.x == null || g.y == null) return;
  const oa = screen.orientation?.angle || 0;
  let ax = g.x, ay = g.y;
  if (oa === 90) { [ax, ay] = [-g.y, g.x]; }
  else if (oa === 270) { [ax, ay] = [g.y, -g.x]; }
  else if (oa === 180) { ax = -g.x; ay = -g.y; }
  if (ax * ax + ay * ay < 4.84) return; // flat on table: hold angle
  let tilt = Math.atan2(ax, ay) * 57.2957795;
  if (tilt > 45) tilt = 45; else if (tilt < -45) tilt = -45;
  horAng += (tilt - horAng) * 0.22;
  if (!horRaf) horRaf = requestAnimationFrame(flushHorizon);
}
function syncHorizon(allow = true) {
  const show = allow && st.horizon && st.screen === "camera";
  horEl.hidden = !show;
  if (show && !horOn) { addEventListener("devicemotion", onMotion, { passive: true }); horOn = true; }
  else if (!show && horOn) { removeEventListener("devicemotion", onMotion); horOn = false; if (horRaf) { cancelAnimationFrame(horRaf); horRaf = 0; } }
}
syncHorizon();

/* live brightness graph for Pro mode (reusable bins + cached 2D context: zero GC) */
const histoBins = new Uint16Array(64), histoCtx = $("histo").getContext("2d");
function histogram(v) {
  histoBins.fill(0);
  for (let i = 0; i < v.length; i++) { const b = v[i] >> 2; histoBins[b > 63 ? 63 : b < 0 ? 0 : b]++; }
  // 3rd largest bin without sorting/allocating
  let m1 = 0, m2 = 0, m3 = 0;
  for (let i = 0; i < 64; i++) { const a = histoBins[i]; if (a >= m1) { m3 = m2; m2 = m1; m1 = a; } else if (a >= m2) { m3 = m2; m2 = a; } else if (a > m3) m3 = a; }
  const m = m3 > 12 ? m3 : 12, x = histoCtx;
  x.clearRect(0, 0, 128, 48); x.fillStyle = "#fff";
  for (let i = 0; i < 64; i++) { const h = Math.min(46, histoBins[i] / m * 44); if (h >= 0.5) x.fillRect(i * 2, 48 - h, 2, h); }
  if (histoBins[63] > 90) { x.fillStyle = "#ff6a55"; x.fillRect(122, 0, 6, 6); }
  if (histoBins[0] > 90) { x.fillStyle = "#6fb7ff"; x.fillRect(0, 0, 6, 6); }
}
boot();
