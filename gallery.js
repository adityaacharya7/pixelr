"use strict";
/* The Pixelr gallery: everything you shoot is kept on this device. Loaded after app.js. */
let _galDB = null;
const galDB = () => _galDB ??= new Promise((ok, no) => {
  const r = indexedDB.open("pixelr", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("meta", { keyPath: "id" }); r.result.createObjectStore("data"); };
  r.onsuccess = () => {
    const db = r.result;
    db.onclose = db.onversionchange = () => { if (_galDB) _galDB = null; try { db.close(); } catch { } };
    ok(db);
  };
  r.onerror = () => { _galDB = null; no(r.error); };
});
async function galRun(mode, fn) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const db = await galDB();
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction(["meta", "data"], mode), r = fn(t.objectStore("meta"), t.objectStore("data"));
        t.oncomplete = () => ok(r?.result);
        t.onerror = t.onabort = () => no(t.error || Error("storage"));
      });
    } catch (e) {
      if (attempt === 0 && (e?.name === "InvalidStateError" || e?.name === "TransactionInactiveError")) {
        _galDB = null;
        continue;
      }
      throw e;
    }
  }
}
const galList = async () => (await galRun("readonly", m => m.getAll())).reverse();
const mended = b => wholeVideo(b).catch(e => (console.warn(e), b));
const galFile = async i => {
  const raw = await galRun("readonly", (m, d) => d.get(i.id));
  const b = raw instanceof Blob ? raw : new Blob([raw], { type: i.type });
  return new File([await mended(b)], i.name, { type: i.type });
};
const galDrop = ids => galRun("readwrite", (m, d) => { ids.forEach(id => { m.delete(id); d.delete(id); }); });

let items = [], picked = null, urls = [], autoSave = false, lastId = 0; try { autoSave = !iOS && localStorage.autosave === "1"; } catch { }
const _thumbCv = document.createElement("canvas"); _thumbCv.width = _thumbCv.height = 200;
const _thumbCtx = _thumbCv.getContext("2d");
async function thumbOf(from, w, h) {
  const s = 200, k = Math.max(s / w, s / h);
  _thumbCtx.imageSmoothingQuality = "high";
  _thumbCtx.clearRect(0, 0, s, s);
  _thumbCtx.drawImage(from, (s - w * k) / 2, (s - h * k) / 2, w * k, h * k);
  return (await new Promise(r => _thumbCv.toBlob(r, "image/jpeg", .78))).arrayBuffer();
}
async function keep(blob, name, look) { const video = blob.type.startsWith("video"); let thumb;
  if (video) { paint(); thumb = thumbOf(view, view.width, view.height); dirty = true; } else { const im = await createImageBitmap(blob); thumb = thumbOf(im, im.width, im.height); thumb.finally(() => im.close()); }
  // Store Blob directly (avoids copying multi-MB videos into JS ArrayBuffer RAM); backward-compatible with existing ArrayBuffers
  const item = { id: lastId = Math.max(Date.now(), lastId + 1), name, type: blob.type, thumb: await thumb, ...(look ? { look } : {}) };
  await galRun("readwrite", (m, d) => { m.put(item); d.put(blob, item.id); }); navigator.storage?.persist?.().catch(() => { }); galFace(item); return item; }
/* every finished pix or video comes through here */
let lastName = "", nth = 1;
// open: true shows it, false leaves it on the gallery button, and without it videos, booth strips and edits show unless Auto-save is on
async function finish(blob, name, open, look = "") { if (name === lastName) name = name.replace(/\./, `-${++nth}.`); else { lastName = name; nth = 1; }
  blob = await mended(blob); let item = null, card = null;
  // a pix is shown right away and stored behind it
  if ((open ?? !autoSave) && !blob.type.startsWith("video")) { show(blob, name, null, -1, look); card = shown; }
  try { item = await keep(blob, name, look); } catch (e) { console.warn(e); }
  if (card) { if (shown === card) { card.item = item; $("rDel").hidden = !item; } if (!autoSave && (shown !== card || item)) return; }
  if (open === false && item) { const b = $("galBtn"); b.classList.remove("got"); void b.offsetWidth; b.classList.add("got"); }
  if (autoSave) {
    const outBlob = (!blob.type.startsWith("video") && typeof wmFrame === "string" && wmFrame !== "none")
      ? await stampWatermark(blob, item?.id || Date.now(), wmFrame, look).catch(() => blob)
      : blob;
    const ok = await saveFile(new File([outBlob], name, { type: outBlob.type || blob.type }));
    toast(ok ? (item ? "Saved to your phone and gallery." : "Saved to your phone. The Pixelr gallery is full or blocked.") : (item ? "Couldn't save to your phone. Kept in Pixelr gallery." : "Couldn't save this one. Check storage permissions."), 2400);
    if (st.screen === "video") vid.play().then(playIcon, playIcon); dirty = true; return;
  }
  // nothing opened, so say where it went the first few times. One that couldn't be stored is always shown, or it would be lost
  if (open === false && item) { let n = 9; try { n = +localStorage.quietHints || 0; if (n < 3) localStorage.quietHints = n + 1; } catch { } if (n < 3) toast("Kept in Pixelr. Tap the gallery button to save or share it.", 2600); dirty = true; return; }
  if (!card) show(blob, name, item, -1, look); if (!item) $("saveHint").textContent = "This one isn't in your Pixelr gallery: storage is full or blocked. Save it now."; }
async function saveFile(f) {
  if (nativeApp) { try { return await nativeSave(f); } catch (e) { console.warn(e); return false; } }
  const a = document.createElement("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}

let faceUrl; function galFace(i) { const b = $("galBtn"); if (faceUrl) URL.revokeObjectURL(faceUrl); faceUrl = null; if (!i) return icon(b, "gallery"); const m = new Image(); m.alt = ""; m.src = faceUrl = URL.createObjectURL(new Blob([i.thumb], { type: "image/jpeg" })); b.replaceChildren(m); }
async function galDraw() { try { items = await galList(); } catch (e) { console.warn(e); items = []; } urls.forEach(u => URL.revokeObjectURL(u)); urls = []; galFace(items[0]);
  $("galGrid").replaceChildren(...items.map((i, n) => { const b = document.createElement("button"), m = new Image(), v = i.type.startsWith("video"), u = URL.createObjectURL(new Blob([i.thumb], { type: "image/jpeg" })); urls.push(u); m.loading = "lazy"; m.decoding = "async"; m.src = u; m.alt = ""; b.append(m); b.setAttribute("aria-label", `${v ? "Video" : "Pix"}, ${new Date(i.id).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`);
    if (v) { const s = document.createElement("i"); icon(s, "play"); b.append(s); } b.onclick = () => picked ? galPick(i, b) : galOpen(n); return b; }));
  $("galEmpty").hidden = items.length > 0; $("galSelect").hidden = !items.length; galBar(); }
function galBar() { const n = picked?.size || 0; $("galSelect").textContent = picked ? "Cancel" : "Select"; $("galActs").hidden = !picked; $("gal").classList.toggle("picking", !!picked); $("galTitle").textContent = !picked ? "Your pix" : n ? `${n} selected` : "Select pix";
  const canMultiShare = !!navigator.canShare;
  $("galDel").disabled = !n;
  $("galShare").disabled = !n || (!canMultiShare && nativeApp && n > 1);
  $("galDel").textContent = "Delete"; $("galShare").textContent = iOS ? "Save or share" : "Share"; $("galShare").hidden = !canMultiShare && !nativeApp; $("galSave").hidden = iOS; $("galSave").disabled = !n; }
// files start loading as you select them, and Save/Share await any still in flight
function galPick(i, b) { if (picked.has(i.id)) picked.delete(i.id); else picked.set(i.id, galFile(i).catch(() => null)); b.setAttribute("aria-pressed", picked.has(i.id)); galBar(); }
async function galFiles() { return (await Promise.all([...picked.values()])).filter(Boolean); }
let galOpenSeq = 0;
function cancelGalOpen() { galOpenSeq++; }
async function galOpen(n) { const i = items[n]; if (!i) return; const seq = ++galOpenSeq; try { const f = await galFile(i); if (seq !== galOpenSeq) return; show(f, i.name, i, n); } catch (e) { if (seq !== galOpenSeq) return; console.warn(e); toast("That one couldn't be opened."); } }
function galStop() { picked = null; for (const b of $("galGrid").children) b.removeAttribute("aria-pressed"); galBar(); }

$("galBtn").onclick = async () => { if (rec || snapping) return; if (counting) countCancel = true; sfx.pop(); picked = null; if (saving) await Promise.race([saves, wait(4000)]); await galDraw(); if ($("gal").open) return; $("gal").showModal(); syncVolumeShutter(); $("galGrid").scrollTop = 0; };
$("galClose").onclick = () => { sfx.click(); $("gal").close(); }; $("gal").onclose = () => { cancelGalOpen(); galStop(); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; $("galGrid").replaceChildren(); syncVolumeShutter(); dirty = true; };
$("galSelect").onclick = () => { sfx.click(); if (picked) return galStop(); picked = new Map(); for (const b of $("galGrid").children) b.setAttribute("aria-pressed", false); galBar(); };
$("galShare").onclick = async () => {
  $("galShare").disabled = true; const files = await galFiles(); $("galShare").disabled = !(picked?.size);
  if (!files.length) return $("galNote").textContent = "Couldn't load the selected files.";
  if (nativeApp && files.length === 1) {
    try { if (await nativeTransfer(files[0], "share")) { galStop(); return; } } catch (e) { console.warn(e); $("galNote").textContent = "Sharing didn't open. Try saving instead."; return; }
  }
  if (!navigator.canShare?.({ files })) return $("galNote").textContent = "These can't be shared together. Try fewer, or only pix or only videos.";
  try { await navigator.share({ files }); galStop(); } catch (e) { if (e.name !== "AbortError") $("galNote").textContent = "Sharing didn't open. Try fewer at once."; }
};
$("galSave").onclick = async () => { $("galSave").disabled = true; const files = await galFiles(); galStop(); let failed = 0; for (const x of files) { if (!await saveFile(x)) failed++; await wait(250); } if (failed) $("galNote").textContent = `${failed} item${failed > 1 ? "s" : ""} couldn't be saved. Check storage permissions.`; };
$("galDel").onclick = async () => { const b = $("galDel"), n = picked.size; if (!b.textContent.startsWith("Tap")) return b.textContent = `Tap again to delete ${n}`; await galDrop([...picked.keys()]); picked = null; await galDraw(); };

/* delete, and swipe between pix, on the viewing screen */
$("rDel").onclick = async () => { const b = $("rDel"); if (!b.textContent.startsWith("Tap")) return b.textContent = "Tap again to delete"; await galDrop([shown.item.id]); $("result").close(); if ($("gal").open) await galDraw(); else galList().then(l => galFace(l[0])).catch(() => { }); };
let sx = null; $("shot").addEventListener("pointerdown", e => { sx = [e.clientX, e.clientY]; });
$("shot").addEventListener("pointerup", e => { if (!sx || shown.at < 0) return; const dx = e.clientX - sx[0], dy = e.clientY - sx[1]; sx = null; const n = shown.at + (dx < 0 ? 1 : -1); if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5 && items[n]) galOpen(n); });
addEventListener("keydown", e => { if (!$("result").open || shown.at < 0 || e.target.closest("input,textarea,[contenteditable]")) return; const n = shown.at + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : NaN); if (items[n]) galOpen(n); });

/* auto-save switch */
$("autoSave").checked = autoSave; $("autoSave").onchange = e => { sfx.click(); autoSave = e.target.checked; if ($("setAutoSave")) $("setAutoSave").checked = autoSave; try { localStorage.autosave = autoSave ? "1" : "0"; } catch { } };
$("autoRow").hidden = iOS; $("galNote").textContent = nativeApp ? "Auto-saved pix go straight to your Gallery's Pixelr album." : iOS ? "iPhone doesn't let websites save to Photos by themselves. Tap Select, choose some, then Save or share to add them to Photos." : android ? "Auto-saved pix go to Downloads, which your phone's gallery shows as an album." : "Auto-saved pix go to your downloads folder.";
galList().then(l => { lastId = l[0]?.id || 0; galFace(l[0]); }).catch(() => { });
