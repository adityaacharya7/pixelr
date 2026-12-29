"use strict";
/* ---------- What Clip (clip.js) and the timeline (editor.js) share: reading and writing video, mixing sound, and the music panel.
   Reading and writing is done by Mediabunny (mediabunny.js, MPL 2.0, unchanged), which is only loaded when one of them opens. Loaded after viewer.js. ---------- */
const vkit = (() => {
  const RATE = 48000, FADE = 1.5, lim = (n, a, b) => Math.max(a, Math.min(b, n)), even = n => Math.max(2, Math.round(n / 2) * 2), able = () => typeof VideoDecoder !== "undefined" && typeof VideoEncoder !== "undefined";
  class Stopped extends Error { }
  const check = j => { if (j.off) throw new Stopped(); }, times = (from, to, step) => { const o = []; for (let i = 0; i === 0 || from + i * step < to - step / 2; i++) o.push(from + i * step); return o; };
  let kit = null;
  function load() { return kit ??= new Promise((ok, no) => { if (window.Mediabunny) return ok(window.Mediabunny); const s = document.createElement("script"); s.src = "mediabunny.js"; s.onload = () => window.Mediabunny ? ok(window.Mediabunny) : no(Error("toolkit")); s.onerror = () => no(Error("toolkit")); document.head.append(s); }).catch(e => { kit = null; throw e; }); }
  async function reading(M, f) { const input = new M.Input({ source: new M.BlobSource(f), formats: M.ALL_FORMATS }), track = await input.getPrimaryVideoTrack(); if (!track || !await track.canDecode()) { input.dispose(); throw Error("can't read this video"); } return { input, track }; }
  // as many bits as the original has, so grain and fine lines survive being written again
  async function rate(r, w, h) { const s = await r.track.computePacketStats(); return Math.round(lim(s.averageBitrate || 0, Math.max(2.5e6, w * h * 4), 16e6)); }

  // the small picture for the gallery
  async function firstOf(M, blob) { const r = await reading(M, blob); try { const c = (await new M.CanvasSink(r.track).getCanvas(await r.track.getFirstTimestamp()))?.canvas; return c ? await thumbOf(c, c.width, c.height) : new ArrayBuffer(0); } finally { r.input.dispose(); } }

  /* ---------- sound ---------- */
  const soundCodec = M => M.getFirstEncodableAudioCodec(new M.Mp4OutputFormat().getSupportedAudioCodecs(), { numberOfChannels: 2, sampleRate: RATE, bitrate: 192000 });
  // one stretch of sound, in one piece so there are no clicks where its packets meet
  async function pcm(M, j, track, from, to) { let out = null, rate = 0; for await (const c of new M.AudioBufferSink(track).buffers(from, to)) { check(j); const d = c.buffer; if (!out) { rate = d.sampleRate; out = new AudioBuffer({ length: Math.max(1, Math.round((to - from) * rate)), sampleRate: rate, numberOfChannels: d.numberOfChannels }); }
      const at = Math.round((c.timestamp - from) * rate), skip = Math.max(0, -at), n = Math.min(d.length - skip, out.length - Math.max(0, at)); if (n > 0) for (let i = 0; i < out.numberOfChannels; i++) out.getChannelData(i).set(d.getChannelData(Math.min(i, d.numberOfChannels - 1)).subarray(skip, skip + n), Math.max(0, at)); } return out; }
  // a song (or none) and stretches of video sound together, exactly as long as the picture. parts: { track, from, to, at, speed, vol }, at in seconds from the start
  async function blend(M, j, m, long, parts) { const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(long * RATE)), RATE), add = (buf, vol, loop, at = 0, speed = 1) => { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = buf; n.loop = loop; n.playbackRate.value = speed; g.gain.value = vol; n.connect(g).connect(ctx.destination); n.start(at); return g.gain; };
    if (m) { const input = new M.Input({ source: new M.BlobSource(m.file), formats: M.ALL_FORMATS }); try { const t = await input.getPrimaryAudioTrack(), short = m.len <= long, buf = await pcm(M, j, t, m.zero + m.at, m.zero + (short ? m.len : m.at + long)); if (!buf) throw Error("no sound in the song"); const g = add(buf, m.loud, short); if (m.fade) { const f = Math.min(FADE, long); g.setValueAtTime(m.loud, long - f); g.linearRampToValueAtTime(0, long); } } finally { input.dispose(); } }
    for (const p of parts) { if (!p.track || !await p.track.canDecode()) continue; const buf = await pcm(M, j, p.track, p.from, p.to); if (!buf) continue; const g = add(buf, p.vol, false, p.at, p.speed), end = p.at + (p.to - p.from) / p.speed, soft = Math.min(.005, (end - p.at) / 4); // a very short fade on both ends, so a cut doesn't click
      g.setValueAtTime(0, p.at); g.linearRampToValueAtTime(p.vol, p.at + soft); g.setValueAtTime(p.vol, end - soft); g.linearRampToValueAtTime(0, end); }
    check(j); const all = await ctx.startRendering(); let top = 1; for (let c = 0; c < 2; c++) for (const s of all.getChannelData(c)) if (Math.abs(s) > top) top = Math.abs(s); if (top > 1) for (let c = 0; c < 2; c++) { const d = all.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] /= top; } return all; }
  // puts new sound under a finished video. The picture is copied as it is
  async function dub(M, j, blob, make) { const r = await reading(M, blob); let output = null; try { const long = await r.track.computeDuration(), sound = await make(long), format = new M.Mp4OutputFormat(), codec = await soundCodec(M); if (!codec) throw Error("can't write sound"); check(j);
      output = new M.Output({ format, target: new M.BufferTarget() }); j.end = () => output.cancel().catch(() => { }); const pic = new M.EncodedVideoPacketSource(await r.track.getCodec()), snd = new M.AudioBufferSource({ codec, bitrate: 192000 }); output.addVideoTrack(pic, { rotation: await r.track.getRotation() }); output.addAudioTrack(snd); await output.start();
      const config = await r.track.getDecoderConfig(), copy = async () => { for await (const p of new M.EncodedPacketSink(r.track).packets()) { check(j); await pic.add(p, { decoderConfig: config }); } pic.close(); }; await Promise.all([copy(), snd.add(sound).then(() => snd.close())]); check(j); await output.finalize(); return new Blob([output.target.buffer], { type: "video/mp4" }); } catch (e) { output?.cancel().catch(() => { }); throw e; } finally { r.input.dispose(); } }


  /* ---------- keeping what was made ---------- */
  async function store(blob, name, look, face, quiet, close) { const made = await keep(blob, name, look, face), saved = autoSave ? await saveFile(new File([blob], name, { type: blob.type })) : null; close(); sfx.pop(); onlyFav = false; await galDraw(); const n = items.findIndex(i => i.id === made.id); if (n >= 0) { if ($("viewer").open) await vShow(n); else if ($("gal").open) await galOpen(n); }
    const mb = blob.size / 1048576; vNote(`${quiet ? "Saved without sound: this phone can't write it." : saved ? "Saved to Pixelr and your phone." : "Saved in Pixelr as a new one."} ${mb < .1 ? Math.round(blob.size / 1024) + " KB" : mb.toFixed(1) + " MB"}.`); }

  /* ---------- the music panel: a song file, or the sound of another video. Only the part that is used is ever read into memory.
     Its parts are named after the screen they are on, p: "cl" for Clip, "ed" for the timeline, which gets a copy of Clip's ---------- */
  function music({ p, box, title, what, say, outLen, own, on, changed, restart, nudge, watching, into }) {
    if (!$(p + "Tune")) { const t = $("clTune").cloneNode(true); for (const e of [t, ...t.querySelectorAll("[id]")]) e.id = e.id.replace(/^cl/, p); $(p + "Say").before(t); }
    const q = id => $(p + id), tune = new Audio(); tune.preload = "auto"; let song = null, loud = 100, under = 40, asked = 0, grip = null;
    const clock = n => `${n / 60 | 0}:${(Math.floor(n % 60 * 10) / 10).toFixed(1).padStart(4, "0")}`, lastAt = () => Math.max(0, song.len - outLen());
    async function addSong(f) {
      const mine = ++asked; say("Opening the sound…"); q("Audio").disabled = q("Take").disabled = true; let input = null;
      try {
        const M = await load(); if (typeof AudioDecoder === "undefined" || !await soundCodec(M)) throw Object.assign(Error("sound"), { say: "This browser can't add music. Update it, or try Chrome." });
        input = new M.Input({ source: new M.BlobSource(f), formats: M.ALL_FORMATS }); const t = await input.getPrimaryAudioTrack().catch(() => { throw Object.assign(Error("format"), { say: "That file couldn't be opened. Try an MP3, M4A or WAV." }); });
        if (!t) throw Object.assign(Error("silent"), { say: "That video has no sound. Try another one." }); if (!await t.canDecode()) throw Object.assign(Error("codec"), { say: "That kind of sound can't be read here. Try an MP3, M4A or WAV." });
        const zero = Math.max(0, await t.getFirstTimestamp()), len = await t.computeDuration() - zero; if (!(len > .2)) throw Object.assign(Error("short"), { say: "That sound is too short." });
        // how loud it is along the way: a quick listen at evenly spread moments, so an hour takes no longer than a minute
        const N = 120, peaks = new Float32Array(N); let k = 0; for await (const c of new M.AudioBufferSink(t).buffersAtTimestamps(Array.from({ length: N * 2 }, (_, i) => zero + len * (i + .5) / (N * 2)))) { if (mine !== asked) return; if (c) { const d = c.buffer.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i]; peaks[k >> 1] = Math.max(peaks[k >> 1], Math.sqrt(q / d.length)); } k++; }
        if (mine !== asked) return; dropSong(); song = { file: f, url: URL.createObjectURL(f), name: f.name.replace(/\.[^.]+$/, "") || "Sound", len, zero, at: 0, peaks }; tune.src = song.url; changed(); panel(true); restart();
      } catch (e) { if (mine !== asked) return; console.warn(e); say(e.say || (e.message === "toolkit" ? "The editor couldn't load. Check your internet and try again." : "That file couldn't be opened. Try an MP3, M4A or WAV.")); } finally { input?.dispose(); if (mine === asked) q("Audio").disabled = q("Take").disabled = false; } }
    function dropSong() { tune.pause(); if (!song) return; tune.removeAttribute("src"); tune.load(); URL.revokeObjectURL(song.url); song = null; }
    function panel(on) { const was = box.classList.contains("tune"); box.classList.toggle("tune", on); q("Tune").hidden = q("Done").hidden = !on; q("Mix").hidden = !song; q("From").hidden = !!song; if (on) { if (!song) say("Posting apps can mute songs you don't have the rights to."); else say(""); paintSong(); if (!was) (song ? q("Roll") : q("Audio")).focus({ preventScroll: true }); } else if (was) { changed(); q("Music").focus({ preventScroll: true }); } q("Title").textContent = on ? "Music" : title; }
    function paintSong() { q("Song").textContent = song ? song.name : "Add"; if (!song) return; song.at = lim(song.at, 0, lastAt()); q("Name").firstElementChild.textContent = song.name;
      const w = Math.min(1, outLen() / song.len), roll = q("Roll"), from = song.at / song.len; q("Part").style.width = `max(14px, ${w * 100}%)`; q("Part").style.left = `calc((100% - max(14px, ${w * 100}%)) * ${w < 1 ? song.at / (lastAt() || 1) : 0})`;
      roll.setAttribute("aria-valuemin", 0); roll.setAttribute("aria-valuemax", lastAt().toFixed(1)); roll.setAttribute("aria-valuenow", song.at.toFixed(1)); roll.setAttribute("aria-valuetext", `Starts at ${clock(song.at)}`); q("Less").disabled = song.at <= 0; q("Plus").disabled = song.at >= lastAt() - .01;
      if (box.classList.contains("tune")) say(song.len <= outLen() ? `The song is shorter than your ${what}, so it repeats.` : `Plays from ${clock(song.at)} to ${clock(song.at + outLen())}. Drag to move it.`);
      const c = roll.firstElementChild, W = Math.round(roll.clientWidth * devicePixelRatio), H = Math.round(roll.clientHeight * devicePixelRatio); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const g = c.getContext("2d"), n = song.peaks.length, top = Math.max(.01, ...song.peaks), s = getComputedStyle(box); g.clearRect(0, 0, W, H); for (let i = 0; i < n; i++) { const p = (i + .5) / n, h = Math.max(2, song.peaks[i] / top * H * .8); g.fillStyle = s.getPropertyValue(p >= from && p <= from + w ? "--amber" : "--ink-dim"); g.fillRect(Math.round(i * W / n), (H - h) / 2, Math.max(1, Math.floor(W / n * .6)), h); } }
    function vols() { for (const [id, n] of [["VolA", loud], ["VolB", under]]) { const r = q(id); if (id === "VolB") r.disabled = !own(); r.value = n; r.style.setProperty("--pct", n + "%"); r.setAttribute("aria-valuetext", n + "%"); r.nextElementSibling.textContent = r.disabled ? "None" : n + "%"; } }
    function seekSong(t) { if (!song) return; song.at = lim(t, 0, lastAt()); paintSong(); }
    // keeps the song in step with the picture while watching
    function follow() { if (!song || grip || !watching()) { if (!tune.paused) tune.pause(); return; }
      const t = into(), want = (song.at + t) % song.len; tune.volume = loud / 100 * (q("Fade").checked ? lim((outLen() - t) / FADE, 0, 1) : 1);
      if (Math.abs(tune.currentTime - want) > .18 && !tune.seeking) tune.currentTime = want; if (tune.paused) tune.play().catch(() => { }); }
    const roll = q("Roll"), again = () => { if (song) nudge(); };
    roll.addEventListener("pointerdown", e => { if (!song) return; e.preventDefault(); roll.focus({ preventScroll: true }); const r = roll.getBoundingClientRect(), p = q("Part").getBoundingClientRect(), on = e.clientX >= p.left && e.clientX <= p.right; grip = { id: e.pointerId, off: on ? e.clientX - p.left : p.width / 2, room: r.width - p.width, left: r.left }; try { roll.setPointerCapture(e.pointerId); } catch { } if (!on) slide(e); });
    const slide = e => { if (grip.room > 0) seekSong((e.clientX - grip.left - grip.off) / grip.room * lastAt()); };
    roll.addEventListener("pointermove", e => { if (grip?.id === e.pointerId) slide(e); }); for (const t of ["pointerup", "pointercancel"]) roll.addEventListener(t, e => { if (grip?.id === e.pointerId) { grip = null; again(); } });
    roll.addEventListener("keydown", k => { const d = { ArrowLeft: -.2, ArrowDown: -.2, ArrowRight: .2, ArrowUp: .2, PageDown: -5, PageUp: 5, Home: -1e9, End: 1e9 }[k.key]; if (!d || !song) return; k.preventDefault(); seekSong(song.at + d); again(); });
    q("Less").onclick = () => { sfx.tick(true); seekSong(song.at - .2); again(); }; q("Plus").onclick = () => { sfx.tick(true); seekSong(song.at + .2); again(); };
    q("VolA").oninput = e => { loud = +e.target.value; vols(); }; q("VolB").oninput = e => { under = +e.target.value; changed(); }; q("Fade").onchange = () => sfx.click();
    q("Music").onclick = () => { if (!on()) return; sfx.click(); panel(true); }; q("Done").onclick = () => { sfx.click(); panel(false); }; q("Drop").onclick = () => { sfx.click(); dropSong(); paintSong(); changed(); panel(true); q("Audio").focus({ preventScroll: true }); };
    const ask = accept => { sfx.click(); const f = q("File"); f.accept = accept; pickingFile = true; clearTimeout(pickTimer); f.click(); }, picked = () => { pickingFile = false; clearTimeout(pickTimer); if (!document.hidden) resumeApp(); };
    q("Audio").onclick = () => ask("audio/*"); q("Take").onclick = () => ask("video/*"); q("File").addEventListener("cancel", picked); q("File").onchange = e => { const f = e.target.files[0]; e.target.value = ""; picked(); if (f && box.open) addSong(f); };
    new ResizeObserver(() => { if (box.classList.contains("tune")) paintSong(); }).observe(roll);
    return { get song() { return song; }, get under() { return under; }, drop() { asked++; grip = null; q("Audio").disabled = q("Take").disabled = false; dropSong(); }, panel, paint: paintSong, vols, follow, pause: () => tune.pause(), back() { if (!box.classList.contains("tune")) return false; panel(false); return true; },
      spec: () => ({ file: song.file, at: song.at, len: song.len, zero: song.zero, loud: loud / 100, under: own() ? under / 100 : 0, fade: q("Fade").checked }) };
  }
  return { lim, even, able, times, check, Stopped, load, reading, rate, firstOf, soundCodec, blend, dub, store, music };
})();
