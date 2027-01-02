"use strict";
/* Your own button placement on the camera screen, on a grid like in mobile games. Each button belongs to the viewfinder or to the bar
   at the bottom and is remembered as a share of that area, so it stays sensible when the viewfinder shrinks (Astro, Pro) and never ends
   up over the controls between the two. Without a saved layout nothing here changes the page. Loaded after updater.js. */
const layout = (() => {
  // w and h are grid cells, pw and ph the button itself in pixels; W is the width in the bar, where an even one can sit exactly in the middle
  const KINDS = {
    shutter: { name: "Shutter", w: 3, h: 3, W: 4, pw: 72, ph: 72 }, galBtn: { name: "Your pix", w: 2, h: 2, pw: 52, ph: 52 }, pick: { name: "Open a pix", w: 2, h: 2, pw: 52, ph: 52 }, flip: { name: "Switch camera", w: 2, h: 2, pw: 52, ph: 52 },
    menuBtn: { name: "Menu", w: 3, h: 2, pw: 66, ph: 44 }, adjust: { name: "Adjust", w: 2, h: 2, pw: 44, ph: 44 }, torch: { name: "Flashlight", w: 2, h: 2, pw: 44, ph: 44 },
    zoom: { name: "Zoom", w: 2, h: 2, pw: 56, ph: 44 }, favBtn: { name: "Favorite", w: 2, h: 2, pw: 44, ph: 44 }, rndBtn: { name: "Random look", w: 2, h: 2, pw: 44, ph: 44 }
  };
  const IDS = Object.keys(KINDS), pad = $("pad"), box = $("layBox"), homes = new Map(), upright = matchMedia("(orientation: portrait)"), way = () => upright.matches ? "p" : "l";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), size = (id, z) => z === "bar" ? [KINDS[id].W || KINDS[id].w, 1] : [KINDS[id].w, KINDS[id].h];
  const cross = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  let all = {};
  const good = l => l && typeof l === "object" && IDS.every(id => Array.isArray(l[id]) && ["stage", "bar"].includes(l[id][0]) && [1, 2].every(i => l[id][i] >= 0 && l[id][i] <= 1));
  try { const s = JSON.parse(localStorage.layout || "{}"); for (const k of ["p", "l"]) if (good(s[k])) all[k] = s[k]; } catch { }
  const keep = () => { try { if (all.p || all.l) localStorage.layout = JSON.stringify(all); else localStorage.removeItem("layout"); } catch { } };

  /* ---------- the grid ---------- */
  // both areas on screen, and the spots other controls need: video quality, textures and the double exposure chip
  function areas() {
    const s = $("stage").getBoundingClientRect(), a = $("actions").getBoundingClientRect(), top = $("top").getBoundingClientRect().top;
    const zone = (x, y, w, h, rows) => { const C = Math.max(10, 2 * Math.round(w / 58)), R = rows || Math.max(3, Math.floor(h / (w / C))); return { x, y, w, h, C, R, px: w / C, py: h / R }; };
    body.classList.add("lay-measure"); const taken = ["vidSpec", "tex", "shotChip"].map(id => { const r = $(id).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, id }; }); body.classList.remove("lay-measure");
    return { stage: zone(s.x + 8, top - 2, s.width - 16, s.bottom - top - 2), bar: zone(a.x + 8, a.y + 2, a.width - 16, a.height - 4, 1), taken };
  }
  // where a button is drawn, in the middle of its cells
  function spot(g, id, p) { const z = g[p.z], [w, h] = size(id, p.z), k = KINDS[id]; return { x: z.x + (p.c + w / 2) * z.px - k.pw / 2, y: z.y + (p.r + h / 2) * z.py - k.ph / 2, w: k.pw, h: k.ph }; }
  const cells = (id, p) => { const [w, h] = size(id, p.z); return { x: p.c, y: p.r, w, h }; };
  const fits = (g, id, p) => { const [w, h] = size(id, p.z), z = g[p.z]; return p.c >= 0 && p.r >= 0 && p.c + w <= z.C && p.r + h <= z.R && !g.taken.some(t => cross(spot(g, id, p), t)); };
  const clear = (map, id, p) => IDS.every(o => o === id || !map[o] || map[o].z !== p.z || !cross(cells(id, p), cells(o, map[o])));
  // the closest place to p where the button fits, in the same area if there is one
  function near(g, map, id, p) {
    for (const z of [p.z, p.z === "bar" ? "stage" : "bar"]) { let best = null, far = 1e9; const [w, h] = size(id, z), Z = g[z], c0 = z === p.z ? p.c : p.c / g[p.z].C * Z.C, r0 = z === p.z ? p.r : z === "stage" ? Z.R : 0;
      for (let r = 0; r + h <= Z.R; r++) for (let c = 0; c + w <= Z.C; c++) { const d = (c - c0) ** 2 + (r - r0) ** 2, q = { z, c, r }; if (d < far && fits(g, id, q) && clear(map, id, q)) { far = d; best = q; } }
      if (best) return best; }
    return null;
  }
  function settle(g, wish) { const map = {}; for (const id of IDS) { const p = near(g, map, id, wish[id]); if (!p) return null; map[id] = p; } return map; }
  // as close to the normal screen as the grid allows
  function normal(g) {
    const S = g.stage.C, B = g.bar.C, low = g.stage.R - 2, at = (z, c, r) => ({ z, c, r });
    // the zoom row moves left on narrow screens, where the textures button needs the room
    let m = S / 2 - 1; while (m > 2 && !fits(g, "rndBtn", at("stage", m + 2, low))) m--;
    return settle(g, { shutter: at("bar", (B - 4) / 2, 0), galBtn: at("bar", 0, 0), pick: at("bar", 2, 0), flip: at("bar", B - 2, 0), menuBtn: at("stage", S - 3, 0), adjust: at("stage", S - 5, 0), torch: at("stage", S - 7, 0),
      zoom: at("stage", m, low), favBtn: at("stage", m - 2, low), rndBtn: at("stage", m + 2, low) });
  }
  const pack = (g, map) => Object.fromEntries(IDS.map(id => { const p = map[id], [w, h] = size(id, p.z), z = g[p.z], f = (v, m) => m > 0 ? +clamp(v / m, 0, 1).toFixed(4) : 0; return [id, [p.z, f(p.c, z.C - w), f(p.r, z.R - h)]]; }));
  const unpack = (g, l) => settle(g, Object.fromEntries(IDS.map(id => { const [z, x, y] = l[id], [w, h] = size(id, z); return [id, { z, c: Math.round(x * (g[z].C - w)), r: Math.round(y * (g[z].R - h)) }]; })));

  /* ---------- on the camera screen ---------- */
  const place = (el, r) => Object.assign(el.style, { position: "absolute", left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
  function home() { if (!homes.size) return; for (const [el, mark] of homes) { mark.replaceWith(el); for (const k of ["position", "left", "top", "width", "height"]) el.style[k] = ""; delete el.dataset.z; el.classList.remove("under"); } homes.clear(); for (const k of ["left", "right", "bottom"]) $("toast").style[k] = ""; $("stage").append($("toast")); body.classList.remove("lay-on", "lay-nobar"); $("brand").style.visibility = ""; }
  // puts the buttons where they belong right now: the person's places on a working camera, the normal ones everywhere else
  function apply() {
    const l = all[way()]; if (!l || st.screen !== "camera" || !$("nocam").hidden) return home();
    if (!homes.size) for (const id of [...IDS, "recPause", "recSnap"]) { const el = $(id), mark = document.createComment(id); el.replaceWith(mark); homes.set(el, mark); pad.append(el); }
    if ($("toast").parentNode !== pad) pad.append($("toast")); // messages stay readable above the buttons, and taps go through them
    body.classList.add("lay-on"); body.classList.toggle("lay-nobar", !box.open && IDS.every(id => l[id][0] !== "bar"));
    const g = areas(), map = unpack(g, l) || normal(g), s = $("stage").getBoundingClientRect(); if (!map) return home();
    Object.assign($("toast").style, { left: s.x + 14 + "px", right: innerWidth - s.right + 14 + "px", bottom: innerHeight - s.bottom + 14 + "px" });
    const logo = $("brand").getBoundingClientRect(); let over = false;
    for (const id of IDS) { const el = $(id), r = spot(g, id, map[id]); place(el, r); el.dataset.z = map[id].z; over ||= cross(r, { x: logo.x, y: logo.y, w: logo.width, h: logo.height }); }
    // while recording, pausing takes the place of switching cameras, and taking a pix that of opening one
    place($("recPause"), spot(g, "flip", map.flip)); $("recPause").dataset.z = map.flip.z; place($("recSnap"), spot(g, "pick", map.pick)); $("recSnap").dataset.z = map.pick.z; $("brand").style.visibility = over ? "hidden" : ""; menu();
  }
  // the menu opens in its usual place, so buttons in its way step aside
  function menu() { if (!homes.size) return; const open = !$("camMenu").hidden, m = $("camMenu").getBoundingClientRect(), area = { x: m.x, y: m.y, w: m.width, h: 1e5 }; for (const el of homes.keys()) { const r = el.getBoundingClientRect(); el.classList.toggle("under", open && el.dataset.z === "stage" && cross({ x: r.x, y: r.y, w: r.width, h: r.height }, area)); } }

  /* ---------- the editor ---------- */
  let g = null, draft = null, isNormal = true;
  const items = {}, drop = $("layDrop"), say = t => { $("laySay").textContent = t; };
  function draw() {
    for (const [el, z] of [[$("layStage"), g.stage], [$("layBar"), g.bar]]) { Object.assign(el.style, { left: z.x + "px", top: z.y + "px", width: z.w + "px", height: z.h + "px" }); el.style.setProperty("--px", z.px + "px"); el.style.setProperty("--py", z.py + "px"); }
    const p = $("panel").getBoundingClientRect(); Object.assign($("layTools").style, { left: p.x + "px", top: p.y + "px", width: p.width + "px", height: g.bar.y - 2 - p.y + "px" });
    const [v, , c] = g.taken, both = { id: "vidSpec", x: Math.min(v.x, c.x), y: Math.min(v.y, c.y), w: Math.max(v.x + v.w, c.x + c.w) - Math.min(v.x, c.x), h: Math.max(v.y + v.h, c.y + c.h) - Math.min(v.y, c.y) }; // these two share a corner
    $("layTaken").replaceChildren(...(cross(v, c) ? [both, g.taken[1]] : g.taken).map(t => { const d = document.createElement("div"); place(d, t); d.textContent = { vidSpec: "In use", tex: "Textures", shotChip: "Shot" }[t.id]; return d; }));
    for (const id of IDS) if (!items[id].held) { const q = draft[id], z = g[q.z], [w, h] = size(id, q.z); place(items[id].el, { x: z.x + q.c * z.px, y: z.y + q.r * z.py, w: w * z.px, h: h * z.py }); }
  }
  // puts a button at p; whatever is there moves to where it came from, or to the nearest free place
  function move(id, p) {
    const from = draft[id], next = { ...draft }; delete next[id]; const to = fits(g, id, p) ? p : near(g, {}, id, p); if (!to) return false;
    const hit = IDS.filter(o => next[o] && next[o].z === to.z && cross(cells(id, to), cells(o, next[o]))), was = hit.map(o => next[o]); for (const o of hit) delete next[o]; next[id] = to;
    for (const [i, o] of hit.entries()) { const q = fits(g, o, from) && clear(next, o, from) ? from : near(g, next, o, was[i]); if (!q) return false; next[o] = q; }
    draft = next; isNormal = false; return true;
  }
  function make() {
    for (const id of IDS) {
      const el = document.createElement("div"), face = $(id).cloneNode(true), k = KINDS[id]; let grab = null, aim = null;
      face.removeAttribute("id"); face.removeAttribute("style"); face.hidden = false; face.disabled = false; face.tabIndex = -1; face.setAttribute("aria-hidden", "true"); if (id === "shutter") face.className = "lay-shutter"; if (id === "zoom") face.textContent = "1×";
      Object.assign(face.style, { width: k.pw + "px", height: k.ph + "px" }); el.className = "lay-item"; el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", `${k.name}. Drag it, or use the arrow keys.`); el.append(face); items[id] = { el, held: false };
      const end = keepIt => { if (!grab) return; grab = null; items[id].held = false; el.classList.remove("held"); el.style.transform = ""; drop.hidden = true; if (keepIt && aim) { if (move(id, aim)) { sfx.tick(true); sfx.vibe("tick"); say(`${k.name} moved.`); } else say("There's no room for it there."); } aim = null; draw(); };
      el.onpointerdown = e => { if (grab || Object.values(items).some(i => i.held)) return; e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); const r = el.getBoundingClientRect(); grab = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; items[id].held = true; el.classList.add("held"); say(k.name); };
      el.onpointermove = e => { if (!grab || e.pointerId !== grab.id) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y; el.style.transform = `translate(${dx}px,${dy}px)`; if (!aim && Math.hypot(dx, dy) < 6) return;
        const x = grab.cx + dx, y = grab.cy + dy, off = z => Math.max(z.x - x, 0, x - z.x - z.w) + Math.max(z.y - y, 0, y - z.y - z.h), z = off(g.bar) < off(g.stage) ? "bar" : "stage", Z = g[z], [w, h] = size(id, z);
        const want = { z, c: clamp(Math.round((x - Z.x) / Z.px - w / 2), 0, Z.C - w), r: clamp(Math.round((y - Z.y) / Z.py - h / 2), 0, Z.R - h) }; aim = fits(g, id, want) ? want : near(g, {}, id, want) || want;
        const A = g[aim.z], [aw, ah] = size(id, aim.z); drop.hidden = false; place(drop, { x: A.x + aim.c * A.px, y: A.y + aim.r * A.py, w: aw * A.px, h: ah * A.py }); };
      el.onpointerup = e => { if (e.pointerId === grab?.id) end(true); }; el.onpointercancel = el.onlostpointercapture = e => { if (e.pointerId === grab?.id) end(false); };
      el.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation();
        const q = draft[id], z = g[q.z], [w, h] = size(id, q.z); let p = { z: q.z, c: q.c + d[0], r: q.r + d[1] };
        if (q.z === "stage" && p.r + h > z.R) p = { z: "bar", c: q.c, r: 0 }; else if (q.z === "bar" && d[1] < 0) p = { z: "stage", c: q.c, r: g.stage.R - KINDS[id].h }; else if (p.c < 0 || p.r < 0 || p.c + w > z.C || p.r + h > z.R) return;
        const [W] = size(id, p.z); p.c = clamp(p.c, 0, g[p.z].C - W); if (move(id, p)) { say(`${KINDS[id].name} moved.`); draw(); } };
      $("layItems").append(el);
    }
  }
  function open() {
    if (st.screen !== "camera" || rec || snapping || counting) return toast("Go back to the camera first.", 2200);
    if (st.mode !== "photo") document.querySelector('[data-mode="photo"]').click(); else if (!$("adjbox").hidden) { showAdj(false); refreshThumbs(); }
    if (stampUi.opened) stampUi.close(); setMenu(false); body.classList.add("lay-edit"); $("layItems").replaceChildren(); make(); box.showModal(); apply(); syncVolumeShutter();
    g = areas(); const l = all[way()]; isNormal = !l; draft = l && unpack(g, l) || normal(g);
    if (!draft) { shut(); return toast("The screen is too small to move buttons.", 2600); }
    say("Drag a button to a new place."); draw(); $("layTitle").focus();
  }
  function shut() { body.classList.remove("lay-edit"); if (box.open) box.close(); apply(); syncVolumeShutter(); wakeTick(); dirty = true; }
  $("layDone").onclick = () => { sfx.click(); if (isNormal) delete all[way()]; else all[way()] = pack(g, draft); keep(); shut(); toast(isNormal ? "Buttons are in their usual places." : "Your button layout is saved.", 2000); };
  $("layCancel").onclick = () => { sfx.click(); shut(); };
  $("layReset").onclick = () => { sfx.click(); draft = normal(g); isNormal = true; say("Back to the usual places. Tap Done to keep it."); draw(); };
  box.addEventListener("cancel", e => { e.preventDefault(); shut(); });
  $("layOpen").onclick = () => { sfx.click(); $("settings").close(); open(); };

  /* ---------- keeping up with the screen ---------- */
  let turned = way();
  function resized() {
    if (!box.open) return apply();
    if (turned !== way()) { turned = way(); return shut(); } // a turned phone has a layout of its own
    if (!g || !draft || Object.values(items).some(i => i.held)) return; const l = pack(g, draft); g = areas(); draft = unpack(g, l) || normal(g) || draft; draw();
  }
  if (typeof ResizeObserver !== "undefined") { const o = new ResizeObserver(resized); o.observe($("stage")); o.observe($("actions")); }
  addEventListener("resize", () => { resized(); turned = way(); }); $("panel").addEventListener("scroll", () => { if (homes.size) apply(); });
  new MutationObserver(apply).observe($("nocam"), { attributes: true, attributeFilter: ["hidden"] }); new MutationObserver(apply).observe(body, { attributes: true, attributeFilter: ["data-screen"] });
  new MutationObserver(menu).observe($("camMenu"), { attributes: true, attributeFilter: ["hidden"] });
  apply();
  return { open, shut, clear() { all = {}; keep(); apply(); } };
})();
