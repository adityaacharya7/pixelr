"use strict";
/* ---------- Pose Lab: pick a pose, line up with its outline on the camera, shoot, and compare. The outline lies above the camera and is never in the pix, unless you ask for it ---------- */
const poselab = (() => {
  const pick = $("plPick"), done = $("plDone"), over = $("plOver"), fig = $("plFig"), on = () => st.mode === "pose" && st.screen === "camera", limit = (v, a, b) => Math.max(a, Math.min(b, v));
  const CATS = [["all", "All"], ["street", "Street"], ["low", "Squat & floor"], ["sit", "Sitting"], ["mirror", "Mirror"], ["close", "Close-up"], ["move", "Motion"]], INKS = { white: "#ffffff", black: "#111418", red: "#ff4438", green: "#4be05a" }, LINE = 2.8, PAD = 8; // LINE: how thick the outline looks on the screen. PAD: room around it for that line and its soft edge
  let pose = null, cat = "all", tool = "fade", mine = null, look = "", show = "line", where = home();
  let fade = 80, ink = "white"; try { fade = limit(+localStorage.plFade || 80, 10, 100); if (INKS[localStorage.plInk]) ink = localStorage.plInk; } catch { }
  function home() { return { x: 0, y: 0, k: 1, r: 0, flip: false }; } // x, y: how far it was moved, as a part of the picture. k: size. r: turn, in degrees

  /* ---------- the outline ---------- */
  // where the pose stands in a picture of W by H before it is moved. Selfies are cut off at the bottom, so they stand on its edge
  // It starts clear of the buttons that lie over the camera, unless they leave too little room
  let bars = [0, 0]; // the parts of the picture under the buttons at the top and at the bottom
  function measure() { const o = over.getBoundingClientRect(), bar = $("stageBar").getBoundingClientRect(); if (!o.height || !bar.height || counting || snapping) return; let t = 0, b = 0;
    // the parts taken by the buttons between x0 and x1
    const taken = (x0, x1) => { t = b = 0; for (const e of document.querySelectorAll("#top .slot, #stageBar .slot")) { const r = e.getBoundingClientRect(); if (!r.height || r.right <= x0 || r.left >= x1 || r.bottom <= o.top || r.top >= o.bottom) continue; if (e.parentElement.id === "stageBar") b = Math.max(b, o.bottom - r.top + PAD); else t = Math.max(t, r.bottom - o.top + PAD); } };
    taken(o.left, o.right);
    // on a tiny screen that leaves too little, so only the buttons beside or over the pose itself count
    if (pose && t + b > o.height * .4) { const [, , w, h] = poseFigure.box(pose), half = Math.min(o.width * .94, o.height * .86 * w / h) / 2 + PAD, mid = (o.left + o.right) / 2; taken(mid - half, mid + half); }
    const k = Math.min(1, o.height * .4 / (t + b || 1)) / o.height; bars = [t * k, b * k]; }
  function rest(W, H) { const [, , w, h] = poseFigure.box(pose), [t, u] = bars, k = Math.min(W * .94 / w, H * (pose.cut ? Math.min(.8, 1 - t) : Math.min(.86, 1 - t - u)) / h), half = h * k / 2; return { w: w * k, h: h * k, y: pose.cut ? H - half : limit(H * .52, H * t + half, H * (1 - u) - half) }; }
  // S: how many pixels one screen pixel is. The outline keeps its thickness when the pose is made larger, and gets a soft edge that shows on any background
  function sketch(w, h, S) { const c = document.createElement("canvas"), o = document.createElement("canvas"); c.width = o.width = Math.max(1, Math.round(w + PAD * 2 * S)); c.height = o.height = Math.max(1, Math.round(h + PAD * 2 * S)); poseFigure.draw(c, pose, INKS[ink], LINE * S, PAD * S);
    const g = o.getContext("2d"); g.shadowColor = ink === "black" ? "rgba(255,255,255,.75)" : "rgba(0,0,0,.8)"; g.shadowBlur = 3.5 * S; g.drawImage(c, 0, 0); g.drawImage(c, 0, 0); freeCanvas(c); return o; }
  let drawn = "", drawnAt = 1; // drawnAt: the size it was last drawn at. Until it is drawn again, its room for the line grows with it
  function render() { const W = over.clientWidth, H = over.clientHeight; if (!pose || !W || !H) return; const b = rest(W, H), S = Math.min(devicePixelRatio || 1, 3) * Math.min(1, 2400 / (Math.max(b.w, b.h) * where.k * (devicePixelRatio || 1))), key = [pose.id, ink, b.w.toFixed(1), b.h.toFixed(1), where.k.toFixed(3)].join(); if (key === drawn) return; drawn = key;
    const c = sketch(b.w * where.k * S, b.h * where.k * S, S); fig.width = c.width; fig.height = c.height; fig.getContext("2d").drawImage(c, 0, 0); freeCanvas(c); drawnAt = where.k; place(); }
  function place() { const W = over.clientWidth, H = over.clientHeight; if (!pose || !W || !H) return; const b = rest(W, H), w = b.w + PAD * 2 / drawnAt, h = b.h + PAD * 2 / drawnAt; fig.style.width = w + "px"; fig.style.height = h + "px"; fig.style.opacity = fade / 100;
    fig.style.transform = `translate(${W / 2 + where.x * W - w / 2}px, ${b.y + where.y * H - h / 2}px) rotate(${where.r}deg) scale(${where.k * (where.flip ? -1 : 1)}, ${where.k})`; }
  if (typeof ResizeObserver !== "undefined") { const o = new ResizeObserver(() => { if (!over.hidden) { measure(); place(); render(); } }); o.observe(over); o.observe($("stage")); }
  // the same outline in the same place, on a canvas of W by H. S: its pixels for each pixel of the screen
  function onto(g, W, H, S, alpha) { const b = rest(W, H), c = sketch(b.w * where.k, b.h * where.k, S); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.globalAlpha = alpha; g.translate(W / 2 + where.x * W, b.y + where.y * H); g.rotate(where.r * Math.PI / 180); if (where.flip) g.scale(-1, 1); g.drawImage(c, -c.width / 2, -c.height / 2); g.restore(); freeCanvas(c); }

  /* ---------- the library ---------- */
  let tileRaf = 0;
  function drawTile(b, p) {
    if (b.dataset.drawn) return;
    b.dataset.drawn = "1";
    const c = b.firstChild, o = document.createElement("canvas");
    o.width = 190; o.height = 250;
    poseFigure.draw(o, p, "#eef1f4", 2.6);
    c.getContext("2d").drawImage(o, 10, p.cut ? 20 : 10);
    freeCanvas(o);
  }
  function paintTiles() {
    if (tileRaf) { cancelAnimationFrame(tileRaf); tileRaf = 0; }
    const nodes = [...$("plList").children], pending = [];
    for (let i = 0; i < nodes.length; i++) if (!nodes[i].dataset.drawn) pending.push([nodes[i], POSES[i]]);
    if (!pending.length) return;
    pending.sort((a, b) => Number(a[0].hidden) - Number(b[0].hidden));
    for (let k = 0; k < 16 && pending.length; k++) { const [b, p] = pending.shift(); drawTile(b, p); }
    const step = () => {
      tileRaf = 0;
      if (!pick.open || !pending.length) return;
      for (let k = 0; k < 10 && pending.length; k++) { const [b, p] = pending.shift(); drawTile(b, p); }
      if (pending.length) tileRaf = requestAnimationFrame(step);
    };
    if (pending.length) tileRaf = requestAnimationFrame(step);
  }
  function tiles() { const L = $("plList"); if (L.children.length) return;
    for (const [v, t] of CATS) { const b = document.createElement("button"); b.type = "button"; b.dataset.v = v; b.textContent = t; $("plCats").append(b); }
    for (const p of POSES) { const b = document.createElement("button"), c = document.createElement("canvas"), n = document.createElement("span"), l = document.createElement("small"); b.type = "button"; b.dataset.id = p.id; c.width = 210; c.height = 270;
      n.textContent = p.name; l.textContent = p.level[0].toUpperCase() + p.level.slice(1); b.append(c, n, l); b.onclick = () => use(p); L.append(b); } }
  function filter() { let n = 0; [...$("plList").children].forEach((b, i) => { b.hidden = cat !== "all" && POSES[i].cat !== cat; if (!b.hidden) n++; b.setAttribute("aria-pressed", POSES[i] === pose); }); for (const b of $("plCats").children) b.setAttribute("aria-pressed", b.dataset.v === cat); $("plCount").textContent = `${n} poses`; paintTiles(); }
  function open() { if (snapping || counting || rec) return; tiles(); filter(); if (!pick.open) pick.showModal(); pick.scrollTop = 0; paintTiles(); syncVolumeShutter(); }
  $("plCats").onclick = e => { const b = e.target.closest("button"); if (!b) return; sfx.tick(true); cat = b.dataset.v; filter(); pick.scrollTop = 0; b.scrollIntoView({ block: "nearest", inline: "center" }); };
  function use(p) { sfx.click(); pose = p; where = home(); const t = $("plFace"); t.width = 88; t.height = 88; poseFigure.draw(t, p, "#eef1f4", 2.4); pick.close(); sync(); let n = 9; try { n = +localStorage.plHints || 0; if (n < 3) localStorage.plHints = n + 1; } catch { } toast(n < 3 ? "Drag the outline, or pinch to resize and turn it." : "", 2600); } // the hint lies over the feet, so it is only shown the first few times
  $("plClose").onclick = () => { sfx.click(); pick.close(); };
  pick.addEventListener("close", () => { syncVolumeShutter(); dirty = true; if (!pose && st.mode === "pose") document.querySelector('#modes [data-mode="photo"]').click(); });

  /* ---------- controls ---------- */
  const RANGE = { fade: ["Opacity", 10, 100, "%"], size: ["Size", 30, 300, "%"], turn: ["Turn", -180, 180, "°"] };
  function knob() { for (const b of $("plTools").children) b.setAttribute("aria-pressed", b.dataset.v === tool); const inks = tool === "ink"; $("plInks").hidden = !inks; $("plSlide").hidden = inks; for (const b of $("plInks").children) b.setAttribute("aria-pressed", b.dataset.v === ink); if (inks) return;
    const [name, a, z, unit] = RANGE[tool], v = Math.round(tool === "fade" ? fade : tool === "size" ? where.k * 100 : where.r), r = $("plRange"); r.min = a; r.max = z; r.value = v; r.setAttribute("aria-label", name); r.style.setProperty("--pct", (v - a) / (z - a) * 100 + "%"); $("plVal").textContent = v + unit; }
  function sync() { const live = on() && !!pose; over.hidden = $("plBox").hidden = !live; hands.clear(); if (live) { $("plFlip").setAttribute("aria-pressed", where.flip); $("plChange").setAttribute("aria-label", `Change the pose. Now: ${pose.name}`); knob(); measure(); place(); render(); }
    fitKey = ""; levFresh = dirty = true; if (on() && !pose && !pick.open) open(); }
  $("plTools").onclick = e => { const b = e.target.closest("button"); if (!b) return; sfx.tick(true); tool = b.dataset.v; knob(); };
  $("plRange").oninput = e => { const v = +e.target.value; if (tool === "fade") { fade = v; try { localStorage.plFade = v; } catch { } } else if (tool === "size") where.k = v / 100; else where.r = Math.abs(v) < 4 ? 0 : v; sfx.dial(v); knob(); place(); };
  $("plRange").onchange = render;
  $("plInks").onclick = e => { const b = e.target.closest("button"); if (!b) return; sfx.tick(true); ink = b.dataset.v; try { localStorage.plInk = ink; } catch { } knob(); render(); };
  $("plFlip").onclick = () => { if (snapping) return; sfx.click(); where.flip = !where.flip; sync(); };
  $("plReset").onclick = () => { if (snapping) return; sfx.click(); where = home(); sync(); };
  $("plChange").onclick = () => { sfx.click(); open(); };

  /* ---------- fingers: one moves the outline, two resize and turn it, a tap still focuses ---------- */
  const hands = new Map(); let tap = null;
  const grip = () => { const l = [...hands.values()], n = l.length, x = l.reduce((a, p) => a + p.x, 0) / n, y = l.reduce((a, p) => a + p.y, 0) / n; return { x, y, d: n > 1 ? Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y) || 1 : 0, a: n > 1 ? Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) : 0 }; };
  over.addEventListener("pointerdown", e => { e.stopPropagation(); setMenu(false); if (snapping) return; if (e.isPrimary) hands.clear(); if (hands.size > 1) return; hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { over.setPointerCapture(e.pointerId); } catch { } tap = hands.size === 1 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null; });
  over.addEventListener("pointermove", e => { if (!hands.has(e.pointerId) || snapping) return; if (tap) { if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) return; tap = null; hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
    const a = grip(); hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = grip(), r = over.getBoundingClientRect(), y0 = rest(r.width, r.height).y;
    // from the middle of the fingers to the middle of the pose: that line grows and turns with the pose
    let X = r.width / 2 + where.x * r.width - (a.x - r.left), Y = y0 + where.y * r.height - (a.y - r.top);
    if (b.d) { const k = limit(where.k * b.d / a.d, .3, 3), f = k / where.k; let t = b.a - a.a; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; [X, Y] = [(X * Math.cos(t) - Y * Math.sin(t)) * f, (X * Math.sin(t) + Y * Math.cos(t)) * f]; where.k = k; where.r = ((where.r + t * 180 / Math.PI + 540) % 360) - 180; }
    where.x = limit((X + b.x - r.left - r.width / 2) / r.width, -1, 1); where.y = limit((Y + b.y - r.top - y0) / r.height, -1, 1); place(); if (b.d && tool !== "ink") knob(); });
  for (const t of ["pointerup", "pointercancel"]) over.addEventListener(t, e => { if (!hands.delete(e.pointerId)) return; const q = tap; tap = null; if (hands.size) return;
    if (q && t === "pointerup" && ready() && !snapping && performance.now() - q.at < 500) focusAt(e.clientX, e.clientY); if (Math.abs(where.r) < 3 && where.r) { where.r = 0; place(); knob(); } render(); });
  over.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); where.k = limit(where.k * Math.exp(-e.deltaY * .0016), .3, 3); place(); render(); knob(); }, { passive: false });

  /* ---------- the shot, and the comparison ---------- */
  async function shoot() { if (snapping || !ready()) return; if (!pose) return open(); snapping = true; const now = token;
    try { const [w, h] = dims(src()), c = await snapCanvas(st.fx.id === "none" ? (nat.on ? 2560 : Math.max(w, h)) : st.photoMax); if (now !== token || !on()) return freeCanvas(c); freeCanvas(mine); mine = c; look = lookName(); scale = mine.width / (over.clientWidth || mine.width); show = "line"; $("plKeepLine").checked = false; redraw(); if (!done.open) done.showModal(); syncVolumeShutter(); }
    catch (e) { console.error(e); toast("That pix couldn't be taken. Try again.", 2400); } finally { snapping = false; } }
  let scale = 1; // pixels of the pix for each pixel the outline had on the screen
  function compose(c, most) { const k = Math.min(1, most / Math.max(mine.width, mine.height)), w = Math.round(mine.width * k), h = Math.round(mine.height * k), two = show === "both", g = c.getContext("2d"); c.width = two ? w * 2 : w; c.height = h; g.imageSmoothingQuality = "high";
    if (two) { g.fillStyle = "#20262e"; g.fillRect(0, 0, w, h); const was = ink; if (ink === "black") ink = "white"; onto(g, w, h, scale * k, 1); ink = was; } g.drawImage(mine, two ? w : 0, 0, w, h); if (show === "line") onto(g, w, h, scale * k, Math.max(.6, fade / 100)); return c; }
  function redraw() { compose($("plView"), 1440); for (const b of $("plShow").children) b.setAttribute("aria-pressed", b.dataset.v === show); $("plSaveRow").style.visibility = show === "pix" ? "hidden" : ""; $("plSaveWhat").textContent = show === "both" ? "Save both pictures" : "Save with the outline"; }
  $("plShow").onclick = e => { const b = e.target.closest("button"); if (!b || !mine) return; sfx.tick(true); show = b.dataset.v; redraw(); };
  $("plAgain").onclick = () => { sfx.click(); done.close(); };
  $("plKeep").onclick = () => { if (!mine) return; sfx.pop(); const extra = show !== "pix" && $("plKeepLine").checked; let c = mine; if (extra) c = compose(document.createElement("canvas"), show === "both" ? 1920 : 2560); else mine = null; done.close(); savePix(jpeg(c), stamp() + (extra ? "-pose" : "") + ".jpg", st.review, look); };
  done.addEventListener("close", () => { if (done.open) return; freeCanvas(mine); mine = null; freeCanvas($("plView")); syncVolumeShutter(); wakeTick(); dirty = true; });

  return { sync, shoot, open };
})();
