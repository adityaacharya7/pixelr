"use strict";
/* ---------- Clip: cut a piece out of a video, and keep it as a video or a GIF, played once or as a boomerang. The original stays as it is, and nothing leaves the device.
   Reading and writing video is done by Mediabunny (mediabunny.js, MPL 2.0, unchanged), which is only loaded when this opens. Loaded after viewer.js. ---------- */
const clipper = (() => {
  const box = $("clipBox"), v = $("clVid"), line = $("clLine"), A = $("clA"), B = $("clB"), { lim, load, reading, able, even, times, check, Stopped, rate, dub, blend, firstOf } = vkit;
  const GIF_WAIT = 7, GIF_LONG = 480, FPS = 30, LEAST = .5; // GIF_WAIT: hundredths of a second for each frame of a GIF, so about 14 a second
  let item = null, file = null, len = 0, a = 0, b = 0, kind = "video", boom = false, job = null, url = "", raf = 0, turn = 0, held = null, hasSound = false, laps = 0;
  const most = () => Math.min(len, boom ? 3 : kind === "gif" ? 6 : 60), least = () => Math.min(LEAST, len);
  const secs = n => n >= 60 ? `${n / 60 | 0}:${String(Math.floor(n % 60)).padStart(2, "0")}` : n.toFixed(1) + " s", say = m => { $("clSay").textContent = m; };

  const boomPlan = w => { const go = times(0, w, 1 / FPS).length, one = go + Math.max(0, go - 2), again = lim(Math.ceil(4 * FPS / one), 1, 3); return { again, all: one * again }; }, outLen = () => boom ? boomPlan(b - a).all / FPS : b - a;
  const mus = vkit.music({ p: "cl", box, title: "Clip", what: "clip", say, outLen, own: () => !boom && hasSound, on: () => !!len && !job, changed: () => { laps = 0; knobs(); }, restart: () => { laps = 0; v.currentTime = a; if (!v.paused || !held) play(); }, nudge: () => { laps = 0; if (!v.paused) v.currentTime = a; },
    watching: () => withSong() && !v.paused && !held && !job, into: () => { const w = b - a, n = boom ? boomPlan(w).again * 2 : 1; return laps % n * w + lim(v.currentTime - a, 0, w); } }), withSong = () => !!mus.song && kind !== "gif";

  /* ---------- opening ---------- */
  async function open(i, f) {
    if (!able()) return vNote("Cutting video needs a newer browser. Update it, or try Chrome.");
    const mine = ++turn; item = i; file = f; len = a = b = 0; kind = "video"; boom = $("clBoom").checked = false; $("clStrip").replaceChildren(); mus.drop(); hasSound = false; laps = 0; mus.panel(false); mus.paint(); say("Opening…"); busy(null); paintLine(); knobs();
    url = URL.createObjectURL(f); v.src = url; v.muted = false; box.showModal(); syncVolumeShutter();
    let r = null;
    try {
      const M = await load(); r = await reading(M, f); const first = await r.track.getFirstTimestamp(), end = await r.track.computeDuration(); if (mine !== turn) return;
      len = Math.max(0, end - Math.max(0, first)); if (len < .1) throw Error("too short"); hasSound = !!await r.input.getPrimaryAudioTrack(); if (mine !== turn) return; a = 0; b = most(); say(""); paintLine(); knobs(); play();
      // the row of small pictures behind the handles
      const n = 8, w = await r.track.getDisplayWidth(), h = await r.track.getDisplayHeight(), sink = new M.CanvasSink(r.track, { height: 96, width: Math.max(2, Math.round(96 * w / h)), fit: "fill", poolSize: 1 }), row = document.createElement("canvas"), g = row.getContext("2d"); row.width = 96 * n; row.height = 96; $("clStrip").replaceChildren(row); let k = 0;
      for await (const c of sink.canvasesAtTimestamps(Array.from({ length: n }, (_, q) => first + len * (q + .5) / n))) { if (mine !== turn) return; if (c) { const s = Math.max(96 / c.canvas.width, 1), dw = c.canvas.width * s, dh = c.canvas.height * s; g.save(); g.beginPath(); g.rect(k * 96, 0, 96, 96); g.clip(); g.drawImage(c.canvas, k * 96 + (96 - dw) / 2, (96 - dh) / 2, dw, dh); g.restore(); } k++; }
    } catch (e) { if (mine !== turn) return; console.warn(e); if (len < .1) { len = 0; knobs(); say(e.message === "toolkit" ? "The editor couldn't load. Check your internet and open it again." : "This video can't be cut here."); } } finally { r?.input.dispose(); }
  }
  box.addEventListener("close", () => { turn++; stop(); held = null; mus.drop(); box.classList.remove("tune"); cancelAnimationFrame(raf); raf = 0; v.pause(); v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); url = ""; for (const c of $("clStrip").children) freeCanvas(c); $("clStrip").replaceChildren(); item = file = null; syncVolumeShutter(); });
  $("clClose").onclick = () => { sfx.click(); box.close(); };
  // Esc and Android's Back leave the music first
  const back = () => mus.back();
  box.addEventListener("cancel", e => { if (e.target === box && back()) e.preventDefault(); });

  /* ---------- watching: only the chosen part, over and over ---------- */
  function play() { if (!len || !box.open) return; if (v.currentTime < a - .05 || v.currentTime >= b - .05) v.currentTime = a; v.play().then(face, () => { v.muted = true; v.play().then(face, face); }); if (!raf) raf = requestAnimationFrame(tick); }
  function tick() { raf = 0; if (!box.open) return; if (!v.paused && !held && (v.currentTime >= b - .02 || v.ended)) { laps++; v.currentTime = a; if (v.ended) v.play().catch(() => { }); } mus.follow(); $("clNow").style.left = lim(v.currentTime / (len || 1), 0, 1) * 100 + "%"; raf = requestAnimationFrame(tick); }
  function face() { icon($("clPlay"), v.paused ? "play" : "pause"); $("clPlay").setAttribute("aria-label", v.paused ? "Play" : "Pause"); }
  v.onpause = v.onplay = face; $("clPlay").onclick = () => { sfx.click(); v.paused ? play() : v.pause(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden && box.open) { v.pause(); mus.pause(); } });

  /* ---------- choosing the part ---------- */
  function paintLine() { const p = n => (len ? n / len * 100 : 0) + "%"; $("clPick").style.left = p(a); $("clPick").style.width = p(b - a); $("clLen").textContent = len ? secs(b - a) : "";
    for (const [e, n] of [[A, a], [B, b]]) { e.setAttribute("aria-valuemin", 0); e.setAttribute("aria-valuemax", len.toFixed(1)); e.setAttribute("aria-valuenow", n.toFixed(1)); e.setAttribute("aria-valuetext", `${n.toFixed(1)} seconds`); } }
  // which: the end that is held, or "all" for the whole part. The other end follows when the part would get too long
  function move(which, to) { const w = b - a; if (which === "a") { a = lim(to, 0, len - least()); b = lim(b, a + least(), Math.min(len, a + most())); } else if (which === "b") { b = lim(to, least(), len); a = lim(a, Math.max(0, b - most()), b - least()); } else { a = lim(to, 0, len - w); b = a + w; } paintLine(); knobs(); laps = 0; mus.paint(); v.currentTime = which === "b" ? Math.max(a, b - .05) : a; }
  line.addEventListener("pointerdown", e => { if (!len || job || held) return; const r = line.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * len, near = 26 / r.width * len; e.preventDefault();
    const which = e.target === A ? "a" : e.target === B ? "b" : t > a && t < b ? "all" : Math.abs(t - a) < Math.abs(t - b) ? "a" : "b"; held = { id: e.pointerId, which, off: which === "all" ? t - a : Math.abs(t - (which === "a" ? a : b)) < near ? t - (which === "a" ? a : b) : 0, on: !v.paused }; v.pause(); try { line.setPointerCapture(e.pointerId); } catch { } if (which !== "all") (which === "a" ? A : B).focus({ preventScroll: true }); });
  line.addEventListener("pointermove", e => { if (held?.id !== e.pointerId) return; const r = line.getBoundingClientRect(); move(held.which, (e.clientX - r.left) / r.width * len - held.off); });
  for (const t of ["pointerup", "pointercancel"]) line.addEventListener(t, e => { if (held?.id !== e.pointerId) return; const on = held.on; held = null; if (on) { v.currentTime = a; play(); } });
  for (const [e, which] of [[A, "a"], [B, "b"]]) e.addEventListener("keydown", k => { const d = { ArrowLeft: -.1, ArrowDown: -.1, ArrowRight: .1, ArrowUp: .1, PageDown: -1, PageUp: 1 }[k.key]; if (!d || !len || job) return; k.preventDefault(); move(which, (which === "a" ? a : b) + d); });

  /* ---------- what to make ---------- */
  function knobs() { for (const e of $("clKind").children) e.setAttribute("aria-pressed", e.dataset.v === kind); const whole = kind === "video" && !boom && !mus.song && b - a > len - .05; if (!job) { $("clGo").textContent = kind === "gif" ? "Make GIF" : boom ? "Make boomerang" : "Save clip"; $("clGo").disabled = !len || whole; }
    if (len && !job) say(whole ? "Drag the ends to choose a part, or add music." : boom ? `Plays forward, then backward. ${withSong() ? "Up" : "No sound of its own, up"} to 3 seconds.` : kind === "gif" ? "Loops by itself. No sound, up to 6 seconds." : len > 60 ? "Clips can be up to 60 seconds." : ""); v.muted = kind === "gif" || boom; v.volume = withSong() ? mus.under / 100 : 1; $("clMusic").disabled = !!job || !len || kind === "gif"; mus.vols(); }
  function changed() { if (len) { b = Math.min(b, a + most()); if (v.currentTime > b) v.currentTime = a; paintLine(); } laps = 0; mus.paint(); knobs(); }
  $("clKind").onclick = e => { const q = e.target.closest("button"); if (!q || job) return; sfx.tick(true); kind = q.dataset.v; changed(); };
  $("clBoom").onchange = e => { if (job) { e.target.checked = boom; return; } sfx.click(); boom = e.target.checked; changed(); };

  /* ---------- making it ---------- */
  function busy(j) { job = j; box.classList.toggle("busy", !!j); for (const e of [...$("clKind").children, $("clBoom"), A, B]) e.disabled = !!j; $("clGo").classList.toggle("go", !j); }
  function stop() { if (!job) return; const j = job; j.off = true; j.end?.(); busy(null); knobs(); }
  function shape(w, h, long) { const k = Math.min(1, long / Math.max(w, h)); return [even(w * k), even(h * k)]; }

  async function cut(M, j, r, from, to) {
    const bitrate = await rate(r, await r.track.getDisplayWidth(), await r.track.getDisplayHeight()), output = new M.Output({ format: new M.Mp4OutputFormat(), target: new M.BufferTarget() }), c = await M.Conversion.init({ input: r.input, output, tracks: "primary", trim: { start: from, end: to }, video: { forceTranscode: true, bitrate }, audio: j.song ? { discard: true } : undefined, showWarnings: false });
    if (!c.isValid || !c.utilizedTracks.some(t => t.isVideoTrack())) throw Error("can't write this video"); j.quiet = !j.song && c.discardedTracks.some(t => t.track.isAudioTrack()); j.end = () => c.cancel().catch(() => { }); check(j); c.onProgress = p => j.step(p); await c.execute(); check(j); return new Blob([output.target.buffer], { type: "video/mp4" }); }

  async function boomerang(M, j, r, from, to) {
    const [w, h] = shape(await r.track.getDisplayWidth(), await r.track.getDisplayHeight(), 1920), format = new M.Mp4OutputFormat(), codec = await M.getFirstEncodableVideoCodec(format.getSupportedVideoCodecs(), { width: w, height: h }); if (!codec) throw Error("can't write video");
    const output = new M.Output({ format, target: new M.BufferTarget() }), sheet = document.createElement("canvas"), g = sheet.getContext("2d"); sheet.width = w; sheet.height = h;
    const to1 = new M.CanvasSource(sheet, { codec, bitrate: await rate(r, w, h), keyFrameInterval: 1 }); output.addVideoTrack(to1, { frameRate: FPS }); j.end = () => output.cancel().catch(() => { });
    try { await output.start(); const go = times(from, to, 1 / FPS), back = go.slice(1, -1).reverse(), { again } = boomPlan(to - from), all = (go.length + back.length) * again, sink = new M.CanvasSink(r.track, { width: w, height: h, fit: "fill" }); let n = 0;
      const add = async c => { check(j); if (c) g.drawImage(c, 0, 0); await to1.add(n / FPS, 1 / FPS); j.step(++n / all); };
      for (let q = 0; q < again; q++) { for await (const c of sink.canvasesAtTimestamps(go)) await add(c?.canvas);
        // backwards: a few frames at a time are read forwards and used from the last to the first, so a long clip never has to fit in memory
        for (let i = 0; i < back.length; i += 8) { const some = back.slice(i, i + 8).reverse(), l = []; for await (const c of sink.canvasesAtTimestamps(some)) l.push(c?.canvas); for (const c of l.reverse()) await add(c); l.forEach(freeCanvas); } }
      check(j); await output.finalize(); return new Blob([output.target.buffer], { type: "video/mp4" }); } finally { freeCanvas(sheet); } }

  async function gif(M, j, r, from, to) {
    const [w, h] = shape(await r.track.getDisplayWidth(), await r.track.getDisplayHeight(), GIF_LONG), sink = new M.CanvasSink(r.track, { width: w, height: h, fit: "fill", poolSize: 1 }), all = times(from, to, GIF_WAIT / 100), work = new Worker("gifmaker.js"); let fail = null;
    j.end = () => { work.terminate(); fail?.(new Stopped()); };
    const ask = (m, t = []) => new Promise((ok, no) => { fail = no; work.onmessage = e => ok(e.data); work.onerror = e => no(Error(e.message)); work.postMessage(m, t); });
    const sheet = document.createElement("canvas"), g = sheet.getContext("2d", { willReadFrequently: true }); sheet.width = w; sheet.height = h; const pixels = c => { if (c) g.drawImage(c, 0, 0); return g.getImageData(0, 0, w, h).data; };
    try { const few = all.filter((_, i) => i % Math.ceil(all.length / 8) === 0), samples = []; for await (const c of sink.canvasesAtTimestamps(few)) { check(j); samples.push(pixels(c?.canvas)); } await ask({ samples, w, h }, samples.map(s => s.buffer));
      let n = 0; for await (const c of sink.canvasesAtTimestamps(all)) { check(j); const frame = pixels(c?.canvas); await ask({ frame }, [frame.buffer]); j.step(++n / all.length * .9); }
      const order = all.map((_, i) => i); if (boom) order.push(...order.slice(1, -1).reverse()); const made = await ask({ order, wait: GIF_WAIT }); check(j); return new Blob([made], { type: "image/gif" }); } finally { work.terminate(); freeCanvas(sheet); } }

  async function make() {
    const j = { off: false, step: p => { if (!j.off) $("clGo").textContent = `Cancel · ${Math.min(99, Math.floor(p * 100))}%`; } }, src1 = file, from = item, k = kind, back = boom, m = withSong() ? mus.spec() : null; j.song = !!m; let r = null, lock = null; busy(j); v.pause(); mus.pause(); j.step(0); say("Keep Pixelr open until it's done.");
    navigator.wakeLock?.request("screen").then(l => j.over ? l.release() : lock = l).catch(() => { });
    try { const M = await load(); r = await reading(M, src1); check(j); const zero = Math.max(0, await r.track.getFirstTimestamp()); let blob = await (k === "gif" ? gif : back ? boomerang : cut)(M, j, r, zero + a, zero + b); check(j); if (m) { blob = await dub(M, j, blob, async long => blend(M, j, m, long, m.under ? [{ track: await r.input.getPrimaryAudioTrack(), from: zero + a, to: zero + b, at: 0, speed: 1, vol: m.under }] : [])); check(j); }
      const name = `${stamp()}-${back ? "boomerang" : "clip"}.${k === "gif" ? "gif" : "mp4"}`, face = k === "gif" ? null : await firstOf(M, blob); check(j); $("clGo").disabled = true; // from here on it is being stored, so it can't be stopped
      await vkit.store(blob, name, from.look || "", face, j.quiet, () => { busy(null); box.close(); });
    } catch (e) { if (j.off || e instanceof Stopped) return; console.error(e); busy(null); knobs(); say(e?.name === "QuotaExceededError" ? "There's no room left to keep it. Delete something and try again." : "That didn't work. Try a shorter part."); } finally { j.over = true; lock?.release(); r?.input.dispose(); } }
  $("clGo").onclick = () => { sfx.click(); if (job) { stop(); return say("Stopped. Nothing was saved."); } if (len) make(); };

  return { open, back };
})();
