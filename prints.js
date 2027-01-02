"use strict";
/* The date stamp and the paper color of photo frames. This file only holds the choices and turns them into numbers for the filters
   (uniforms ST and PA in effects.js) and for the print frames; the controls are in stamp.js. One set of numbers feeds the live view,
   photos, videos and the Android app, so they always match. Loaded after films.js, before app.js. */
const prints = (() => {
  // ink "" and paper "" mean the filter's own
  const INKS = [["", "Filter's own"], ["amber", "Amber", [1, .58, .12]], ["red", "Red", [1, .27, .16]], ["yellow", "Yellow", [1, .92, .35]], ["white", "White", [.96, .96, .96]], ["green", "Green", [.45, 1, .5]], ["blue", "Blue", [.45, .78, 1]], ["black", "Black", [.07, .07, .08]]];
  const FORMATS = [["dmy", "Day first"], ["mdy", "Month first"], ["ymd", "Year first"], ["film", "Film camera"], ["full", "With time"], ["time", "Time only"]];
  const SIZES = [["s", "Small", .72], ["m", "Medium", 1], ["l", "Large", 1.4]];
  // kind: 1 plain, 2 fade between two colors, 3 stripes, 4 checks. The same kinds are drawn by paper() in effects.js and fill() here
  const PAPERS = [["white", "White", 1, "f4f1e8"], ["black", "Black", 1, "17171a"], ["cherry", "Cherry", 1, "c4423d"], ["coral", "Coral", 1, "ea8a5f"], ["butter", "Butter", 1, "ecca6a"], ["moss", "Moss", 1, "7f9659"], ["mint", "Mint", 1, "a8d5c0"], ["sky", "Sky", 1, "8dbcdb"],
    ["denim", "Denim", 1, "40639a"], ["lilac", "Lilac", 1, "b9a3da"], ["rose", "Rose", 1, "dd809f"], ["plum", "Plum", 1, "4b2139"], ["sunset", "Sunset", 2, "f3a15f", "b93f66"], ["lagoon", "Lagoon", 2, "86d8c9", "3c5da3"], ["candy", "Candy stripes", 3, "ec9db4", "f7f0e7"], ["check", "Checkerboard", 4, "f4f1e8", "1b1b1e"]];
  const S0 = { on: "auto", x: 1, y: 1, size: "m", ink: "", fmt: "dmy", turn: 0, date: "" };
  const unit = v => Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : 1, one = (list, v, d) => list.some(o => o[0] === v) ? v : d, rgb01 = h => [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255);
  const HEX = /^#[0-9a-f]{6}$/i, DAY = /^\d{4}-\d\d-\d\d$/;
  const clean = o => ({ on: ["auto", "on", "off"].includes(o.on) ? o.on : "auto", x: unit(o.x ?? 1), y: unit(o.y ?? 1), size: one(SIZES, o.size, "m"), ink: one(INKS, o.ink, ""), fmt: one(FORMATS, o.fmt, "dmy"), turn: o.turn ? 1 : 0, date: DAY.test(o.date) && !isNaN(new Date(o.date + "T12:00")) ? o.date : "" });
  const okPaper = v => v === "" || v === "mix" || HEX.test(v) || PAPERS.some(p => p[0] === v);
  let s = { ...S0 }, paper = "", roll = 0, memo = { key: "" };
  try { const o = JSON.parse(localStorage.stamp || "null"); if (o && typeof o === "object") s = clean(o); if (okPaper(localStorage.paper || "")) paper = localStorage.paper || ""; roll = +localStorage.paperRoll || 0; } catch { }
  const keep = () => { memo.key = ""; try { localStorage.stamp = JSON.stringify(s); localStorage.paper = paper; } catch { } };

  /* ---------- the date ---------- */
  const two = n => String(n).padStart(2, "0"), blank = n => String(n).padStart(2, " ");
  /** What the stamp says, in the characters it can show: digits, space, ' and : */
  function text(fmt = s.fmt, now = new Date()) {
    const d = s.date ? new Date(s.date + "T12:00") : now, D = two(d.getDate()), M = two(d.getMonth() + 1), Y = two(d.getFullYear() % 100), t = two(now.getHours()) + ":" + two(now.getMinutes());
    return { dmy: `${D} ${M} ${Y}`, mdy: `${M} ${D} ${Y}`, ymd: `${Y} ${M} ${D}`, film: `'${Y} ${blank(d.getMonth() + 1)} ${blank(d.getDate())}`, full: `${D} ${M} ${Y} ${t}`, time: t }[fmt];
  }
  const CODES = { " ": 10, "'": 11, ":": 12 }, STEP = 1.45, TALL = 1.8, EDGE = 2; // in widths of one digit
  /** Where the stamp goes on a W by H picture: its box, the width of one digit, and the room it can move in. */
  function place(fx, W, H, t = text()) {
    const [l, top, r, b] = fx.inset ? fx.inset(W, H) : [0, 0, W, H], iw = r - l, ih = b - top, n = t.length * STEP - (STEP - 1);
    const long = s.turn ? ih : iw, short = s.turn ? iw : ih;
    const d = Math.min(Math.min(W, H) * .03 * SIZES.find(z => z[0] === s.size)[2], long / (n + EDGE * 2), short / (TALL + EDGE * 2)); // a long one shrinks to fit
    const w = (s.turn ? TALL : n) * d, h = (s.turn ? n : TALL) * d, roomX = iw - w - EDGE * 2 * d, roomY = ih - h - EDGE * 2 * d;
    return { x: l + EDGE * d + roomX * s.x, y: top + EDGE * d + roomY * s.y, w, h, d, roomX, roomY };
  }
  /** Numbers for the uniform ST, or null for no stamp. */
  function stampFor(fx, W, H) {
    const now = new Date(), key = [fx.id, W, H, now.getMinutes(), now.getHours(), now.getDate()].join(); if (memo.key === key) return memo.v;
    const t = text(s.fmt, now), p = place(fx, W, H, t), ink = INKS.find(i => i[0] === s.ink)[2] || fx.date || INKS[1][2];
    const v = [p.x, p.y, p.d, s.turn, ...ink, t.length]; for (let i = 0; i < 16; i++) v.push(t[i] === undefined ? 10 : CODES[t[i]] ?? +t[i]);
    memo = { key, v: v.map(n => +n.toFixed(4)) }; return memo.v;
  }

  /* ---------- paper ---------- */
  /** The chosen paper as { kind, a, b } with colors from 0 to 1, or null for the filter's own. seed picks one when it's a surprise. */
  function paperOf(seed = roll) {
    if (!paper) return null; if (HEX.test(paper)) return { kind: 1, a: rgb01(paper.slice(1)), b: [0, 0, 0] };
    const p = paper === "mix" ? PAPERS[Math.abs(Math.floor(seed)) % PAPERS.length] : PAPERS.find(q => q[0] === paper); return { kind: p[2], a: rgb01(p[3]), b: rgb01(p[4] || p[3]) };
  }
  const paperFor = () => { const p = paperOf(); return p ? [...p.a, p.kind, ...p.b, 0].map(n => +n.toFixed(4)) : null; };
  const css = c => `rgb(${c.map(v => Math.round(v * 255)).join()})`;
  /** Fills a canvas with paper p, the way paper() in effects.js does. */
  function fill(x, W, H, p) {
    const m = Math.min(W, H); x.fillStyle = css(p.a); x.fillRect(0, 0, W, H); if (p.kind === 1) return;
    if (p.kind === 2) { const k = W * H / (W * W + H * H), g = x.createLinearGradient(0, 0, 2 * H * k, 2 * W * k); g.addColorStop(0, css(p.a)); g.addColorStop(1, css(p.b)); x.fillStyle = g; return x.fillRect(0, 0, W, H); } // both other corners lie halfway
    x.fillStyle = css(p.b); const e = m * (p.kind === 3 ? .04 : .0275); x.beginPath();
    if (p.kind === 3) for (let i = 0; i * 2 * e < W + H; i++) { const a = (i * 2 + 1) * e; x.moveTo(a, 0); x.lineTo(a + e, 0); x.lineTo(a + e - H, H); x.lineTo(a - H, H); }
    else for (let j = 0; j * e < H; j++) for (let i = (j + 1) % 2; i * e < W; i += 2) x.rect(i * e, j * e, e, e);
    x.fill();
  }
  const light = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
  /** Text colors that can be read on paper p: [strong, normal, quiet]. Patterns get a plain label under the text, in p.a. */
  const inkOn = p => (light(p.a) + (p.kind === 2 ? light(p.b) : light(p.a))) / 2 > .52 ? ["#15171b", "#2a2d33", "#383c43"] : ["#ffffff", "#f4f1ea", "#e6e2d9"];

  return {
    INKS, FORMATS, SIZES, PAPERS, text, place, stampFor, paperFor, paperOf, fill, inkOn, css, get stamp() { return s; }, get paper() { return paper; },
    /** Whether this filter gets a stamp. anyway: may one also be put on a filter that has none of its own? */
    shows: (fx, anyway = true) => s.on !== "off" && (!!fx.date || (anyway && s.on === "on")),
    set(o) { s = clean({ ...s, ...o }); keep(); },
    setPaper(v) { if (okPaper(v)) { paper = v; keep(); } },
    /** After each pix: a surprise color moves on to another one. */
    next() { if (paper !== "mix") return false; roll = (roll + 1 + Math.random() * (PAPERS.length - 1) | 0) % PAPERS.length; try { localStorage.paperRoll = roll; } catch { } return true; },
    clear() { s = { ...S0 }; paper = ""; memo.key = ""; try { for (const k of ["stamp", "paper", "paperRoll"]) localStorage.removeItem(k); } catch { } }
  };
})();
