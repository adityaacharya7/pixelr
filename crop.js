"use strict";
/* Turn, straighten and crop a pix in the editor. Works on the opened picture itself, before any filter, and always from the original, so
   opening it again carries on where you were instead of cropping a crop. Loaded after layout.js. */
const cropper = (() => {
  const box = $("cropBox"), cv = $("cropView"), x = cv.getContext("2d"), SIDES = [["Free", 0], ["Original", -1], ["1:1", 1], ["4:5", 4 / 5], ["3:4", 3 / 4], ["4:3", 4 / 3], ["9:16", 9 / 16], ["16:9", 16 / 9]];
  const fresh = () => ({ turn: 0, flip: false, angle: 0, side: 0, rect: null, want: null });
  // raw: the picture as it was opened. made: what the last crop turned it into. S: the choices shown now, kept: those behind made
  let raw = null, made = null, small = null, kept = null, S = fresh(), at = { k: 1, x: 0, y: 0 }, hold = null, due = 0;
  const size = () => S.turn % 2 ? [raw.height, raw.width] : [raw.width, raw.height], lim = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- the frame. Positions are in pixels of the turned picture; straightening tilts the picture under a level frame ---------- */
  function inside([l, t, w, h]) {
    const [W, H] = size(), a = -S.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), m = S.angle ? -.8 : .01; // tilted, the outermost pixels are half empty
    return [[l, t], [l + w, t], [l, t + h], [l + w, t + h]].every(([p, q]) => { const u = p - W / 2, v = q - H / 2; return Math.abs(u * c - v * s) <= W / 2 + m && Math.abs(u * s + v * c) <= H / 2 + m; });
  }
  // as far from a towards b as the picture reaches. What fits is one convex shape, so there is a single last point
  function toward(a, b) { if (inside(b)) return b; let lo = 0, hi = 1; const mix = t => a.map((v, i) => v + (b[i] - v) * t); for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (inside(mix(m))) lo = m; else hi = m; } return mix(lo); }
  // shrinks the frame towards the middle of the picture until no empty corner shows
  function settle() { const [W, H] = size(); S.rect = toward([W / 2, H / 2, 0, 0], S.want); }
  const ratio = () => { const [W, H] = size(), v = SIDES[S.side][1]; return v < 0 ? W / H : v; };
  function whole() { const [W, H] = size(), r = ratio() || W / H, w = Math.min(W, H * r), h = w / r; S.want = [(W - w) / 2, (H - h) / 2, w, h]; settle(); }

  /* ---------- drawing ---------- */
  function draw(c, img, k) { const [W, H] = size(); c.translate(W / 2 * k, H / 2 * k); c.rotate(S.angle * Math.PI / 180); c.scale(S.flip ? -1 : 1, 1); c.rotate(S.turn * Math.PI / 2); c.drawImage(img, -raw.width / 2 * k, -raw.height / 2 * k, raw.width * k, raw.height * k); }
  function show() { due = 0; if (!box.open) return;
    const b = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), [W, H] = size(), pad = 22; if (!b.width) return;
    if (cv.width !== Math.round(b.width * d) || cv.height !== Math.round(b.height * d)) { cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); }
    const k = Math.min((b.width - pad * 2) / W, (b.height - pad * 2) / H); at = { k, x: (b.width - W * k) / 2, y: (b.height - H * k) / 2 };
    const [l, t, w, h] = S.rect.map((v, i) => v * k + (i === 0 ? at.x : i === 1 ? at.y : 0));
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, b.width, b.height); x.imageSmoothingQuality = "high"; x.save(); x.translate(at.x, at.y); draw(x, small, k); x.restore();
    x.fillStyle = "rgba(13,16,20,.68)"; x.beginPath(); x.rect(0, 0, b.width, b.height); x.rect(l, t, w, h); x.fill("evenodd");
    const n = hold?.kind === "angle" ? 6 : 3; x.lineWidth = 1; x.strokeStyle = "rgba(255,255,255,.38)"; x.beginPath(); for (let i = 1; i < n; i++) { x.moveTo(l + w * i / n, t); x.lineTo(l + w * i / n, t + h); x.moveTo(l, t + h * i / n); x.lineTo(l + w, t + h * i / n); } x.stroke();
    x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.strokeRect(l, t, w, h);
    x.strokeStyle = "#f5c542"; x.lineWidth = 4; x.beginPath(); const e = Math.min(20, w / 3, h / 3);
    for (const [p, q, i, j] of [[l, t, 1, 1], [l + w, t, -1, 1], [l, t + h, 1, -1], [l + w, t + h, -1, -1]]) { x.moveTo(p + i * e, q); x.lineTo(p, q); x.lineTo(p, q + j * e); } x.stroke(); }
  const again = () => { due ||= requestAnimationFrame(show); };
  function sync() { again();
    const a = $("cropAngle"); a.value = S.angle; a.style.setProperty("--pct", (S.angle + 45) / .9 + "%"); $("cropDeg").textContent = `${S.angle > 0 ? "+" : ""}${+S.angle.toFixed(1)}°`; a.setAttribute("aria-valuetext", $("cropDeg").textContent);
    [...$("cropSides").children].forEach((b, i) => b.setAttribute("aria-pressed", i === S.side)); $("cropSize").textContent = `${Math.round(S.rect[2])} × ${Math.round(S.rect[3])}`; }

  /* ---------- fingers ---------- */
  function grab(px, py) { const [l, t, w, h] = S.rect.map((v, i) => v * at.k + (i === 0 ? at.x : i === 1 ? at.y : 0)), near = (a, b) => Math.abs(a - b) < 26, mid = (v, a, n) => v > a - 26 && v < a + n + 26;
    let sx = 0, sy = 0; const nx = near(px, l) && near(px, l + w) ? (px < l + w / 2 ? -1 : 1) : near(px, l) ? -1 : near(px, l + w) ? 1 : 0, ny = near(py, t) && near(py, t + h) ? (py < t + h / 2 ? -1 : 1) : near(py, t) ? -1 : near(py, t + h) ? 1 : 0;
    if (nx && mid(py, t, h)) sx = nx; if (ny && mid(px, l, w)) sy = ny;
    if (sx || sy) return !ratio() || sx && sy ? { kind: "size", sx, sy } : { kind: "move" }; // with a fixed shape only the corners resize
    return px > l && px < l + w && py > t && py < t + h ? { kind: "move" } : null; }
  cv.addEventListener("pointerdown", e => { if (hold) return; const b = cv.getBoundingClientRect(), g = grab(e.clientX - b.left, e.clientY - b.top); if (!g) return; hold = { ...g, id: e.pointerId, x: e.clientX, y: e.clientY, from: [...S.rect] }; try { cv.setPointerCapture(e.pointerId); } catch { } sfx.vibe("tick"); again(); });
  cv.addEventListener("pointermove", e => { if (hold?.id !== e.pointerId) return; const dx = (e.clientX - hold.x) / at.k, dy = (e.clientY - hold.y) / at.k, [l, t, w, h] = hold.from, least = Math.min(48 / at.k, w, h), r = ratio();
    if (hold.kind === "move") S.rect = toward(toward(S.rect, [l + dx, S.rect[1], w, h]), [l + dx, t + dy, w, h]).map((v, i) => i > 1 ? hold.from[i] : v);
    else if (r) { const wide = lim(Math.abs(dx) > Math.abs(dy) * r ? w + dx * hold.sx : w + dy * hold.sy * r, Math.max(least, least * r), 1e5), high = wide / r; S.rect = toward(hold.from, [hold.sx < 0 ? l + w - wide : l, hold.sy < 0 ? t + h - high : t, wide, high]); }
    else { const nw = hold.sx ? Math.max(least, w + dx * hold.sx) : w, nh = hold.sy ? Math.max(least, h + dy * hold.sy) : h, nl = hold.sx < 0 ? l + w - nw : l, nt = hold.sy < 0 ? t + h - nh : t; S.rect = toward(toward(hold.from, [nl, t, nw, h]), [nl, nt, nw, nh]); }
    sync(); });
  const drop = e => { if (hold?.id !== e.pointerId) return; hold = null; S.want = [...S.rect]; again(); }; cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);

  /* ---------- buttons ---------- */
  SIDES.forEach(([n], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.onclick = () => { sfx.tick(true); S.side = i; if (i) whole(); b.scrollIntoView({ inline: "center", block: "nearest" }); sync(); }; $("cropSides").append(b); });
  $("cropAngle").oninput = e => { let v = +e.target.value; if (Math.abs(v) < .8) v = 0; if (!hold) hold = { kind: "angle" }; S.angle = v; settle(); sfx.dial((v + 45) / .9); sync(); };
  $("cropAngle").onchange = () => { if (hold?.kind === "angle") hold = null; again(); };
  function spin(d) { const [W, H] = size(), on = ([l, t, w, h]) => d > 0 ? [H - t - h, l, h, w] : [t, W - l - w, h, w]; sfx.click(); S.want = on(S.want); S.rect = on(S.rect); S.turn = (S.turn + (S.flip ? -d : d) + 4) % 4;
    const v = SIDES[S.side][1]; if (v > 0 && v !== 1) { const i = SIDES.findIndex(s => Math.abs(s[1] - 1 / v) < .001); S.side = i < 0 ? 0 : i; } sync(); }
  $("cropLeft").onclick = () => spin(-1); $("cropRight").onclick = () => spin(1);
  $("cropFlip").onclick = () => { sfx.click(); const [W] = size(), on = r => [W - r[0] - r[2], r[1], r[2], r[3]]; S.flip = !S.flip; S.angle = -S.angle || 0; S.want = on(S.want); S.rect = on(S.rect); sync(); };
  $("cropReset").onclick = () => { sfx.click(); S = fresh(); whole(); sync(); };
  $("cropCancel").onclick = () => { sfx.click(); box.close(); };
  $("cropDone").onclick = () => { sfx.pop(); apply(); box.close(); };

  function open() {
    if (st.screen !== "image" || !picture || snapping) return; sfx.click();
    if (picture !== made) { drop0(); raw = picture; kept = null; } // another picture was opened
    S = kept ? { ...kept, rect: [...kept.rect], want: [...kept.want] } : fresh(); if (!S.rect) whole();
    const k = Math.min(1, 1400 / Math.max(raw.width, raw.height)); if (small) freeCanvas(small); small = document.createElement("canvas"); small.width = Math.max(1, raw.width * k | 0); small.height = Math.max(1, raw.height * k | 0); const c = small.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(raw, 0, 0, small.width, small.height);
    hold = null; box.showModal(); syncVolumeShutter(); sync();
  }
  function apply() {
    const [l, t, w, h] = S.rect, [W, H] = size(), same = !S.turn && !S.flip && !S.angle && w > W - .5 && h > H - .5, old = picture; let c = raw;
    if (!same) { c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const q = c.getContext("2d"); q.imageSmoothingQuality = "high"; q.translate(-l, -t); draw(q, raw, 1); }
    picture = made = c; kept = S; if (old !== raw && old !== c) freeCanvas(old);
    setShape(0, false); resetZoom(); fed = []; newFrame = levFresh = true; refreshThumbs(true); fit(); dirty = true;
  }
  function drop0() { if (raw && raw !== picture) freeCanvas(raw); raw = made = kept = null; }
  box.addEventListener("close", () => { if (box.open) return; hold = null; freeCanvas(small); small = null; syncVolumeShutter(); wakeTick(); dirty = true; });
  addEventListener("resize", again); $("cropBtn").onclick = open;
  return { forget: drop0, get state() { return S; } };
})();
