"use strict";
/* The controls for the date stamp and the frame color: the row above the filters, the two panels that open in the filters' place, and
   the handle that moves the stamp around the viewfinder. What is chosen lives in prints.js. Loaded last. */
const stampUi = (() => {
  const PANELS = { stamp: ["stampBox", "deckStamp", "stampMenu"], frame: ["frameBox", "deckFrame", "frameMenu"] }, grip = $("stampGrip"), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let opened = "", raf = 0;
  const press = (b, on) => b.setAttribute("aria-pressed", !!on), tile = (cls, label, pick) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; if (label) b.setAttribute("aria-label", label); b.onclick = () => { sfx.tick(true); pick(); }; return b; };

  /* ---------- small drawings ---------- */
  // the same seven segments the filters draw, for the button that shows today's stamp
  const SEG = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111], BARS = ["M2 1h6", "M9 2v6", "M9 10v6", "M2 17h6", "M1 10v6", "M1 2v6", "M2 9h6"];
  function lcd(text) { let x = 0, s = ""; for (const c of text) { if (c === " ") { x += 8; continue; } if (c === "'" || c === ":") { s += `<path transform="translate(${x})" d="${c === "'" ? "M1 1v4" : "M1 5.5v1M1 11.5v1"}"/>`; x += 6; continue; } const on = BARS.filter((_, i) => SEG[+c] >> i & 1).join(""); s += `<path transform="translate(${x})" d="${on}"/>`; x += 14; }
    return `<svg viewBox="-1 -1 ${Math.max(1, x - 2)} 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">${s}</svg>`; }
  const ownPaper = { kind: 1, a: [.957, .945, .91], b: [0, 0, 0] };
  function swatch(c, v, n = 48) { c.width = c.height = n; const x = c.getContext("2d");
    if (v === "") { x.fillStyle = prints.css(ownPaper.a); x.fillRect(0, 0, n, n); x.fillStyle = "#1b1b1e"; x.beginPath(); x.moveTo(n, 0); x.lineTo(n, n); x.lineTo(0, n); x.fill(); return; }
    if (v === "mix") { ["c4423d", "ecca6a", "7f9659", "40639a"].forEach((h, i) => { x.fillStyle = "#" + h; x.fillRect(i % 2 * n / 2, (i / 2 | 0) * n / 2, n / 2, n / 2); }); return; }
    const q = prints.PAPERS.find(p => p[0] === v), rgb = h => [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); prints.fill(x, n, n, q ? { kind: q[2], a: rgb(q[3]), b: rgb(q[4] || q[3]) } : { kind: 1, a: rgb(v.slice(1)), b: [0, 0, 0] }); }
  const paperName = () => prints.paper === "" ? "Original" : prints.paper === "mix" ? "Surprise" : prints.PAPERS.find(p => p[0] === prints.paper)?.[1] || "Your color";

  /* ---------- the date stamp ---------- */
  // choosing anything about a stamp that isn't showing is a request to show it
  function set(o) { prints.set(o); if (!("on" in o) && !stamped()) prints.set({ on: "on" }); dirty = true; sync(); }
  const PLACES = ["Top left", "Top", "Top right", "Left", "Middle", "Right", "Bottom left", "Bottom", "Bottom right"];
  const spots = PLACES.map((name, i) => { const b = tile("", name, () => set({ x: i % 3 / 2, y: (i / 3 | 0) / 2 })); b.append(document.createElement("i")); $("stPad").append(b); return b; });
  const inks = prints.INKS.map(([id, name, c]) => { const b = tile("dot", name, () => set({ ink: id })); if (c) b.style.setProperty("--c", prints.css(c)); $("stInk").append(b); return [id, b]; });
  const formats = prints.FORMATS.map(([id, name]) => { const b = tile("chip lcd", name, () => set({ fmt: id })); $("stFmt").append(b); return [id, b]; });
  const sizes = prints.SIZES.map(([id, name]) => { const b = tile("chip", name, () => set({ size: id })); b.textContent = id.toUpperCase(); $("stSize").append(b); return [id, b]; });
  for (const b of $("stOn").children) b.onclick = () => { sfx.click(); set({ on: b.dataset.v }); };
  $("stTurn").onclick = () => { sfx.click(); set({ turn: prints.stamp.turn ? 0 : 1 }); };
  $("stDay").onchange = () => set({ date: $("stDay").value });
  $("stDayWrap").onclick = e => { try { $("stDay").showPicker?.(); if ($("stDay").showPicker) e.preventDefault(); } catch { } };
  $("stNow").onclick = () => { sfx.click(); set({ date: "" }); };

  /* ---------- the handle on the picture ---------- */
  // one pixel of the screen counts as one of the picture: place() only depends on the proportions
  function spot() { const v = (rawCamOn ? $("vidWrap") : view).getBoundingClientRect(), s = $("stage").getBoundingClientRect(); return v.width && v.height ? { ...prints.place(st.fx, v.width, v.height), dx: v.x - s.x, dy: v.y - s.y } : null; }
  let drawn = "", held = null;
  function follow() {
    raf = 0; if (opened !== "stamp") return; raf = requestAnimationFrame(follow);
    const p = stamped() && ready() && spot(); if (grip.hidden === !!p) grip.hidden = !p; if (!p) return;
    const pad = Math.max(5, p.d * .9), box = [p.x + p.dx - pad, p.y + p.dy - pad, p.w + pad * 2, p.h + pad * 2].map(n => Math.round(n)), key = box.join(); if (key === drawn) return; drawn = key;
    ["left", "top", "width", "height"].forEach((k, i) => { grip.style[k] = box[i] + "px"; });
  }
  const snap = (v, room) => { for (const t of [0, .5, 1]) if (Math.abs(v - t) * room < 9) return t; return v; };
  grip.onpointerdown = e => { const p = held === null && spot(); if (!p) return; e.preventDefault(); grip.focus({ preventScroll: true }); held = { id: e.pointerId, x: e.clientX, y: e.clientY, p, from: { ...prints.stamp } }; grip.setPointerCapture(e.pointerId); grip.classList.add("held"); };
  grip.onpointermove = e => { if (e.pointerId !== held?.id) return; const { p, from } = held, was = prints.stamp, to = {};
    for (const [k, room, d] of [["x", p.roomX, e.clientX - held.x], ["y", p.roomY, e.clientY - held.y]]) to[k] = room > 1 ? snap(clamp(from[k] + d / room, 0, 1), room) : from[k];
    if (["x", "y"].some(k => to[k] !== was[k] && [0, .5, 1].includes(to[k]))) sfx.vibe("tick"); set(to); };
  grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = e => { if (e.pointerId !== held?.id) return; held = null; grip.classList.remove("held"); };
  grip.onkeydown = e => { const d = { ArrowLeft: [-.05, 0], ArrowRight: [.05, 0], ArrowUp: [0, -.05], ArrowDown: [0, .05] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const s = prints.stamp; set({ x: +clamp(s.x + d[0], 0, 1).toFixed(3), y: +clamp(s.y + d[1], 0, 1).toFixed(3) }); };

  /* ---------- the frame ---------- */
  function setPaper(v) { prints.setPaper(v); dirty = true; clearThumbCache(); queue = [...$("bar").children].filter(b => b.dataset?.fx === st.fx.id); setTimeout(() => opened === "frame" ? look() : refreshThumbs(false), 500); if ($("result").open) renderOut(); sync(); }
  // the same colors are offered here and next to a finished pix
  const sets = ["frInks", "wmInks"].map(id => {
    const list = [["", "Original"], ["mix", "Surprise, a new color for every pix"], ...prints.PAPERS].map(([v, name]) => { const b = tile("sw-c", name, () => setPaper(v)), c = document.createElement("canvas"); swatch(c, v); b.append(c); if (v === "mix") { const i = document.createElement("i"); icon(i, "dice"); b.append(i); } $(id).append(b); return [v, b]; });
    const l = document.createElement("label"), i = document.createElement("input"); l.className = "sw-c own"; i.type = "color"; i.value = "#f6b030"; i.setAttribute("aria-label", "Choose your own color"); let t; i.oninput = () => { clearTimeout(t); t = setTimeout(() => setPaper(i.value), 60); }; l.append(i); icon(l.appendChild(document.createElement("i")), "plus"); $(id).append(l); return { list, own: l, input: i };
  });
  for (const b of $("frKind").children) b.onclick = () => { sfx.click(); wmFrame = b.dataset.frame; saveWmPrefs(); sync(); };
  const framed = () => ["polaroid", "film35"].includes(wmFrame);
  const pic = document.createElement("canvas"); let picOf = ""; // the last small picture of this filter, as changing the color clears them all
  // a little print, so a frame that is only added when saving can be seen first
  function look() {
    const c = $("frLook"); c.hidden = !framed(); if (c.hidden) return; const film = wmFrame === "film35", W = c.width = 168, H = c.height = 204, x = c.getContext("2d"), p = prints.paperOf() || (film ? { kind: 1, a: [.063, .075, .09], b: [0, 0, 0] } : ownPaper), box = film ? [8, 24, 152, 156] : [12, 12, 144, 150];
    prints.fill(x, W, H, p); const now = thumbCache.get(st.fx.id); if (now?.width) { pic.width = now.width; pic.height = now.height; pic.getContext("2d").drawImage(now, 0, 0); picOf = st.fx.id; } x.fillStyle = "#4b4a47"; x.fillRect(...box); if (picOf === st.fx.id) { const k = Math.max(box[2] / pic.width, box[3] / pic.height), w = box[2] / k, h = box[3] / k; x.drawImage(pic, (pic.width - w) / 2, (pic.height - h) / 2, w, h, ...box); }
    if (film) { x.fillStyle = prints.inkOn(p)[0] === "#ffffff" ? "#f4f1e8" : "#1b1b1e"; for (let i = 10; i < W - 10; i += 20) { x.fillRect(i, 6, 9, 12); x.fillRect(i, H - 18, 9, 12); } }
  }
  const say = () => st.fx.paper ? "Live on this filter." + (framed() ? " Your saved frame gets it too." : "") : framed() ? "Added to each pix you save." : st.mode === "booth" && st.screen === "camera" ? "Used for the strip." : "Pick Polaroid or 35mm to use a color with this filter.";

  /* ---------- keeping everything in step ---------- */
  let shown = "";
  function face() { // today's stamp on its button, which also follows the clock
    const on = stamped(), t = prints.text(), key = t + on + prints.stamp.ink + st.fx.id; if (key === shown) return; shown = key;
    const ink = prints.INKS.find(i => i[0] === prints.stamp.ink)[2] || st.fx.date || prints.INKS[1][2];
    $("deckLcd").innerHTML = on ? lcd(t) : "Off"; $("deckLcd").classList.toggle("off", !on); $("deckLcd").style.color = on && prints.stamp.ink !== "black" ? prints.css(ink) : ""; $("deckStamp").setAttribute("aria-label", on ? "Date stamp: on" : "Date stamp: off");
  }
  function sync() {
    const s = prints.stamp; face(); $("deckName").textContent = st.fx.name; $("deckFx").setAttribute("aria-label", `Filter: ${st.fx.name}. See all filters`); $("deckPaper").textContent = paperName(); swatch($("deckSw"), prints.paper); $("deckFrame").setAttribute("aria-label", "Frame color: " + paperName());
    if (opened === "stamp") {
      for (const b of $("stOn").children) press(b, b.dataset.v === s.on); $("stBody").classList.toggle("dim", s.on === "off");
      spots.forEach((b, i) => press(b, s.x === i % 3 / 2 && s.y === (i / 3 | 0) / 2)); inks.forEach(([id, b]) => { press(b, id === s.ink); if (!id) b.style.setProperty("--c", prints.css(st.fx.date || prints.INKS[1][2])); });
      formats.forEach(([id, b]) => { press(b, id === s.fmt); b.innerHTML = lcd(prints.text(id)); }); sizes.forEach(([id, b]) => press(b, id === s.size)); press($("stTurn"), s.turn);
      $("stDay").value = s.date; $("stDayTxt").textContent = s.date ? new Date(s.date + "T12:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Today"; $("stDayWrap").classList.toggle("on", !!s.date); $("stNow").hidden = !s.date;
    }
    if (opened === "frame") { for (const b of $("frKind").children) press(b, b.dataset.frame === wmFrame); $("frSay").textContent = `${paperName()}. ${say()}`; look(); }
    for (const g of sets) { const own = prints.paper[0] === "#"; g.list.forEach(([v, b]) => press(b, v === prints.paper)); g.own.classList.toggle("on", own); g.own.style.setProperty("--c", own ? prints.paper : ""); if (own) g.input.value = prints.paper; }
  }
  /** Takes the panels off the screen. showAdj() does this before it shows something else there. */
  function hide() { if (!opened) return; opened = ""; held = null; grip.classList.remove("held"); cancelAnimationFrame(raf); raf = 0; grip.hidden = true; drawn = ""; body.classList.remove("stamping"); for (const [box, ...btns] of Object.values(PANELS)) { $(box).hidden = true; btns.forEach(b => $(b).setAttribute("aria-expanded", false)); } }
  function open(kind) {
    if (astroOn()) return; setMenu(false); showAdj(false); opened = kind; $("fxbox").hidden = true; const [box, ...btns] = PANELS[kind]; $(box).hidden = false; btns.forEach(b => $(b).setAttribute("aria-expanded", true));
    if (kind === "stamp") { body.classList.add("stamping"); if (st.screen !== "camera") st.restamp = true; follow(); } dirty = true; sync();
    const at = $(box).querySelector(".swatches [aria-pressed=true], #stInk [aria-pressed=true]"); at?.scrollIntoView({ inline: "center", block: "nearest" });
    $(box).querySelector(".seg [aria-pressed=true]")?.focus({ preventScroll: true });
  }
  function close() { const from = opened && PANELS[opened][1]; showAdj(st.mode === "pro"); refreshThumbs(false); if (from) ($(from).offsetParent ? $(from) : $("menuBtn")).focus({ preventScroll: true }); }
  for (const [kind, [, ...btns]] of Object.entries(PANELS)) for (const b of btns) $(b).onclick = () => { sfx.click(); opened === kind ? close() : open(kind); };
  $("stDone").onclick = $("frDone").onclick = () => { sfx.click(); close(); }; $("deckFx").onclick = () => openFind(false);
  setInterval(() => { if (!document.hidden) face(); }, 5000);
  sync();
  return { sync, open, close, hide, get opened() { return opened; }, /** After each pix. */ next() { if (prints.next()) { dirty = true; sync(); } } };
})();

/* ---------- high contrast ---------- */
function setContrast(on) { body.classList.toggle("contrast", on); $("setHigh").checked = on; try { on ? localStorage.contrast = "1" : localStorage.removeItem("contrast"); } catch { } }
$("setHigh").onchange = () => { sfx.click(); setContrast($("setHigh").checked); };
try { setContrast(localStorage.contrast === "1"); } catch { }
