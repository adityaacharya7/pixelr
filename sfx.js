"use strict";
/* Tactile Y2K digicam + Minecraft hardware sound effects (pure Web Audio, zero assets). */
const sfx = (() => {
  let ctx = null, noiseBuf = null, enabled = true, hapticsOn = true, lastDial = 0;
  try { enabled = localStorage.sfx !== "0"; hapticsOn = localStorage.haptics !== "0"; } catch { }

  function ensure() {
    if (!enabled) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      // 120ms white noise buffer reused for mechanical shutter & tactile clicks
      const len = Math.floor(ctx.sampleRate * 0.12);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => { });
    return ctx;
  }

  function tone(freq, freqEnd, dur, { type = "triangle", gain = 0.08, delay = 0, attack = 0.003 } = {}) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd && freqEnd !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.01);
  }

  function burst(dur, { freq = 1800, q = 1.6, gain = 0.14, delay = 0, filter = "bandpass" } = {}) {
    const c = ensure(); if (!c || !noiseBuf) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = noiseBuf;
    const f = c.createBiquadFilter(); f.type = filter; f.frequency.setValueAtTime(freq, t); f.Q.setValueAtTime(q, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(c.destination);
    s.start(t);
    s.stop(t + dur + 0.01);
  }

  const motionQ = matchMedia("(prefers-reduced-motion:reduce)");
  let reducedMotion = motionQ.matches;
  motionQ.addEventListener?.("change", e => { reducedMotion = e.matches; });
  function vibe(style = "light") {
    if (!hapticsOn || reducedMotion) return;
    const ms = window.Capacitor?.Plugins?.MediaSaver;
    if (window.Capacitor?.isNativePlatform?.() && ms?.haptic) {
      ms.haptic({ style }).catch(() => { });
      return;
    }
    if (navigator.vibrate) {
      navigator.vibrate(style === "heavy" ? 22 : style === "medium" ? 14 : style === "tick" ? 6 : 9);
    }
  }

  return {
    get on() { return enabled; },
    set on(v) {
      enabled = !!v;
      try { localStorage.sfx = enabled ? "1" : "0"; } catch { }
      if (enabled) this.click();
    },
    get haptics() { return hapticsOn; },
    set haptics(v) {
      hapticsOn = !!v;
      try { localStorage.haptics = hapticsOn ? "1" : "0"; } catch { }
      if (hapticsOn) vibe("light");
    },
    vibe,

    // Mechanical pocket-digicam shutter: metallic curtain snap + damped body thud
    shutter() {
      vibe("heavy");
      burst(0.028, { freq: 3200, q: 1.2, gain: 0.22, delay: 0 });
      tone(220, 75, 0.045, { type: "triangle", gain: 0.14, delay: 0 });
      burst(0.042, { freq: 1650, q: 1.4, gain: 0.16, delay: 0.036 });
      tone(140, 55, 0.055, { type: "sine", gain: 0.11, delay: 0.038 });
    },

    // Crisp gunmetal keycap / switch click
    click() {
      vibe("light");
      burst(0.014, { freq: 2400, q: 2.2, gain: 0.085 });
      tone(780, 340, 0.022, { type: "triangle", gain: 0.055 });
    },

    // Soft Minecraft-style slot pip for filter/tab/knob selection
    tick(hi = false) {
      vibe("tick");
      const f = hi ? 740 : 580;
      tone(f, f * 1.18, 0.028, { type: "triangle", gain: 0.055 });
    },

    // Throttled rotary command-dial detent tick for slider
    dial(pct = 50) {
      const now = performance.now();
      if (now - lastDial < 42) return;
      lastDial = now;
      const f = 460 + Math.max(0, Math.min(100, pct)) * 3.8;
      burst(0.008, { freq: 3000, q: 3, gain: 0.045 });
      tone(f, f * 0.85, 0.014, { type: "sine", gain: 0.035 });
    },

    // Classic Y2K digicam dual-chirp autofocus lock
    focus() {
      vibe("light");
      tone(1920, 1920, 0.032, { type: "sine", gain: 0.055, delay: 0 });
      tone(2340, 2340, 0.042, { type: "sine", gain: 0.06, delay: 0.055 });
    },

    // Subtle lens zoom servo step
    zoom(up = true) {
      vibe("tick");
      tone(up ? 520 : 720, up ? 780 : 480, 0.05, { type: "triangle", gain: 0.045 });
    },

    // Countdown LCD pip (higher pitch on final second)
    countdown(n) {
      vibe("light");
      const f = n === 1 ? 1320 : 880;
      tone(f, f, n === 1 ? 0.11 : 0.075, { type: "sine", gain: 0.08 });
    },

    // Camcorder REC start / stop chimes
    recStart() {
      vibe("medium");
      tone(660, 660, 0.055, { type: "sine", gain: 0.075, delay: 0 });
      tone(990, 990, 0.08, { type: "sine", gain: 0.08, delay: 0.06 });
    },
    recStop() {
      vibe("medium");
      tone(880, 880, 0.055, { type: "sine", gain: 0.075, delay: 0 });
      tone(520, 520, 0.09, { type: "sine", gain: 0.075, delay: 0.06 });
    },

    // Warm confirmation blip for saves / gallery open
    pop() {
      tone(520, 680, 0.04, { type: "triangle", gain: 0.05 });
    },

    suspend() {
      if (ctx && ctx.state === "running") ctx.suspend().catch(() => { });
    }
  };
})();
