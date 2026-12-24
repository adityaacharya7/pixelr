"use strict";
/* Astro mode: focus locked at infinity, manual ISO and shutter where the camera allows them, and many frames added up over
   seconds or minutes. "Stars" averages them, which removes noise so faint stars can be brightened; "Star trails" keeps the
   brightest light each spot has seen. Loaded after extras.js; camera controls come from camera.js. */
const sky = { type: "stars", secs: 30, shutter: 0, iso: 0, ev: 0, red: false, open: true }; // shutter in seconds; 0 means not chosen yet
try { const s = JSON.parse(localStorage.astro || "{}"); for (const k in sky) if (typeof s[k] === typeof sky[k]) sky[k] = s[k]; } catch { }
const skyKeep = () => { try { localStorage.astro = JSON.stringify(sky); } catch { } };
const astroOn = () => st.mode === "astro" && st.screen === "camera";
const SKY_TIMES = [10, 30, 60, 120, 300, 600], SKY_SHUTTERS = [1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 15, 30], SKY_ISOS = [200, 400, 800, 1600, 3200, 6400, 12800];
const SKY_ADJ = { adj: [.8, 1, 1.12], a2: [0, 0, 0, 0], a3: [0, 0, 0, 0], flare: 0 };
const secsText = s => s < 60 ? s + "s" : s / 60 + "m", shutterText = s => s < .9 ? `1/${Math.round(1 / s)}` : +s.toFixed(1) + "s";
const nearest = (l, v) => l.reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a);

/* ---------- what this camera can do ---------- */
function skyCan() {
  const iso = range("iso"), time = range("exposureTime"), manual = !!(iso && time && has("exposureMode", "manual"));
  const top = manual ? (nat.on && nat.info.timeTop || time.max) / 10000 : 0;
  let shutters = manual ? SKY_SHUTTERS.filter(s => s <= top * 1.001 && s * 10000 >= time.min) : [], isos = manual ? SKY_ISOS.filter(v => v >= iso.min && v <= iso.max) : [];
  if (manual && !shutters.length) shutters = [top]; if (manual && !isos.length) isos = [Math.round(iso.max)];
  return { manual, shutters: shutters.slice(-7), isos: isos.slice(-6), infinity: !!range("focusDistance") && has("focusMode", "manual") };
}
// the choice made earlier, or the nearest this camera has. 2 seconds and ISO 1600 suit a dark sky on most phones
const skyShutter = can => can.manual ? nearest(can.shutters, sky.shutter || 2) : 0, skyIso = can => can.manual ? nearest(can.isos, sky.iso || 1600) : 0;

/* ---------- camera settings ---------- */
// while framing, the shutter stays quick and the ISO high so the view keeps moving; the real settings go on when it starts
function skyAim(shoot = false) {
  if (!astroOn() || !hw.track) return false; const can = skyCan(), o = { pointsOfInterest: undefined };
  if (can.infinity) { clearTimeout(focusT); o.focusMode = "manual"; o.focusDistance = range("focusDistance").max; }
  if (can.manual) { const s = Math.min(skyShutter(can), sky.secs / 2); o.exposureMode = "manual"; o.iso = shoot ? skyIso(can) : can.isos.at(-1); o.exposureTime = (shoot ? s : Math.min(s, .125)) * 10000; }
  else if (range("exposureCompensation")) o.exposureCompensation = range("exposureCompensation").max;
  if (hw.cons.torch) { o.torch = false; $("torch").setAttribute("aria-pressed", false); }
  levFresh = true; return camSet(o);
}
function skyRelease() {
  if (!hw.track) return; const ev = range("exposureCompensation");
  camSet({ iso: undefined, exposureTime: undefined, focusDistance: undefined, focusMode: has("focusMode", "continuous") ? "continuous" : undefined, exposureMode: has("exposureMode", "continuous") ? "continuous" : undefined, exposureCompensation: ev ? Math.max(0, ev.min) : undefined });
}

/* ---------- brightness ---------- */
// takes the glow off the background and lifts what is left. light: brightness of the picture, sorted, 0 to 255
function skyLevels(light) {
  const mid = light[light.length >> 1] / 255, t = Math.min(1, Math.max(0, (mid - .12) / .23)), black = mid * .6 * (1 - t * t * (3 - 2 * t));
  const gain = Math.min(14, Math.max(1, .10 / (mid - black + .004))) * 2 ** sky.ev; return [black, black + 1 / gain];
}

/* ---------- entering and leaving ---------- */
let skyLook = null;
function syncAstro() {
  const on = st.mode === "astro";
  if (on && !skyLook) {
    skyLook = holdLook(); choose(FX[0]); if (!$("adjbox").hidden) showAdj(false);
    toast("Rest the phone on something still and point it at the sky.", 4200);
    if (st.facing === "user" && (android || iOS) && st.screen === "camera") { st.facing = "environment"; openCamera(); } else skyAim();
  } else if (!on && skyLook) { const h = skyLook; skyLook = null; skyRelease(); putLook(h); }
  body.classList.toggle("red-light", on && sky.red); levFresh = dirty = true; if (on) drawSky();
}
function skyReady() { if (st.mode === "astro") { if (st.fx !== FX[0]) choose(FX[0]); skyAim(); drawSky(); } }

/* ---------- panel ---------- */
function drawSky() {
  const can = skyCan(), rows = [], row = (label, list, now, text, pick) => {
    const r = document.createElement("div"), n = document.createElement("span"), g = document.createElement("div"); r.className = "sky-row"; n.textContent = label; g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
    for (const v of list) { const b = document.createElement("button"); b.type = "button"; b.textContent = text(v); b.setAttribute("aria-pressed", v === now); b.onclick = () => { if (snapping) return; sfx.tick(true); pick(v); skyKeep(); drawSky(); }; g.append(b); }
    r.append(n, g); rows.push(r); };
  const stack = nat.on || eng?.half; if (!stack) sky.type = "trails";
  row("Shoot", stack ? ["stars", "trails"] : ["trails"], sky.type, v => v === "stars" ? "Stars" : "Star trails", v => { sky.type = v; });
  row("Time", SKY_TIMES, sky.secs, secsText, v => { sky.secs = v; });
  if (can.manual) {
    row("Shutter", can.shutters, skyShutter(can), shutterText, v => { sky.shutter = v; skyAim(); });
    row("ISO", can.isos, skyIso(can), String, v => { sky.iso = v; });
  }
  row("Bright", [-1, 0, 1, 2], sky.ev, v => v > 0 ? "+" + v : v === 0 ? "Auto" : String(v), v => { sky.ev = v; levFresh = dirty = true; });
  row("Screen", [false, true], sky.red, v => v ? "Red light" : "Normal", v => { sky.red = v; body.classList.toggle("red-light", v); });
  $("skyRows").replaceChildren(...rows);
  $("skySum").textContent = [sky.type === "stars" ? "Stars" : "Star trails", secsText(sky.secs), ...(can.manual ? [shutterText(skyShutter(can)) + " shutter", "ISO " + skyIso(can)] : [])].join(" · ");
  $("skyFold").setAttribute("aria-expanded", sky.open); $("skyFold").setAttribute("aria-label", `Astro settings: ${$("skySum").textContent}`); $("skyRows").hidden = $("skyNote").hidden = !sky.open;
  $("skyNote").textContent = (can.infinity ? "Focus is locked at infinity." : "This camera focuses by itself.") + (can.manual ? "" : nativeApp ? " It doesn't allow manual ISO or shutter, so those are automatic." : " This browser sets ISO and shutter itself.");
  for (const b of $("skyRows").querySelectorAll('[aria-pressed="true"]')) { const g = b.parentNode; g.scrollLeft = b.offsetLeft - g.clientWidth / 2 + b.offsetWidth / 2; }
}

$("skyFold").onclick = () => { if (snapping) return; sfx.click(); sky.open = !sky.open; skyKeep(); drawSky(); };

/* ---------- the shot ---------- */
async function astroShot() {
  if (snapping || counting || !ready()) return;
  // the tap itself shakes the phone, so there is always a short wait
  if (!await countdown(st.timer || 3) || !astroOn()) return;
  const can = skyCan(), shutter = Math.min(skyShutter(can), sky.secs / 2), stars = sky.type === "stars", total = secsText(sky.secs);
  // short frames are averaged in groups first, so noise doesn't pile up in the trails
  await longShot({
    mode: stars ? 2 : 3, batch: shutter >= .9 ? (stars ? 4 : 1) : stars ? 16 : 8, max: sky.secs, file: stars ? "-stars.jpg" : "-startrails.jpg", look: () => stars ? "Stars" : "Star trails", size: true,
    text: s => `${s}s / ${total}`,
    begin: async () => { if (await skyAim(true) && can.manual && st.trail) { $("rectime").hidden = false; $("rectime").textContent = "GET READY"; await wait(500 + shutter * 1000); } },
    tick: () => { levFresh = true; }, end: () => skyAim()
  });
}
