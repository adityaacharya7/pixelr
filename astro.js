"use strict";
/* Astro mode: focus locked at infinity, manual ISO and shutter where the camera allows them, and many frames added up over
   seconds or minutes. "Stars" averages them, which removes noise so faint stars can be brightened; "Star trails" keeps the
   brightest light each spot has seen. Loaded after extras.js; camera controls come from camera.js. */
const sky = { type: "stars", secs: 30, shutter: 0, iso: 0, ev: 0, follow: true, red: false, open: true }; // shutter in seconds; 0 is Auto, for iso too
try { const s = JSON.parse(localStorage.astro || "{}"); for (const k in sky) if (typeof s[k] === typeof sky[k]) sky[k] = s[k]; } catch { }
const skyKeep = () => { try { localStorage.astro = JSON.stringify(sky); } catch { } };
// the Android app can turn every frame to match the sky before adding it, so stars stay dots for minutes
const skyFollows = () => nat.on && sky.type === "stars" && sky.follow;
const astroOn = () => st.mode === "astro" && st.screen === "camera";
const SKY_TIMES = [10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600], SKY_SHUTTERS = [1 / 30, 1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 1.5, 2, 3, 4, 6, 8, 10, 15, 20], SKY_LONGEST = 20;
const SKY_ISOS = [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800];
const SKY_ADJ = { adj: [.8, 1, 1.12], a2: [0, 0, 0, 0], a3: [0, 0, 0, 0], flare: 0 };
const secsText = s => s < 60 ? s + "s" : s % 60 ? `${s / 60 | 0}m ${s % 60}s` : s / 60 + "m", shutterText = s => s < .9 ? `1/${Math.round(1 / s)}` : +s.toFixed(1) + "s";
const within = (v, a, b) => Math.max(a, Math.min(b, v));
const nearest = (l, v) => l.reduce((a, b) => Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a);

/* ---------- what this camera can do ---------- */
function skyCan() {
  const iso = range("iso"), time = range("exposureTime"), manual = !!(iso && time && has("exposureMode", "manual"));
  const top = manual ? (nat.on && nat.info.timeTop || time.max) / 10000 : 0;
  let shutters = manual ? SKY_SHUTTERS.filter(s => s * 10000 >= time.min) : [], isos = manual ? SKY_ISOS.filter(v => v >= iso.min && v <= iso.max) : [];
  if (manual && !shutters.length) shutters = [top]; if (manual && !isos.length) isos = [Math.round(iso.max)];
  return { manual, top, shutters, isos, iso, least: manual ? time.min / 10000 : 0, infinity: !!range("focusDistance") && has("focusMode", "manual") };
}

/* ---------- which shutter and ISO to use ---------- */
// skyMid: how bright the middle of the scene looks while framing, 0 to 1. skyShooting: the long exposure's settings are on
let skyMid = .4, skyShooting = false, skyUsed = null; // skyUsed: the plan of the shot being taken
// what automatic exposure uses now, as ISO x seconds. Only the Android app can tell; 0 is unknown
const skyMeter = () => nat.on && nat.meter ? nat.meter.iso * nat.meter.time / 10000 : 0;
/* {t, i}: seconds a frame and ISO, or null to leave it to the camera. Whatever is on Auto is worked out from the light there is now:
   the same as automatic exposure in ordinary light, and more where even the camera's best effort is still dark.
   T: the whole shutter time. Where the camera can't hold a frame that long, T is made of several of t. b: how much brighter adding them up is than one */
function skyPlan(can = skyCan()) {
  if (!can.manual) return null;
  const long = sky.secs / 2, frame = T => T / Math.ceil(T / can.top - .001), most = Math.min(3200, can.iso.max);
  let T = sky.shutter ? Math.min(nearest(can.shutters, sky.shutter), long) : 0, i = sky.iso ? nearest(can.isos, sky.iso) : 0, need = 0;
  if (!T || !i) {
    const now = skyMeter(), dark = skyMid < .12; need = now ? now * (dark ? Math.min(240, (.15 / Math.max(.01, skyMid)) ** 2.2) : 1) : dark ? 3200 : 0;
    if (!need && !T && !i) return null; need ||= 20;
    if (!T) { // up to 2 seconds in most light. Longer once that needs a high ISO, but with a few frames in the shot, and less through a longer lens
      T = within(need / (i || 400), can.least, Math.min(2, long, can.top)); const iso = i || within(need / T, can.iso.min, can.top > 2 ? Math.min(1600, most) : most);
      if (T * iso < need * .99) T = Math.max(T, Math.min(need / iso, SKY_LONGEST / Math.max(1, st.zoom), sky.secs / 4)); if (T > 4) T = Math.round(T);
    }
    i ||= Math.round(within(need / frame(T), can.iso.min, most));
  }
  if (!sky.iso && i > 200) i = Math.round(i / 50) * 50; // steady enough to read
  const t = frame(T); return { t, i, T, b: need ? within(need / (t * i), 1, T / t) : T / t };
}

/* ---------- camera settings ---------- */
// framing stays on automatic exposure, which is smooth and right in any light; skyLevels() shows what the chosen settings will do to it
function skyAim(plan = null) {
  if (!astroOn() || !hw.track) return false; const can = skyCan(), ev = range("exposureCompensation");
  const o = { pointsOfInterest: undefined, iso: plan?.i, exposureTime: plan ? plan.t * 10000 : undefined, exposureMode: plan ? "manual" : has("exposureMode", "continuous") ? "continuous" : undefined };
  if (can.infinity) { clearTimeout(focusT); o.focusMode = "manual"; o.focusDistance = range("focusDistance").max; }
  // a browser that sets its own exposure can still be asked to go brighter in the dark
  if (ev) o.exposureCompensation = skyShooting && !plan && skyMid < .2 ? ev.max : within(0, ev.min, ev.max);
  if (hw.cons.torch) { o.torch = false; $("torch").setAttribute("aria-pressed", false); }
  return camSet(o);
}
function skyRelease() {
  if (!hw.track) return; const ev = range("exposureCompensation");
  camSet({ iso: undefined, exposureTime: undefined, focusDistance: undefined, focusMode: has("focusMode", "continuous") ? "continuous" : undefined, exposureMode: has("exposureMode", "continuous") ? "continuous" : undefined, exposureCompensation: ev ? within(0, ev.min, ev.max) : undefined });
}

/* ---------- brightness ---------- */
// takes the glow off the background and lifts what is left. light: brightness of the picture, sorted, 0 to 255
function skyLevels(light) {
  const seen = light[light.length >> 1] / 255; let f = skyUsed ? Math.min(3, skyUsed.b ** (1 / 2.2)) : 1;
  if (!skyShooting) { // how much brighter or darker the real settings will be than this preview
    skyMid = seen; const p = skyPlan(), now = skyMeter(); if (p && now) f = within((p.t * p.i * p.b / now) ** (1 / 2.2), .2, 12); skyText();
  }
  const mid = Math.min(1, seen * f), t = within((mid - .12) / .23, 0, 1), black = mid * .6 * (1 - t * t * (3 - 2 * t));
  const gain = within(.10 / (mid - black + .004), 1, 14) * 2 ** sky.ev; return [black / f, (black + 1 / gain) / f];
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
  levFresh = dirty = true; if (on) drawSky(); else body.classList.remove("red-light");
}
function skyReady() { if (st.mode === "astro") { if (st.fx !== FX[0]) choose(FX[0]); skyAim(); drawSky(); } }

/* ---------- panel ---------- */
let skyBuilt = "", skyOut = {};
const put = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
// made once for each camera, so a slider is never replaced under the finger that is moving it
function drawSky() {
  const can = skyCan(), stack = nat.on || eng?.half, key = JSON.stringify([can, stack, nat.on && sky.type]); if (!stack) sky.type = "trails";
  if (key !== skyBuilt) {
    skyBuilt = key; skyOut = {}; const rows = [];
    const row = (label, ...parts) => { const r = document.createElement("div"), n = document.createElement("span"); r.className = "sky-row"; n.textContent = label; r.append(n, ...parts); rows.push(r); };
    const pick = (label, k, list) => { const g = document.createElement("div"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
      for (const [v, text] of list) { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.onclick = () => { if (snapping) return; sfx.tick(true); sky[k] = v; skyKeep(); drawSky(); }; (skyOut[k] ??= []).push([b, v]); g.append(b); }
      row(label, g); };
    const slide = (label, k, min, max, step, get, set) => { const r = document.createElement("input"), o = document.createElement("output"); Object.assign(r, { type: "range", className: "sky-range", min, max, step }); r.setAttribute("aria-label", label);
      r.oninput = () => { if (snapping) return drawSky(); set(+r.value); sfx.dial((r.value - min) / (max - min) * 100); skyText(); if (ready()) { lev = skyLevels(lumBuf); dirty = true; } };
      r.onchange = skyKeep; skyOut[k] = { r, o, get, min, max }; row(label, r, o); };
    // the stops of a list, with Auto before the first
    const stops = (label, k, list) => slide(label, k, 0, list.length, 1, () => sky[k] ? 1 + list.indexOf(nearest(list, sky[k])) : 0, v => { sky[k] = v ? list[v - 1] : 0; if (k === "shutter" && sky.secs < sky.shutter * 2) sky.secs = SKY_TIMES.find(s => s >= sky.shutter * 2); drawSky(); }); // at least two of them
    pick("Shoot", "type", stack ? [["stars", "Stars"], ["trails", "Star trails"]] : [["trails", "Star trails"]]);
    if (nat.on && sky.type === "stars") pick("Sky", "follow", [[true, "Follow stars"], [false, "Keep still"]]);
    slide("Time", "secs", 0, SKY_TIMES.length - 1, 1, () => SKY_TIMES.indexOf(nearest(SKY_TIMES, sky.secs)), v => { sky.secs = SKY_TIMES[v]; drawSky(); });
    if (can.manual) { stops("Shutter", "shutter", can.shutters); stops("ISO", "iso", can.isos); }
    slide("Bright", "ev", -2, 3, .25, () => sky.ev, v => { sky.ev = v; });
    pick("Screen", "red", [[false, "Normal"], [true, "Red light"]]);
    $("skyRows").replaceChildren(...rows);
  }
  for (const k of ["type", "follow", "red"]) for (const [b, v] of skyOut[k] || []) b.setAttribute("aria-pressed", v === sky[k]);
  body.classList.toggle("red-light", sky.red);
  $("skyFold").setAttribute("aria-expanded", sky.open); $("skyRows").hidden = $("skyNote").hidden = !sky.open;
  put($("skyNote"), (can.infinity ? "Focus is locked at infinity." : "This camera focuses by itself.") + (can.manual ? "" : nativeApp ? " It doesn't allow manual ISO or shutter, so those are automatic." : " This browser sets ISO and shutter itself.")
    + (can.manual && sky.shutter > can.top * 1.01 ? ` One frame can be ${shutterText(can.top)} at most here, so longer shutters are made by adding frames up.` : "")
    + (skyFollows() ? " Pixelr lines up the stars, so trees and buildings blur in longer shots." : sky.type === "stars" && sky.secs > 30 ? " Stars move across the sky, so past 30s they start to smear. " + (nat.on ? "Follow stars keeps them sharp." : "Star trails suits longer times.") : ""));
  skyText();
}
// the numbers beside the sliders. Auto shows what it would choose right now, so this runs whenever the light changes
function skyText() {
  if (!skyBuilt) return; const p = skyPlan(), auto = (on, v) => on ? v : v ? "Auto " + v : "Auto";
  const say = { secs: secsText(sky.secs), shutter: auto(sky.shutter, p && shutterText(p.T)), iso: auto(sky.iso, p && String(p.i)), ev: sky.ev ? (sky.ev > 0 ? "+" : "") + sky.ev : "Auto" };
  for (const k in say) { const s = skyOut[k]; if (!s) continue; const v = s.get(); if (+s.r.value !== v) s.r.value = v; s.r.style.setProperty("--pct", (v - s.min) / (s.max - s.min) * 100 + "%"); put(s.o, say[k]); if (s.r.ariaValueText !== say[k]) s.r.setAttribute("aria-valuetext", say[k]); }
  put($("skySum"), [sky.type === "stars" ? "Stars" : "Star trails", say.secs, ...(!skyOut.iso ? [] : sky.shutter || sky.iso ? [sky.shutter ? say.shutter + " shutter" : "Auto shutter", sky.iso ? "ISO " + say.iso : "Auto ISO"] : ["Auto exposure"])].join(" · "));
}
$("skyFold").onclick = () => { if (snapping) return; sfx.click(); sky.open = !sky.open; skyKeep(); drawSky(); };

/* ---------- the shot ---------- */
/* While following the stars, about 6 seconds: long enough to see faint ones, too short for them to move. Less through a longer lens. */
const skyGroup = t => within(Math.round(6 / Math.max(1, st.zoom) / Math.max(t || 1 / 15, 1 / 30)), 1, 48);
/* How many frames are averaged at a time. A group that is still filling when time runs out isn't used, so groups are kept small next to
   the whole shot: a sixteenth of it for stars, about a second for trails. t: seconds a frame, 0 if the camera decides */
const skyBatch = (stars, secs, t) => stars ? within(Math.floor(secs / Math.max(t || 1 / 15, 1 / 30) / 16), 1, 16) : t ? within(Math.round(1 / t), 1, 8) : 8;
async function astroShot() {
  if (snapping || counting || !ready()) return;
  // the tap itself shakes the phone, so there is always a short wait
  if (!await countdown(st.timer || 3) || !astroOn()) return;
  const plan = skyPlan(), t = plan?.t || 0, stars = sky.type === "stars", total = secsText(sky.secs);
  // short frames are averaged in groups first, so noise doesn't pile up in the trails
  await longShot({
    mode: stars ? 2 : 3, batch: skyFollows() ? skyGroup(t) : skyBatch(stars, sky.secs, t), follow: skyFollows(), max: sky.secs, least: t + .4, file: stars ? "-stars.jpg" : "-startrails.jpg", look: () => stars ? "Stars" : "Star trails", size: true,
    text: s => `${s}s / ${total}`,
    begin: async () => { skyShooting = true; skyUsed = plan; $("rectime").hidden = false; $("rectime").textContent = "GET READY"; await skyAim(plan); await wait(500 + t * 1000); },
    tick: () => { levFresh = true; },
    // the camera would first finish the long frames it has already lined up, so start it afresh instead of leaving the view frozen
    end: () => { skyShooting = false; skyUsed = null; if (t >= .4 && nat.on) nat.renew(t); skyAim(); }
  });
}
