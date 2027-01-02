"use strict";
/* Looking at one pix from the gallery: the picture fills the screen, with zoom, swipe, and the actions along the bottom.
   Loaded after gallery.js. */
const vw = { n: -1, cur: null, z: 1, x: 0, y: 0, seq: 0, tapT: 0, cache: new Map(), frame: "" };
const vEl = $("vPic"), vStage = $("vStage"), isVideo = i => i.type.startsWith("video"), isGif = i => i.type === "image/gif";
const frameKey = () => wmFrame === "none" ? "" : [wmFrame, prints.paper, $("wmName").value, $("wmLoc").value, $("wmTime").checked, $("wmLook").checked].join("|");

/* ---------- loading: the one on screen and its neighbours are kept ready, everything else is let go ---------- */
function vLoad(i) {
  let c = vw.cache.get(i.id); if (c) return c;
  c = (async () => {
    const raw = await galFile(i); let file = raw;
    // shown, shared and saved with the print frame picked in Settings, the same as Auto-save does
    if (!isVideo(i) && !isGif(i) && wmFrame !== "none") file = await stampWatermark(raw, i.id, wmFrame, i.look).then(b => new File([b], i.name, { type: b.type }), () => raw);
    const url = URL.createObjectURL(file), el = document.createElement(isVideo(i) ? "video" : "img"); el.src = url;
    if (isVideo(i)) { el.controls = el.loop = el.playsInline = true; } else { el.alt = "Your pix"; el.draggable = false; await el.decode().catch(() => { }); }
    return { raw, file, url, el };
  })();
  vw.cache.set(i.id, c); c.catch(() => vw.cache.delete(i.id)); return c;
}
function vTrim(keepIds = []) { for (const [id, c] of vw.cache) if (!keepIds.includes(id)) { vw.cache.delete(id); c.then(o => { o.el.pause?.(); URL.revokeObjectURL(o.url); }, () => { }); } }

async function vShow(n, from = 0) {
  const i = items[n]; if (!i) return; const seq = ++vw.seq; vw.n = n; vSheet(null); vReset();
  $("vCount").textContent = `${(n + 1).toLocaleString()}/${items.length.toLocaleString()}`; vHeart(); $("vClip").hidden = !isVideo(i); $("vEdit").hidden = isGif(i);
  if (vw.frame !== frameKey()) { vTrim(); vw.frame = frameKey(); }
  const near = [items[n + 1], items[n - 1]].filter(o => o && !isVideo(o)); vTrim([i.id, ...near.map(o => o.id)]);
  vw.cur?.el.pause?.(); vw.cur = null; const slow = setTimeout(() => seq === vw.seq && vEl.replaceChildren(), 150);
  try {
    const c = await vLoad(i); clearTimeout(slow); if (seq !== vw.seq || !$("viewer").open) return;
    vw.cur = c; vEl.replaceChildren(c.el); $("viewer").classList.toggle("video", isVideo(i));
    if (from && !calm) { vMove(from * vStage.clientWidth * .35); vEl.style.opacity = 0; void vEl.offsetWidth; vEase(); vEl.style.opacity = 1; vMove(0); }
    for (const o of near) vLoad(o).catch(() => { });
  } catch (e) { clearTimeout(slow); if (seq !== vw.seq) return; console.warn(e); vNote("That one couldn't be opened."); }
}
let vNoteT; function vNote(m) { $("vNote").textContent = m; clearTimeout(vNoteT); vNoteT = setTimeout(() => $("vNote").textContent = "", 3000); }

/* ---------- zoom, drag and swipe ---------- */
function vApply() { vEl.style.transform = vw.x || vw.y || vw.z !== 1 ? `translate(${vw.x}px,${vw.y}px) scale(${vw.z})` : ""; $("viewer").classList.toggle("zoomed", vw.z > 1.01); }
function vEase() { if (calm) return; vEl.classList.add("ease"); clearTimeout(vw.easeT); vw.easeT = setTimeout(() => vEl.classList.remove("ease"), 220); }
function vMove(x, y = 0) { vw.x = x; vw.y = y; vApply(); }
function vReset() { vw.z = 1; vEl.classList.remove("ease"); vEl.style.opacity = ""; vMove(0); }
const vMax = () => { const m = vw.cur?.el; return m?.naturalWidth ? Math.min(12, Math.max(4, m.naturalWidth / (m.offsetWidth || 1) * 2)) : 1; };
// stops the picture's edge from being dragged past the screen's
function vClamp() { const m = vw.cur?.el; if (!m) return; const a = Math.max(0, (m.offsetWidth * vw.z - vStage.clientWidth) / 2), b = Math.max(0, (m.offsetHeight * vw.z - vStage.clientHeight) / 2); vw.x = Math.max(-a, Math.min(a, vw.x)); vw.y = Math.max(-b, Math.min(b, vw.y)); }
// keeps the spot at X, Y (screen position) still while the zoom changes
function vZoom(z, X, Y, soft = false) {
  const r = vStage.getBoundingClientRect(), cx = X - r.left - r.width / 2, cy = Y - r.top - r.height / 2, to = Math.max(soft ? .7 : 1, Math.min(vMax(), z)), k = to / vw.z;
  vw.x = cx - (cx - vw.x) * k; vw.y = cy - (cy - vw.y) * k; vw.z = to; if (!soft) vClamp(); vApply();
}
const vF = new Map(); let vg = null, vTap = { at: 0, x: 0, y: 0 };
const vMid = () => { const [a, b] = [...vF.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
vStage.addEventListener("pointerdown", e => {
  if (e.button || !vw.cur) return; const v = isVideo(items[vw.n]);
  if (v && e.clientY > vw.cur.el.getBoundingClientRect().bottom - 72) return; // the video's own controls
  if (e.isPrimary) vF.clear(); vF.set(e.pointerId, { x: e.clientX, y: e.clientY }); vEl.classList.remove("ease");
  if (vF.size === 1) vg = { x: e.clientX, y: e.clientY, x0: vw.x, y0: vw.y, at: performance.now(), v };
  else if (vg && vF.size === 2 && !v) { vg.pinch = vMid(); vg.used = true; }
});
addEventListener("pointermove", e => {
  if (!vg || !vF.has(e.pointerId)) return; vF.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (vg.pinch) { if (vF.size < 2) return; const m = vMid(), p = vg.pinch; vw.x += m.x - p.x; vw.y += m.y - p.y; vZoom(vw.z * m.d / p.d, m.x, m.y, true); vg.pinch = m; return; }
  const dx = e.clientX - vg.x, dy = e.clientY - vg.y;
  if (!vg.way) { if (Math.hypot(dx, dy) < 10) return; vg.way = vw.z > 1.01 ? "pan" : Math.abs(dx) > Math.abs(dy) ? "side" : dy > 0 ? "down" : "none"; vg.used = true; }
  if (vg.way === "pan") { vw.x = vg.x0 + dx; vw.y = vg.y0 + dy; vClamp(); vApply(); }
  else if (vg.way === "side") vMove(items[vw.n + (dx < 0 ? 1 : -1)] ? dx : dx * .25);
  else if (vg.way === "down") { vMove(0, Math.max(0, dy)); vEl.style.opacity = Math.max(.3, 1 - dy / 500); }
});
function vLift(e) {
  if (!vF.delete(e.pointerId) || !vg) return; const q = vg;
  if (q.pinch) {
    if (vF.size === 1) { const [p] = vF.values(); vg = { ...q, pinch: null, way: "pan", x: p.x, y: p.y, x0: vw.x, y0: vw.y }; return; } }
  if (vF.size) return; vg = null;
  const dx = e.clientX - q.x, dy = e.clientY - q.y, quick = performance.now() - q.at < 260, gone = e.type !== "pointerup";
  if (vw.z !== 1 || q.way === "pan") { vEase(); if (vw.z < 1.05) { vw.z = 1; vMove(0); } else { vClamp(); vApply(); } if (q.used) return; }
  if (q.way === "side") { const s = dx < 0 ? 1 : -1; if (!gone && items[vw.n + s] && (Math.abs(dx) > vStage.clientWidth * .25 || (quick && Math.abs(dx) > 36))) return vShow(vw.n + s, s); vEase(); return vMove(0); }
  if (q.way === "down") { if (!gone && (dy > 130 || (quick && dy > 60))) return $("viewer").close(); vEase(); vEl.style.opacity = ""; return vMove(0); }
  if (q.used || gone || q.v) return;
  // two taps zoom in on that spot or back out; one tap hides or brings back the buttons
  const now = performance.now(), again = now - vTap.at < 300 && Math.hypot(e.clientX - vTap.x, e.clientY - vTap.y) < 40; clearTimeout(vw.tapT);
  if (again) { vTap.at = 0; vEase(); if (vw.z > 1.01) { vw.z = 1; vMove(0); } else vZoom(Math.min(3, vMax()), e.clientX, e.clientY); return; }
  vTap = { at: now, x: e.clientX, y: e.clientY };
  vw.tapT = setTimeout(() => { if (!$("vSheet").hidden) vSheet(null); else $("viewer").classList.toggle("bare"); }, 300);
}
addEventListener("pointerup", vLift); addEventListener("pointercancel", vLift);
vStage.addEventListener("wheel", e => { e.preventDefault(); if (vw.cur && !isVideo(items[vw.n])) { vZoom(vw.z * Math.exp(-e.deltaY * .002), e.clientX, e.clientY); } }, { passive: false });
addEventListener("resize", () => { if ($("viewer").open) { vClamp(); vApply(); } });
$("viewer").addEventListener("keydown", e => { const s = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (s && items[vw.n + s] && e.target.tagName !== "VIDEO") { e.preventDefault(); vShow(vw.n + s, s); } });

/* ---------- buttons ---------- */
function vHeart() { const on = !!items[vw.n]?.fav; icon($("vFav"), on ? "heart" : "heartOff"); $("vFav").setAttribute("aria-pressed", on); $("vFav").setAttribute("aria-label", on ? "Remove from favorites" : "Add to favorites"); }
$("vFav").onclick = async () => { const i = items[vw.n]; if (!i) return; sfx.click(); i.fav = !i.fav; vHeart(); try { await galRun("readwrite", m => { m.put(i); }); } catch (e) { console.warn(e); i.fav = !i.fav; vHeart(); vNote("That couldn't be saved."); } };
function vSheet(kind, ...nodes) { const s = $("vSheet"), same = s.dataset.kind === kind && !s.hidden; s.hidden = !kind || same; s.dataset.kind = s.hidden ? "" : kind; s.replaceChildren(...(s.hidden ? [] : nodes)); for (const [b, k] of [["vInfo", "info"], ["vMore", "more"], ["vDel", "delete"]]) $(b).setAttribute("aria-expanded", s.dataset.kind === k); }
const vBtn = (text, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "big " + cls; b.textContent = text; b.onclick = () => { sfx.click(); fn(); }; return b; };
const vText = t => { const p = document.createElement("p"); p.textContent = t; return p; };
$("vInfo").onclick = () => { const i = items[vw.n], c = vw.cur; if (!c) return; sfx.click(); const m = c.el, w = m.naturalWidth || m.videoWidth, h = m.naturalHeight || m.videoHeight, dl = document.createElement("dl");
  const kb = c.file.size / 1024, rows = [["Taken", new Date(i.id).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })], ["Filter", i.look], ["Size", (w ? `${w} × ${h}, ` : "") + (kb > 1000 ? (kb / 1024).toFixed(1) + " MB" : Math.round(kb) + " KB")], ["File", i.name]];
  for (const [k, v] of rows) if (v) { const a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; dl.append(a, b); } vSheet("info", dl); };
$("vShare").onclick = async () => { const f = vw.cur?.file; if (!f) return; sfx.click(); vSheet(null);
  try { if (nativeApp && await nativeTransfer(f, "share")) return; if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); vNote("Sharing isn't available here. Save it from More instead."); }
  catch (e) { if (e.name !== "AbortError") { console.warn(e); vNote("Sharing didn't open. Try saving it from More."); } } };
// opens it with no filter on, and remembers the camera's own look for afterwards
$("vEdit").onclick = () => { const f = vw.cur?.raw; if (!f) return; sfx.click(); $("viewer").close(); $("gal").close(); keepLook(); load(f); };
$("vClip").onclick = () => { const f = vw.cur?.raw; if (!f) return; sfx.click(); vSheet(null); vw.cur.el.pause?.(); clipper.open(items[vw.n], f); };
$("vDel").onclick = () => { if (!vw.cur) return; sfx.click(); const i = items[vw.n], row = document.createElement("div"); row.className = "row";
  row.append(vBtn("Cancel", "", () => vSheet(null)), vBtn("Delete", "danger", async () => { try { await galDrop([i.id]); } catch (e) { console.warn(e); return vNote("That couldn't be deleted."); } vAfterDrop(); }));
  vSheet("delete", vText(`Delete this ${isVideo(i) ? "video" : "pix"} from Pixelr? Copies saved to your phone stay.`), row); };
async function vAfterDrop() { const n = vw.n; await galDraw(); if (items.length) vShow(Math.min(n, items.length - 1)); else $("viewer").close(); }
$("vMore").onclick = () => { const c = vw.cur, i = items[vw.n]; if (!c) return; sfx.click();
  const save = vBtn(iOS ? "Save to Photos" : android || nativeApp ? "Save to phone" : "Download", "go", async () => { vSheet(null);
    if (iOS && navigator.canShare?.({ files: [c.file] })) { vNote(`In the menu that opens, choose Save ${isVideo(i) ? "Video" : "Image"}.`); return navigator.share({ files: [c.file] }).catch(() => { }); }
    vNote(await saveFile(c.file) ? "Saved to your phone." : "Couldn't save it. Check storage permissions."); });
  const l = [save]; if (!isVideo(i) && !isGif(i)) l.push(vBtn("Print frame, story or post", "", () => { vSheet(null); show(c.raw, i.name, i); $("rBack").textContent = "Back to your pix"; }));
  l.push(vBtn("Make a video", "", () => { vSheet(null); c.el.pause?.(); if (!editor.open([() => c.raw])) vNote("Making a video needs a newer browser. Update it, or try Chrome."); }));
  vSheet("more", ...l); };
$("vBack").onclick = () => { sfx.click(); $("viewer").close(); };
$("viewer").onclose = () => { clearTimeout(vw.tapT); vF.clear(); vg = null; $("viewer").classList.remove("bare");
  if ($("viewer").open) return; // another pix was opened before this ran, and it must stay
  vw.seq++; vTrim(); vw.cur = null; vEl.replaceChildren(); vSheet(null); vReset(); $("vNote").textContent = ""; if ($("gal").open) galDraw(); syncVolumeShutter(); };
$("viewer").addEventListener("cancel", e => { if (!$("vSheet").hidden) { e.preventDefault(); vSheet(null); } });
function galOpen(n) { if (!items[n]) return; if (!$("viewer").open) $("viewer").showModal(); return vShow(n); }
// the frame may have been changed, or the pix deleted, on the print frame screen
$("result").addEventListener("close", () => { if ($("viewer").open && items[vw.n] && vw.frame !== frameKey()) vShow(vw.n); });
