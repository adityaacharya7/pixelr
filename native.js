"use strict";
/* The Android app's native camera. The feed, looks, photos and recordings are drawn by NativeEngine.java behind this page,
   using the same shaders and settings as effects.js. On the website and iPhone there is no such plugin, so nat.ok stays false
   and none of this runs. Loaded before app.js; everything it needs from there is only used once the camera opens. */
const nat = (() => {
  const P = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.NativeCamera : null;
  const proxy = document.createElement("canvas"), pcx = proxy.getContext("2d");
  const N = { ok: !!P, on: false, live: false, proxy, info: {}, aspect: 0, rate: null, files: new Map(), eisOk: true, teleOk: true, maxFps: 60, cameras: 2, open: async () => null };
  if (!P) return N;
  const shutters = [];
  let listening = false, firstFrame = null, lastSpec = "", cfg = "", slack = 0, sentCtl = {}, facing = "user", thumbsAt = 0;
  const ids = new Map(), sent = new Set(), store = new Map();

  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
  // effects.js hands over the tile, letter and emoji pictures it makes; they are passed on when a look needs them
  N.keep = (name, t) => { store.set(name, t); sent.delete("t:" + name); };
  function texture(name) {
    if (sent.has("t:" + name)) return; const t = store.get(name); if (!t) throw Error("no texture " + name);
    sent.add("t:" + name); P.texture({ name, kind: t.kind, w: t.w, h: t.h, d: t.d || 1, rgba: !!t.rgba, data: b64(t.data) }).catch(e => { sent.delete("t:" + name); console.error(e); });
  }
  function program(fx) {
    let id = ids.get(fx.code); if (!id) ids.set(fx.code, id = "fx" + ids.size);
    if (!sent.has(id)) { sent.add(id); P.program({ id, source: eng.fxSource(fx) }).catch(e => { sent.delete(id); console.error(e); }); }
    return id;
  }
  const params = fx => fx.p ? Array.from(fx.p32 ??= Object.assign(new Float32Array(32), fx.p)) : null;

  // the same choices Engine.render() makes, written down for the native side
  N.spec = a => {
    const { W, H, c, ch } = eng.layout(a.fx, a.aspect, a.long, a.cols, a.fixed), plain = a.fx.code === FX[0].code && !a.look && !(a.flare > 0) && !a.stamp;
    // the crop goes over without zoom: only the native side knows how far the lens had got in each frame
    const z = digital(), q = a.crop, crop = [q[0] - q[2] * (z - 1) / 2, q[1] - q[3] * (z - 1) / 2, q[2] * z, q[3] * z].map(v => +v.toFixed(6));
    const s = { W, H, c, ch, zoom: st.screen === "camera" ? +st.zoom.toFixed(4) : 1, crop, lev: a.lev, adj: a.adj, a2: a.a2, a3: a.a3, mix: a.mix ?? 1, flare: a.flare || 0, fx: null, look: null, chars: null, tiles: !!eng.tiles, rect: [0, 0, W, H] };
    if (!sent.has("prep")) { sent.add("prep"); P.program({ id: "prep", source: eng.prepSource }).catch(e => { sent.delete("prep"); console.error(e); }); }
    if (plain) return s;
    for (const f of [a.fx, a.look, ...(a.fx.glow || [])]) if (f) { const g = eng.prog(f);
      if (g.hasChars) { eng.atlas(c, ch); s.chars = `chars${c}x${ch}`; texture(s.chars); }
      if (g.hasBlocks) { eng.ensureBlocks(); texture("blocks"); texture("blockLut"); }
      if (g.hasEmoji) { eng.ensureEmoji(); texture("emoji"); texture("emojiLut"); } }
    s.fx = program(a.fx); s.p = params(a.fx); if (a.stamp) s.stamp = prints.stampFor(a.fx, W, H); if (a.paper) s.paper = a.paper;
    if (a.fx.glow) { s.glow = a.fx.glow.map(program); s.glowSize = eng.glowSize(W, H); }
    if (a.look) { s.look = program(a.look); s.lookP = params(a.look); }
    return s;
  };

  // tells the native side what to draw, only when something changed; it keeps drawing every camera frame by itself
  N.push = () => {
    if (!N.on || !N.live) return;
    const fx = st.peek ? FX[0] : st.fx, plain = fx.code === FX[0].code && !fx.look;
    const s = N.spec(paintArgs(plain && !rec ? { long: Math.min(1600, Math.round(Math.max(stageW, stageH) * devicePixelRatio)) } : {}));
    N.aspect = s.W / s.H; fit();
    const r = view.getBoundingClientRect(), k = devicePixelRatio; s.rect = [r.left * k, r.top * k, r.width * k, r.height * k];
    const text = JSON.stringify(s); if (text === lastSpec) return; lastSpec = text;
    P.render({ spec: s }).catch(e => { lastSpec = ""; console.error(e); });
  };
  N.tick = now => {
    const busy = now - touched < 300;
    try {
      if (newFrame) { newFrame = false; eng.upload(proxy); fed = []; if (!st.peek && (st.fx !== FX[0] || st.mode === "pro" || astroOn())) levels(); }
      else if (levFresh) { eng.upload(proxy); levels(); levFresh = false; }
      // keep the filter thumbnails moving with the scene: the ones in view are redrawn, one at a time, while nothing else is going on
      if (!busy && !rec && !queue.length && !eng.hasPendingThumb() && now - thumbsAt > 1500 && $("bar").offsetParent) { thumbsAt = now; thumbGen++; queueVisibleThumbs(); }
      if (!busy && !rec && (eng.hasPendingThumb() || queue.length)) thumbs();
      N.push(); _dirty = false; frames++;
    } catch (e) { _dirty = false; console.error(e); }
    if (rec) recTick();
  };

  function listen() {
    if (listening) return; listening = true;
    P.addListener("proxy", async m => {
      if (m.camera != null) N.rate = { camera: m.camera, drawn: m.drawn, steady: m.steady, eis: !!m.eis };
      if (m.iso && m.time) N.meter = { iso: m.iso, time: m.time };
      if (!N.on) return; const s = N.track;
      try { const im = new Image(); im.src = "data:image/jpeg;base64," + m.jpeg; await im.decode(); if (s !== N.track || !N.on) return;
        if (proxy.width !== im.width || proxy.height !== im.height) { proxy.width = im.width; proxy.height = im.height; }
        pcx.drawImage(im, 0, 0); newFrame = true; if (!N.live) { N.live = true; dirty = true; } firstFrame?.(); wakeTick();
      } catch (e) { console.warn(e); }
    });
    P.addListener("failure", m => { console.error("native camera: " + m.message); N.fault = String(m.message).slice(0, 160); lastSpec = ""; });
    // Android threw the graphics away while the app was in the background
    P.addListener("reset", () => { sent.clear(); lastSpec = ""; if (N.on && !rec) openCamera(); });
    // the camera has the shot; drawing and encoding carry on without holding up the next one
    P.addListener("taken", () => shutters.shift()?.());
    P.addListener("recordError", () => { if (rec?.native) { rec.failed = true; rec.stop(); } });
  }

  // some phones list their telephoto as a camera of its own. It takes over once the zoom gets that far, but never in the middle of a shot
  let onTele = false;
  const tele = () => { const at = N.info.teleAt; if (!at || !N.teleOk || facing !== "environment") return onTele = false;
    if (snapping || st.trail || skyShooting) return onTele; return onTele = st.zoom >= at * (onTele ? .97 : 1); };
  // while a video records on the telephoto, that lens stays, so the zoom can't go wider than it
  N.widest = () => onTele && N.on && rec ? N.info.teleAt || 0 : 0;
  const wants = c => ({ facing, video: st.mode === "video", width: c.width?.ideal, height: c.height?.ideal, fps: Math.round(c.frameRate?.ideal || 60), steady: st.mode === "video" && st.eis && N.eisOk, ois: st.ois, tele: tele() });
  // a phone that can't start its camera with steadying on still gets a camera
  async function start(want) {
    try { await begin(want); }
    catch (e) {
      if (want.tele && N.on && !/superseded/i.test(e.message)) { console.warn(e); N.teleOk = onTele = false; return start({ ...want, tele: false }); }
      if (!want.steady || !N.on || /superseded/i.test(e.message) || e.code === "NotAllowedError" || e.code === "NotFoundError") throw e;
      console.warn(e); N.eisOk = false; toast("Steady video doesn't work on this camera, so it's off.", 3200); await begin({ ...want, steady: false });
    }
  }
  async function begin(want) {
    lastSpec = ""; N.live = false; N.meter = null; sentCtl = {}; cfg = JSON.stringify(want);
    let late; const seen = new Promise((ok, no) => { firstFrame = ok; late = no; });
    N.info = await P.open(want); N.maxFps = N.info.maxFps; N.cameras = N.info.cameras; if (typeof syncSteadyUI === "function") syncSteadyUI();
    // counted from here, so answering the permission question slowly doesn't look like a broken camera
    const timer = setTimeout(() => late(Error("no picture from the camera")), 6000 + slack); slack = 0;
    try { await seen; } finally { clearTimeout(timer); } firstFrame = null;
  }

  // looks like the browser's own camera track, so zoom, focus, torch and the Pro controls work unchanged
  function makeTrack() {
    const i = () => N.info, t = { kind: "video", readyState: "live", muted: false, onended: null };
    // Android doesn't say what its automatic exposure chose, so manual ISO and shutter start from an ordinary indoor setting
    const set = { zoom: 1, iso: 400, exposureTime: 167 };
    t.stop = () => { if (t.readyState === "ended") return; t.readyState = "ended"; if (N.track !== t) return; N.track = null; N.on = N.live = false; document.documentElement.classList.remove("nat-cam"); P.stop().catch(() => { }); };
    t.getSettings = () => ({ width: i().width, height: i().height, frameRate: i().fps, facingMode: i().front ? "user" : "environment", deviceId: i().front ? "native-front" : "native-rear", ...set });
    t.getCapabilities = () => { const c = i(), o = { torch: !!c.torch, focusMode: ["continuous", "single-shot"], exposureMode: ["continuous", "single-shot"] };
      if (c.zoomMax > c.zoomMin) o.zoom = { min: c.zoomMin, max: c.zoomMax, step: .01 };
      if (c.evMax > c.evMin) o.exposureCompensation = { min: c.evMin, max: c.evMax, step: c.evStep };
      if (c.isoMax) { o.iso = { min: c.isoMin, max: c.isoMax, step: 1 }; o.exposureTime = { min: c.timeMin, max: c.timeMax, step: 1 }; o.exposureMode.push("manual"); }
      if (c.nearest) { o.focusDistance = { min: c.nearest, max: 100, step: .01 }; o.focusMode.push("manual"); }
      return o; };
    t.applyConstraints = async c => {
      if (N.track !== t) return; const w = wants(c), k = c.advanced?.[0] || {};
      if (!rec && JSON.stringify(w) !== cfg) {
        try { await start(w); } catch (e) { if (N.track === t) { console.error(e); setTimeout(() => N.track === t && openCamera(), 0); } return; }
        if (N.track !== t) return; if (hw.track === t) { hw.caps = t.getCapabilities(); if (st.mode === "astro") drawSky(); } syncVidSpecUI(); dirty = true; }
      const msg = {}, put = (name, key, v) => { const j = JSON.stringify(v ?? null); if (j !== (sentCtl[key] ?? "null")) { sentCtl[key] = j; msg[name] = v ?? null; } };
      put("zoom", "zoom", k.zoom); put("torch", "torch", k.torch); put("focus", "focus", k.pointsOfInterest?.[0]); put("ev", "ev", k.exposureCompensation);
      const m = {}; if (k.exposureMode === "manual" && k.iso && k.exposureTime) { m.iso = Math.round(k.iso); m.time = k.exposureTime; } if (k.focusMode === "manual" && k.focusDistance) m.distance = k.focusDistance; if (st.mode === "astro") { m.still = true; if (skyShooting) m.night = true; } // still: on a tripod, a moving lens only adds blur
      put("manual", "manual", Object.keys(m).length ? m : undefined); if (msg.manual === null) msg.manual = {};
      for (const n of ["zoom", "torch", "ev"]) if (msg[n] === null) delete msg[n];
      if (Object.keys(msg).length) { const r = await P.control(msg); if (r.zoom) set.zoom = r.zoom; }
    };
    return t;
  }

  // the next change starts the camera again; t is the shutter in seconds it may still be busy with
  N.renew = t => { cfg = ""; slack = t * 4000; };

  /** Opens the camera, or returns null to use the browser's camera instead. */
  N.open = async size => {
    if (!N.ok) return null;
    if (facing !== st.facing) N.eisOk = true; facing = st.facing; listen(); const t = N.track = makeTrack(); N.on = true; document.documentElement.classList.add("nat-cam");
    try { await start(wants(size)); }
    catch (e) {
      if (N.track !== t) return { getTracks: () => [], getVideoTracks: () => [] }; // a newer request took over; the caller drops this one
      t.stop(); console.error(e);
      if (e.code === "NotAllowedError" || e.code === "NotFoundError") throw Object.assign(Error(e.message), { name: e.code });
      N.ok = false; toast("The native camera didn't start, so Pixelr is using the older one.", 6000); return null;
    }
    return { getTracks: () => [t], getVideoTracks: () => [t] };
  };

  // live: use the newest preview frame instead of taking a separate full-quality still
  N.photo = async (long, live = false, o = {}) => {
    const r = await P.photo({ live, spec: N.spec(paintArgs({ long, ...o })) }), im = new Image(); im.src = "data:image/jpeg;base64," + r.jpeg; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").drawImage(im, 0, 0); N.lastPhoto = r.from; return c;
  };
  // for one pix after another: taken settles when the next shot can start, done is the finished JPEG
  N.shoot = (long, live = false) => {
    let go; const taken = new Promise(r => go = r); shutters.push(go);
    const done = (async () => { const r = await P.photo({ live, quality: 94, spec: N.spec(paintArgs({ long })) }); N.lastPhoto = r.from; N.lined = r.lined ?? -1; return (await fetch("data:image/jpeg;base64," + r.jpeg)).blob(); })();
    done.catch(() => { }).finally(() => { const i = shutters.indexOf(go); if (i >= 0) shutters.splice(i, 1); go(); });
    return { taken, done };
  };
  // light trails: the native side keeps adding up camera frames until this is switched off
  N.trails = async (mode, batch = 1, follow = false) => { if (mode && !sent.has("trail")) { sent.add("trail"); await P.program({ id: "trail", source: eng.trailSource }).catch(e => { sent.delete("trail"); throw e; }); } await P.trails({ mode, batch, follow }); };
  N.mic = async () => { const { granted } = await P.mic(); if (!granted) throw Error("denied"); return { getTracks: () => [], getAudioTracks: () => [] }; };

  // stands in for MediaRecorder
  N.recorder = ({ width, height, fps, bitrate, audio }) => {
    const r = { native: true, state: "inactive" };
    r.start = () => { r.state = "recording"; N.push(); r.begun = P.startRecord({ width, height, fps, bitrate, audio }); r.begun.catch(e => { console.error(e); if (r.state !== "inactive") { r.state = "inactive"; r.failed = true; r.onstop(); } }); };
    if (+(/Android (\d+)/.exec(navigator.userAgent)?.[1] || 9) >= 7) { r.pause = () => { r.state = "paused"; P.pauseRecord({ pause: true }).catch(console.error); }; r.resume = () => { r.state = "recording"; P.pauseRecord({ pause: false }).catch(console.error); }; }
    r.stop = async () => {
      if (r.state === "inactive") return; r.state = "inactive";
      try { await r.begun; const { path, name } = await P.stopRecord(); r.kept = name;
        if (!r.cancelled && !r.failed) { const f = await fetch(window.Capacitor.convertFileSrc(path) + "?t=" + Date.now()); if (!f.ok) throw Error("recording " + f.status); r.ondataavailable({ data: await f.blob() }); }
      } catch (e) { console.error(e); r.failed = true; }
      if (r.cancelled || r.failed) P.dropRecord({ name: r.kept }).catch(() => { }); r.onstop();
    };
    return r;
  };
  return N;
})();
