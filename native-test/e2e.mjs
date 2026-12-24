// Drives the real app's page inside its WebView on an emulator (debug build only) and checks the native camera end to end.
const [target] = await (await fetch("http://localhost:9222/json")).json();
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0; const waiting = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data);
  if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
  else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 250));
  else if (m.method === "Runtime.exceptionThrown") errors.push("exception " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 250)); };
const send = (method, params = {}) => new Promise(ok => { waiting.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); });
await send("Runtime.enable");
const run = async f => { const m = await send("Runtime.evaluate", { expression: `(${String(f).replaceAll("SHARD", shard)})()`, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails) throw Error(m.result.exceptionDetails.exception?.description?.slice(0, 300) || m.result.exceptionDetails.text); return m.result.result.value; };
let bad = 0;
const part = process.env.PART || "all", core = !part.startsWith("looks"), looks = part !== "core", shard = part === "looks1" ? 0 : part === "looks2" ? 1 : -1;
const { execFileSync } = await import("node:child_process");
// What a person sees: a screenshot of the phone, compared with the picture the app says it is showing.
async function screen(name) {
  await step(name, async () => {
    document.querySelectorAll("dialog[open]").forEach(d => d.close()); await wait(1500);
    const r = $("view").getBoundingClientRect(), k = devicePixelRatio, p = nat.proxy, n = 12;
    const s = document.createElement("canvas"); s.width = s.height = n; const x = s.getContext("2d"); x.imageSmoothingQuality = "high";
    const [cx, cy, cw, ch] = framing().crop, W = p.width, H = p.height; if (cw < 0) { x.translate(n, 0); x.scale(-1, 1); }
    x.drawImage(p, Math.min(cx, cx + cw) * W, (cy + ch * .25) * H, Math.abs(cw) * W, ch * .4 * H, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data;
    return { rect: [r.left * k, r.top * k, r.width * k, r.height * k], page: [innerWidth * k, innerHeight * k], want: Array.from({ length: n * n }, (_, i) => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) };
  }, o => {
    const b = execFileSync("adb", ["exec-out", "screencap"], { maxBuffer: 1 << 28 }), W = b.readUInt32LE(0), H = b.readUInt32LE(4), at = b.length - W * H * 4, n = 12;
    const [x0, y, w, h] = o.rect, y0 = y;
    // the page may start below the status bar, so try the possible offsets and keep the best
    let best = -1, spread = 0, off = 0;
    for (let shift = 0; shift <= Math.max(0, H - o.page[1]); shift += 8) {
      const g = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let t = 0, m = 0;
        for (let v = 0; v < 6; v++) for (let u = 0; u < 6; u++) { const X = Math.floor(x0 + (i + (u + .5) / 6) / n * w), Y = Math.floor(y0 + shift + h * (.25 + .4 * (j + (v + .5) / 6) / n)); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = at + (Y * W + X) * 4; t += b[q] + b[q + 1] + b[q + 2]; m++; }
        g.push(t / (m || 1)); }
      const a = g.reduce((p, q) => p + q) / g.length, e = o.want.reduce((p, q) => p + q) / g.length; let ab = 0, aa = 0, bb = 0;
      g.forEach((v, i) => { ab += (v - a) * (o.want[i] - e); aa += (v - a) ** 2; bb += (o.want[i] - e) ** 2; });
      const r = ab / Math.sqrt(aa * bb || 1); if (r > best) { best = r; off = shift; spread = Math.sqrt(aa / g.length); }
    }
    delete o.want; Object.assign(o, { screen: [W, H], match: +best.toFixed(3), contrast: Math.round(spread), offset: off });
    return best > .85 && spread > 5;
  });
}
async function step(name, f, good) {
  let out, ok = false, timer; const from = errors.length;
  try { out = await Promise.race([run(f), new Promise((_, no) => timer = setTimeout(() => no(Error("timed out")), 240000))]); ok = good(out); } catch (e) { out = e.message; }
  clearTimeout(timer); const errs = [...new Set(errors.slice(from))]; if (errs.length) ok = false; if (!ok) bad++;
  console.log(`::${ok ? "notice" : "error"} title=${name}::${(JSON.stringify(out) + (errs.length ? " ERRORS " + errs.slice(0, 4).join(" | ") : "")).slice(0, 1500)}`);
}
await step("opens natively", async () => {
  for (let i = 0; i < 80 && !nat.live; i++) await wait(500);
  document.querySelectorAll("dialog[open]").forEach(d => d.close()); dirty = true; await wait(3000);
  const made = document.querySelectorAll("#bar [data-td]").length;
  // this phone draws in software: without the filter thumbnails there is time left for the camera
  refreshThumbs = thumbs = () => { }; queue.length = 0; await wait(6000);
  return { on: nat.on, live: nat.live, info: nat.info, rate: nat.rate, thumbs: made };
}, o => o.on && o.live && o.rate?.drawn > 0);
if (core) await screen("feed is visible on screen");
if (part === "screen") process.exit(bad ? 1 : 0);
// likeness: correlation between the native picture and the same look drawn by the web engine from the small live copy
if (looks) await step("all looks match the web version", async () => {
  const low = []; let sum = 0, worst = 1; st.long = 240;
  const small = d => { const c = document.createElement("canvas"); c.width = d.width; c.height = d.height; const x = c.getContext("2d"); if (d instanceof ImageData) x.putImageData(d, 0, 0); else x.drawImage(d, 0, 0);
    const k = document.createElement("canvas"); k.width = k.height = 12; const y = k.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, 12, 12); return [...y.getImageData(0, 0, 12, 12).data].filter((_, i) => i % 4 < 3); };
  const like = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; } return ab / Math.sqrt(aa * bb || 1); };
  const todo = ALL.filter((_, i) => SHARD < 0 || i % 2 === SHARD);
  const until = performance.now() + 200000; let done = 0;
  for (const f of todo) { if (performance.now() > until) break; done++; choose(f);
    const shot = await nat.photo(240, true); eng.upload(nat.proxy); const web = eng.render({ ...paintArgs({ long: 240 }), thumb: true });
    const r = like(small(shot), small(web)); sum += r; worst = Math.min(worst, r); if (r < .8) low.push(f.id + " " + r.toFixed(2)); }
  choose(FX[0]); return { looks: done, of: todo.length, average: +(sum / done).toFixed(3), worst: +worst.toFixed(3), low };
}, o => o.looks > 9 && o.average > .9 && o.low.length < 8);
if (looks && !core) process.exit(bad ? 1 : 0);
await step("photo", async () => { st.review = true; await photo(); await wait(1500); const b = await createImageBitmap(out); const r = { size: [b.width, b.height], bytes: out.size, name: out.name, still: nat.lastPhoto, shown: $("result").open }; $("result").close(); return r; },
  o => o.shown && o.size[0] > 700 && o.still !== "live");
await step("zoom, focus and exposure", async () => { zoomTo(2); for (let i = 0; i < 24 && hw.zoom < 1.9; i++) await wait(500); const z = hw.zoom; const r = $("view").getBoundingClientRect(); focusAt(r.left + r.width / 2, r.top + r.height / 3); await wait(800); zoomTo(1); for (let i = 0; i < 24 && hw.zoom > 1; i++) await wait(500); return { lensAt2: z, back: hw.zoom, knobs: hwKnobs().length }; }, o => o.back === 1 && o.lensAt2 > 1.9);
await step("video with sound", async () => {
  document.querySelector("#modes [data-mode=video]").click(); await wait(5000); setFps(60); st.vidRes = 720; applyFps(); await wait(4000);
  await record(false); await wait(3000); $("recPause").click(); await wait(1500); $("recPause").click(); await wait(3000); const fixed = rec.fixed; $("shutter").click();
  for (let i = 0; i < 40 && !$("result").open; i++) await wait(250);
  const text = new TextDecoder("latin1").decode(await out.arrayBuffer()), v = document.createElement("video"); v.src = URL.createObjectURL(out); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(Error("video won't play")); });
  const r = { type: out.type, bytes: out.size, seconds: +v.duration.toFixed(1), size: [v.videoWidth, v.videoHeight], fixed, sound: text.includes("mp4a"), pill: $("fpsPill").textContent }; $("result").close(); return r;
}, o => o.bytes > 5000 && o.seconds > 3 && o.seconds < 9 && o.sound && o.size[0] === o.fixed[0]);
await step("flip camera", async () => { document.querySelector("#modes [data-mode=photo]").click(); await wait(2500); const was = st.facing; $("flip").click(); await wait(6000); return { was, now: st.facing, live: nat.live, front: nat.info.front, rate: nat.rate }; }, o => o.was !== o.now && o.live);
await screen("front feed is visible on screen");
await step("background and return", async () => { suspendApp(); await wait(1500); const off = !nat.on; resumeApp(); await wait(6000); return { off, live: nat.live, rate: nat.rate }; }, o => o.off && o.live);
await screen("feed is visible after returning");
process.exit(bad ? 1 : 0);
