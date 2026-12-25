"use strict";
/* The color wheel: gives the filters that are made of one or a few set colors (WHEEL in films.js) any other color. The filter does the
   work, from three numbers set by setTone(), so the live view, thumbnails, photos, videos and the Android app all follow.
   A tone is [hue in degrees, how strong from 0 to 1]; no tone means the filter's own color. Loaded after app.js, before camera.js. */
const wheel = (() => {
  const DOTS = [["Red", 0], ["Orange", 32], ["Yellow", 55], ["Green", 125], ["Cyan", 185], ["Blue", 222], ["Purple", 275], ["Pink", 325]];
  const disc = $("hueWheel"), knob = $("hueKnob"), btn = $("hueBtn"), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), N = 41;
  const rgb = (h, s) => [0, 240, 120].map(o => 255 * (1 - s * (1 - clamp(Math.abs(((h + o) / 60) % 6 - 3) - 1, 0, 1)))), css = (h, s) => `rgb(${rgb(h, s).map(Math.round)})`;

  // each filter's own color is kept on this device; a preset carries its color with it (see presets.js)
  let kept = {}; try { const o = JSON.parse(localStorage.tones || "{}"); if (o && typeof o === "object") kept = o; } catch { }
  for (const f of FX) if (f.wheel) setTone(f, kept[f.id]);
  function keep(f) { if (f.cat === "Mine") return; if (f.tone) kept[f.id] = f.tone; else delete kept[f.id]; try { localStorage.tones = JSON.stringify(kept); } catch { } }

  function draw(c, n) {
    c.width = c.height = n; const x = c.getContext("2d"), im = x.createImageData(n, n), m = n / 2;
    for (let i = 0; i < n * n; i++) { const a = i % n + .5 - m, b = (i / n | 0) + .5 - m, r = Math.hypot(a, b) / m; if (r <= 1) im.data.set([...rgb((Math.atan2(b, a) * 180 / Math.PI + 360) % 360, r), 255], i * 4); }
    x.putImageData(im, 0, 0);
  }
  draw(disc.firstElementChild, N); draw(btn.firstElementChild, 11);
  const nearest = h => DOTS.reduce((a, d) => { const g = v => Math.abs((v - h + 540) % 360 - 180); return g(d[1]) < g(a[1]) ? d : a; })[0];
  const shown = f => f.tone || f.wheel.own; // where the knob sits before anything is changed

  function sync() {
    const f = st.fx, has = !!f.wheel; btn.hidden = !has; if (!has) { if (!$("huebox").hidden) show(false); return; }
    const [h, s] = shown(f), a = h * Math.PI / 180;
    btn.style.setProperty("--now", css(h, s)); btn.classList.toggle("set", !!f.tone);
    knob.style.left = 50 + 50 * s * Math.cos(a) + "%"; knob.style.top = 50 + 50 * s * Math.sin(a) + "%"; knob.style.background = css(h, s);
    disc.setAttribute("aria-valuenow", Math.round(h)); disc.setAttribute("aria-valuetext", s < .08 ? "No color" : `${nearest(h)}, ${Math.round(s * 100)}% strong`);
    $("hueName").textContent = f.name; $("hueReset").disabled = same(f.tone, f.toneSaved);
    [...$("hueDots").children].forEach((b, i) => b.setAttribute("aria-pressed", !!f.tone && f.tone[0] === DOTS[i][1] && f.tone[1] === 1));
  }
  const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
  function set(t, done = true) { const f = st.fx; if (!f.wheel) return; setTone(f, t); if (done) keep(f); dirty = true; sync(); }
  // the panel takes the place of the filters, so the picture doesn't change size
  function show(on) {
    if (on) { showAdj(false); $("fxbox").hidden = true; $("huebox").hidden = false; sync(); } else { showAdj(st.mode === "pro"); refreshThumbs(); }
    btn.setAttribute("aria-expanded", on);
  }

  DOTS.forEach(([name, h]) => { const b = document.createElement("button"); b.type = "button"; b.style.background = css(h, 1); b.setAttribute("aria-label", name); b.onclick = () => { sfx.tick(true); set([h, 1]); }; $("hueDots").append(b); });
  let held = null;
  const drag = e => { const r = disc.getBoundingClientRect(), x = (e.clientX - r.x) / r.width * 2 - 1, y = (e.clientY - r.y) / r.height * 2 - 1, d = Math.hypot(x, y);
    const h = d < .02 ? shown(st.fx)[0] : (Math.round(Math.atan2(y, x) * 180 / Math.PI) + 360) % 360; sfx.dial(h / 3.6); set([h, +clamp(d, 0, 1).toFixed(2)], false); };
  disc.onpointerdown = e => { if (held !== null) return; e.preventDefault(); disc.focus({ preventScroll: true }); held = e.pointerId; disc.setPointerCapture(held); drag(e); };
  disc.onpointermove = e => { if (e.pointerId === held) drag(e); };
  disc.onpointerup = disc.onpointercancel = disc.onlostpointercapture = e => { if (e.pointerId !== held) return; held = null; keep(st.fx); };
  disc.onkeydown = e => { const m = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); const [h, s] = shown(st.fx); set([(h + m[0] + 360) % 360, +clamp(s + m[1], 0, 1).toFixed(2)]); };
  btn.onclick = () => { sfx.click(); show($("huebox").hidden); };
  $("hueDone").onclick = () => { sfx.click(); show(false); };
  $("hueReset").onclick = () => { sfx.click(); set(st.fx.toneSaved); };
  sync();
  return {
    sync, show, reset: () => set(st.fx.toneSaved),
    /** A preset always starts from the color it was saved with, like its other settings. */
    chosen(f) { if (f.wheel && f.cat === "Mine") setTone(f, f.toneSaved); },
    clear() { kept = {}; try { localStorage.removeItem("tones"); } catch { } for (const f of ALL) if (f.wheel) setTone(f, f.toneSaved); sync(); dirty = true; }
  };
})();
