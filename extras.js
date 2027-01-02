"use strict";
/* Filter search, the My Presets window, double exposure and light trails. Loaded after app.js. */

/* ---------- filter search ---------- */
// words people may type that aren't in a filter's name or group
const TAGS = {
  "black and white bw b&w mono monochrome grey gray": "f_mono100 f_mono400 f_mono3200 f_ortho noir film mv_sincity mv_giediprime n_tintype mac news sketch",
  "neon night city lights cyberpunk": "cyber neon m_nightcity f_cine800 f_night1600 d_smear nightterm mv_br2049 mv_bladerunner mv_neondemon mv_atomic mv_fallenangels mv_cyberpunk mv_akira mv_tron mv_johnwick",
  "blue cold teal": "d_blue mv_ghost mv_tron mv_atomic mv_dragontattoo mv_shapeofwater mv_br2049 f_turquoise n_cyan blueprint",
  "warm orange gold sunny summer": "golden m_sunset d_warm d_candle f_gold f_holiday mv_br2049 mv_madmax mv_dune mv_sicario mv_oppenheimer mv_batman sepia",
  "green": "mv_matrix mv_fallenangels mv_shapeofwater f_green400 matcha pocket nv d_nightshot term rain mv_midsommar",
  "pink purple magenta": "d_pink pastel f_purple mv_neondemon mv_mandy mv_budapest mv_euphoria mv_cyberpunk synth",
  "red": "ruby f_redscale mv_godforgives mv_moodforlove mv_hero mv_sincity mv_mandy mv_akira",
  "soft bright dreamy glow mist haze bloom": "mist dreamy pastel mv_midsommar mv_euphoria f_slide100 f_portrait160",
  "minecraft blocks pixel": "craft painting build pocket bit8 bit16 pixart", "game cartoon anime drawing outline comic": "pixart",
  "vhs tape video camera": "vhs d_minidv d_handheld super8", "seven": "mv_se7en", "kodak fuji": "f_gold f_portrait400 f_velvet f_ultra f_cine800",
  "gopro skate round wide bulge": "fisheye", "sparkle starburst cross twinkle glitter bling": "stars", "love romantic valentine bokeh pink": "hearts", "tilt shift tiltshift tiny toy model small diorama blur": "mini",
  "skin face selfie people portrait": "m_portrait f_portrait160 f_portrait400 f_portrait800 d_mirror"
};
const plainText = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9& ]+/g, " ").replace(/\s+/g, " ").trim();
const tagsOf = f => { const id = f.base || f.id; let t = ""; for (const k in TAGS) if (TAGS[k].split(" ").includes(id)) t += " " + k; return plainText(t); };
function findLooks(text) {
  const words = plainText(text).split(" ").filter(Boolean); if (!words.length) return [...ALL];
  const found = [];
  ALL.forEach((f, at) => {
    const name = plainText(f.name), rest = ` ${plainText(f.cat === "Mine" ? "mine my preset" : f === FX[0] ? "no filter" : f.cat)} ${tagsOf(f)}`; let score = 0;
    for (const w of words) { const s = name.startsWith(w) ? 0 : (" " + name).includes(" " + w) ? 1 : w.length > 1 && name.includes(w) ? 2 : rest.includes(" " + w) ? 3 : -1; if (s < 0) return; score += s; }
    found.push([score, at, f]);
  });
  return found.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(r => r[2]);
}
/* ---------- all filters, in a sheet ---------- */
let findCat = "All", findRaf = 0; const findEye = new IntersectionObserver(l => { for (const e of l) { const b = e.target; if (!e.isIntersecting) queue = queue.filter(q => q !== b); else if (b.dataset.td !== String(thumbGen) && !queue.includes(b)) queue.push(b); } }, { root: $("findList"), rootMargin: "120px 0px" });
function openLook(f) {
  $("findBox").close();
  // show it in its own group, even from Favs, so it can be seen in the strip
  if (st.cat === "Favs" && f !== FX[0] && !favs.includes(f.id)) { st.cat = f.cat; choose(f); buildBar(); } else choose(f);
}
const about = f => [f === FX[0] ? "The plain camera" : f.cat, f.date && "Date stamp", f.paper && "Frame color", f.wheel && "Any color"].filter(Boolean).join(" · ");
function drawFound() {
  const q = $("findText").value, all = findLooks(q), l = q.trim() ? all : all.filter(f => findCat === "All" || (findCat === "Favs" ? favs.includes(f.id) : f.cat === findCat));
  $("findNone").hidden = !!l.length; $("findNone").textContent = q.trim() ? `No filter matches “${q.trim()}”. Try a color, a mood or a film.` : findCat === "Favs" ? "Tap a star to keep a filter here." : "Your saved presets will be here.";
  for (const c of $("findCats").children) c.setAttribute("aria-pressed", !q.trim() && c.dataset.cat === findCat);
  findEye.disconnect(); queue = [];
  $("findList").replaceChildren(...l.map(f => {
    const row = document.createElement("div"), b = document.createElement("button"), c = document.createElement("canvas"), t = document.createElement("span"), n = document.createElement("b"), d = document.createElement("small"), i = document.createElement("i"), s = document.createElement("button");
    row.className = "find-row"; b.type = s.type = "button"; b.className = "find-use"; b.dataset.fx = f.id; n.textContent = f.name; d.textContent = about(f); t.append(n, d); b.append(c, t, i); b.setAttribute("aria-pressed", f === st.fx); b.onclick = () => openLook(f);
    const hit = thumbCache.get(f.id); if (hit) { c.width = hit.width; c.height = hit.height; c.getContext("2d").drawImage(hit, 0, 0); b.dataset.td = String(thumbGen); } findEye.observe(b); row.append(b);
    if (f !== FX[0]) { s.className = "find-fav"; icon(s, "star"); const mark = () => { const on = favs.includes(f.id); s.setAttribute("aria-pressed", on); s.setAttribute("aria-label", (on ? "Remove from favorites: " : "Add to favorites: ") + f.name); }; mark();
      s.onclick = () => { const at = favs.indexOf(f.id); if (at >= 0) favs.splice(at, 1); else favs.unshift(f.id); keepFavs(); sfx.click(); mark(); syncFavBtn(); }; row.append(s); }
    return row;
  }));
  const at = !q.trim() && $("findList").querySelector(".find-use[aria-pressed=true]"); if (at) at.scrollIntoView({ block: "center" }); else $("findList").scrollTop = 0;
}
["All", "Favs", "Mine", ...CATS].forEach(c => { const b = document.createElement("button"); b.type = "button"; b.dataset.cat = c; b.textContent = c === "Favs" ? "★ Favs" : c; b.onclick = () => { sfx.tick(true); findCat = c; $("findText").value = ""; drawFound(); b.scrollIntoView({ inline: "center", block: "nearest" }); }; $("findCats").append(b); });
// the camera stands still behind the sheet, so its last frame is used for every small picture
function findTick() { findRaf = 0; if (!$("findBox").open) return; findRaf = requestAnimationFrame(findTick); if (ready() && (queue.length || eng.hasPendingThumb())) try { thumbs(); } catch (e) { console.error(e); queue = []; } }
function openFind(type) {
  if (rec || st.trail || snapping) return toast("Finish this one first, or pick a filter below.", 2200); // the picture stands still behind a window, and so would the video
  sfx.click(); $("findText").value = ""; findCat = "All"; if (ready()) { eng.upload(src()); fed = []; newFrame = true; }
  $("findBox").showModal(); drawFound(); if (type) $("findText").focus(); syncVolumeShutter(); findTick();
}
$("findBtn").onclick = () => openFind(true);
$("findText").oninput = drawFound;
$("findForm").onsubmit = e => { e.preventDefault(); const f = $("findText").value.trim() && findLooks($("findText").value)[0]; if (f) openLook(f); };
$("findClose").onclick = () => { sfx.click(); $("findBox").close(); };
$("findBox").onclick = e => { if (e.target !== $("findBox")) return; const r = $("findBox").getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) $("findBox").close(); };
$("findBox").onclose = () => { findEye.disconnect(); queue = []; $("findList").replaceChildren(); if (st.cat === "Favs") buildBar(); syncVolumeShutter(); dirty = true; queueVisibleThumbs(); };

/* ---------- My Presets ---------- */
function presetNow() {
  const adj = {}; for (const k in S0) if (st.adj[k] !== S0[k]) adj[k] = st.adj[k];
  return { base: st.fx.base || st.fx.id, adj, strength: st.strength, size: sizeOf(st.fx), shape: st.aspect, tone: st.fx.tone };
}
function presetSummary() {
  const p = presetNow(), base = FX_MAP.get(p.base), n = Object.keys(p.adj).length, bits = [base.name];
  if (p.strength !== 100 && base !== FX[0]) bits.push(`${Math.round(p.strength)}% strength`);
  if (base.cols && p.size !== 50) bits.push("your size");
  if (p.tone) bits.push("your color");
  if (n) bits.push(`${n} adjustment${n > 1 ? "s" : ""}`);
  if (p.shape) bits.push(`${SHAPES[p.shape][0]} shape`);
  return bits;
}
function drawPresets() {
  const bits = presetSummary(), any = bits.length > 1 || st.fx !== FX[0];
  $("preNow").textContent = any ? "Saves " + bits.join(" + ") : "Pick a filter or change a setting first, then save it here.";
  $("preSave").disabled = $("preName").disabled = !any;
  const l = presets.list(); $("preListWrap").hidden = !l.length;
  $("preList").replaceChildren(...l.map(f => {
    const row = document.createElement("div"), n = document.createElement("button"), d = document.createElement("button"), s = document.createElement("small");
    row.className = "pre-row"; n.type = d.type = "button"; n.className = "pre-use"; n.append(f.name); s.textContent = FX_MAP.get(f.base).name; n.append(s);
    n.onclick = () => { $("presetBox").close(); choose(f); };
    d.className = "big"; d.textContent = "Delete"; d.setAttribute("aria-label", "Delete " + f.name);
    d.onclick = () => { sfx.click(); if (d.textContent === "Delete") { d.textContent = "Sure?"; setTimeout(() => d.isConnected && (d.textContent = "Delete"), 2500); return; } dropPreset(f); };
    row.append(n, d); return row;
  }));
}
function keepFavs() { try { localStorage.favs = JSON.stringify(favs); } catch { } }
function dropPreset(f) {
  try { presets.drop(f); } catch { return toast("That preset couldn't be deleted."); }
  FX_MAP.delete(f.id); const i = favs.indexOf(f.id); if (i >= 0) { favs.splice(i, 1); keepFavs(); }
  if (st.fx === f) choose(FX_MAP.get(f.base)); buildBar(); drawPresets();
}
function openPresets() {
  if (rec || st.trail) return; $("preName").value = st.fx.cat === "Mine" ? st.fx.name : ""; drawPresets(); $("presetBox").showModal(); syncVolumeShutter();
}
$("aPreset").onclick = () => { sfx.click(); openPresets(); };
$("preForm").onsubmit = e => {
  e.preventDefault(); const name = $("preName").value.trim() || presetSummary().slice(0, 1) + " " + (presets.list().length + 1); let r;
  try { r = presets.save({ ...presetNow(), name }); } catch (err) { console.warn(err); return toast("This device is out of space for presets."); }
  if (r.old) { FX_MAP.delete(r.old.id); const i = favs.indexOf(r.old.id); if (i >= 0) { favs[i] = r.made.id; keepFavs(); } }
  FX_MAP.set(r.made.id, r.made); sfx.pop(); $("presetBox").close();
  st.cat = "Mine"; try { localStorage.lastCat = "Mine"; } catch { }
  choose(r.made); buildBar(); toast(r.old ? `${r.made.name} updated.` : `${r.made.name} saved in Mine.`, 2400);
};
$("preClose").onclick = () => { sfx.click(); $("presetBox").close(); };
$("presetBox").onclose = () => { syncVolumeShutter(); dirty = true; };

/* ---------- special shots: double exposure and light trails ---------- */
const SHOTS = ["Single", "Double", "Trails"], TRAIL_MAX = 60;
let ghost = null; // the first half of a double exposure, before any filter
const shotOn = () => st.screen === "camera" && (st.mode === "photo" || st.mode === "pro") ? st.shot : 0;
function clearGhost() { freeCanvas(ghost); ghost = null; freeCanvas($("ghost")); $("ghost").hidden = true; }
function syncShot() {
  const on = shotOn(); if (ghost && on !== 1) clearGhost();
  $("shotVal").textContent = SHOTS[st.shot]; $("shotBtn").setAttribute("aria-pressed", st.shot > 0); $("shotBtn").setAttribute("aria-label", "Shot type: " + ["single", "double exposure", "light trails"][st.shot]);
  $("shotChip").hidden = !on; $("shotChip").textContent = on === 1 ? (ghost ? "Double 2/2 ×" : "Double 1/2 ×") : "Trails ×";
  $("shotChip").setAttribute("aria-label", ghost ? "Throw away the first exposure" : on === 1 ? "Turn off double exposure" : "Turn off light trails");
  syncMenuDot();
}
function setShot(i) { st.shot = i; syncShot(); }
$("shotBtn").onclick = () => { sfx.click(); setShot((st.shot + 1) % SHOTS.length); toast(!st.shot ? "" : !shotOn() ? "Switch to Pix to use it." : st.shot === 1 ? "Two pix become one. Take the first." : "Keep the phone still. Tap to start, tap again to finish.", 3200); };
$("shotChip").onclick = () => { if (snapping) return; sfx.click(); if (ghost) { clearGhost(); syncShot(); } else setShot(0); };

// draws a finished picture off screen, at full size, without disturbing the live view
function develop(o) {
  const d = eng.render(paintArgs({ thumb: true, mix: st.strength / 100, fixed: null, ...o })), c = document.createElement("canvas");
  if (!d) throw Error("nothing drawn"); c.width = d.width; c.height = d.height; c.getContext("2d").putImageData(d, 0, 0); return c;
}
const jpeg = c => new Promise(r => c.toBlob(r, "image/jpeg", .94)).finally(() => freeCanvas(c));
async function deliver(made, name, look) { const job = savePix(made, name, st.review, look); if ((st.review ?? !autoSave) || saving >= 3) await job; }

async function doubleExposure() {
  if (snapping || !ready()) return; snapping = true;
  const mine = token;
  try {
    const c = await snapCanvas(st.photoMax, false, true);
    if (mine !== token || shotOn() !== 1) return freeCanvas(c);
    if (!ghost) {
      ghost = c; const g = $("ghost"), k = Math.min(1, 900 / Math.max(c.width, c.height)); g.width = c.width * k | 0; g.height = c.height * k | 0;
      g.getContext("2d").drawImage(c, 0, 0, g.width, g.height); g.hidden = false; syncShot(); toast("First one's in. Line up the second and shoot again.", 3200); return;
    }
    // like film: each exposure gets a bit less light, then they add up. The first is cropped to the second one's shape
    const m = document.createElement("canvas"), W = m.width = c.width, H = m.height = c.height, x = m.getContext("2d"), k = Math.max(W / ghost.width, H / ghost.height), w = ghost.width * k, h = ghost.height * k;
    x.drawImage(ghost, (W - w) / 2, (H - h) / 2, w, h); x.fillStyle = "rgba(0,0,0,.2)"; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = "screen"; x.globalAlpha = .8; x.drawImage(c, 0, 0); freeCanvas(c);
    const name = stamp() + "-double.jpg", look = lookName(); let out;
    try { eng.upload(m); out = develop({ long: Math.max(W, H), aspect: W / H, crop: [0, 0, 1, 1] }); }
    finally { freeCanvas(m); fed = []; newFrame = true; if (ready()) eng.upload(src()); dirty = true; }
    clearGhost(); syncShot(); await deliver(jpeg(out), name, look);
  } catch (e) { console.error(e); toast("That pix couldn't be taken. Try again.", 2400); }
  finally { snapping = false; }
}

/* Adds up camera frames until it is tapped again or max seconds pass, then saves the result.
   mode: 1 keeps bright lights only, 2 averages, 3 averages small groups and keeps the brightest. begin and end change the camera around it */
let cutShort = false; // tell the person on their return, once the camera is back
document.addEventListener("visibilitychange", () => { if (!document.hidden && cutShort) { cutShort = false; setTimeout(toast, 1500, "The long exposure stopped because Pixelr was closed or the screen turned off.", 5000); } });
async function longShot({ mode = 1, batch = 1, max, least = 0, text, file, look = lookName, size = false, follow = false, begin, tick, end }) {
  if (snapping || !ready()) return; snapping = true;
  const mine = token, native = nat.on, name = stamp() + file; let timer, lock = null, over, begun = false, t0 = 0, early = false;
  const ended = new Promise(r => over = r); // least: seconds before the first frame is in, so finishing sooner has to wait for it
  st.trail = { stop: keep => { if (keep && begun && performance.now() - t0 < least * 1000) early = true; else over(keep && begun); } };
  st.peek = false; $("peekBadge").hidden = true; if (g) { clearTimeout(g.hold); g.used = true; } // a finger already down stops counting
  try {
    setMenu(false); toast(""); sfx.recStart(); body.classList.add("exposing"); $("shutter").setAttribute("aria-label", "Finish now and save"); $("shotChip").hidden = true;
    navigator.wakeLock?.request("screen").then(w => st.trail ? lock = w : w.release()).catch(() => { });
    if (begin) { if (await Promise.race([begin().then(() => 1), ended]) !== 1 || mine !== token || document.hidden) return; }
    if (native) await nat.trails(mode, batch, follow); else { eng.trails(mode, batch); fed = []; newFrame = true; }
    begun = true; syncRawCam(); dirty = true;
    t0 = performance.now(); let n = 0; const show = () => { const at = (performance.now() - t0) / 1000, s = at | 0; $("rectime").textContent = early ? "FINISHING" : text(s); if (++n % 10 === 0) tick?.(); if (mine !== token || document.hidden) over(false); else if (s >= max || early && at >= least) over(true); };
    $("rectime").hidden = false; show(); timer = setInterval(show, 200);
    if (!await ended || mine !== token) { if (document.hidden) cutShort = true; return; }
    clearInterval(timer); $("rectime").textContent = "SAVING";
    const by = look(), [w, h] = dims(src()), full = native ? (size ? Math.max(nat.info.width, nat.info.height) : 2560) : Math.max(w, h), long = st.fx.id === "none" ? full : st.photoMax; let made;
    if (native) { made = nat.shoot(long, true).done; await made; } else made = jpeg(develop({ long }));
    sfx.recStop(); await deliver(made, name, by);
    if (follow && native) toast(nat.lined > 0 ? "Stars lined up." : "Too few stars to line up, so this pix was stacked the usual way.", 4200);
  } catch (e) { console.error(e); toast("That long exposure couldn't be saved. Try again.", 2400); }
  finally {
    clearInterval(timer); st.trail = null; if (native) nat.trails(0).catch(e => console.warn(e)); else eng.trails(0);
    lock?.release().catch(() => { }); $("rectime").hidden = true; body.classList.remove("exposing"); $("shutter").setAttribute("aria-label", "Take a pix");
    end?.(); fed = []; newFrame = dirty = true; syncRawCam(); snapping = false; syncShot();
  }
}
const lightTrails = () => longShot({ max: TRAIL_MAX, text: s => `TRAILS ${s}s`, file: "-trails.jpg" });
syncShot();
