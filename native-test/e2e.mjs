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
const run = async f => { const m = await send("Runtime.evaluate", { expression: `(${f})()`, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails) throw Error(m.result.exceptionDetails.exception?.description?.slice(0, 300) || m.result.exceptionDetails.text); return m.result.result.value; };
let bad = 0;
async function step(name, f, good) {
  let out, ok = false, timer; const from = errors.length;
  try { out = await Promise.race([run(f), new Promise((_, no) => timer = setTimeout(() => no(Error("timed out")), 240000))]); ok = good(out); } catch (e) { out = e.message; }
  clearTimeout(timer); const errs = [...new Set(errors.slice(from))]; if (errs.length) ok = false; if (!ok) bad++;
  console.log(`::${ok ? "notice" : "error"} title=${name}::${(JSON.stringify(out) + (errs.length ? " ERRORS " + errs.slice(0, 4).join(" | ") : "")).slice(0, 1500)}`);
}
await step("opens natively", async () => {
  for (let i = 0; i < 80 && !nat.live; i++) await wait(500);
  document.querySelectorAll("dialog[open]").forEach(d => d.close()); dirty = true; await wait(4000);
  return { on: nat.on, live: nat.live, info: nat.info, rate: nat.rate, thumbs: document.querySelectorAll("#bar [data-td]").length };
}, o => o.on && o.live && o.rate?.drawn > 0);
// likeness: correlation between the native picture and the same look drawn by the web engine from the small live copy
await step("all looks match the web version", async () => {
  const low = []; let sum = 0, worst = 1; st.long = 240;
  const small = d => { const c = document.createElement("canvas"); c.width = d.width; c.height = d.height; const x = c.getContext("2d"); if (d instanceof ImageData) x.putImageData(d, 0, 0); else x.drawImage(d, 0, 0);
    const k = document.createElement("canvas"); k.width = k.height = 12; const y = k.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(c, 0, 0, 12, 12); return [...y.getImageData(0, 0, 12, 12).data].filter((_, i) => i % 4 < 3); };
  const like = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; } return ab / Math.sqrt(aa * bb || 1); };
  for (const f of ALL) { choose(f);
    const shot = await nat.photo(240, true); eng.upload(nat.proxy); const web = eng.render({ ...paintArgs({ long: 240 }), thumb: true });
    const r = like(small(shot), small(web)); sum += r; worst = Math.min(worst, r); if (r < .8) low.push(f.id + " " + r.toFixed(2)); }
  choose(FX[0]); return { looks: ALL.length, average: +(sum / ALL.length).toFixed(3), worst: +worst.toFixed(3), low };
}, o => o.looks > 100 && o.average > .9 && o.low.length < 8);
await step("photo", async () => { await photo(); await wait(1500); const b = await createImageBitmap(out); const r = { size: [b.width, b.height], bytes: out.size, name: out.name, still: nat.lastPhoto, shown: $("result").open }; $("result").close(); return r; },
  o => o.shown && o.size[0] > 700 && o.still !== "live");
await step("zoom, focus and exposure", async () => { zoomTo(2); await wait(1500); const z = hw.zoom; const r = $("view").getBoundingClientRect(); focusAt(r.left + r.width / 2, r.top + r.height / 3); await wait(800); zoomTo(1); await wait(1200); return { lensAt2: z, back: hw.zoom, knobs: hwKnobs().length }; }, o => o.back === 1);
await step("video with sound", async () => {
  document.querySelector("#modes [data-mode=video]").click(); await wait(5000); setFps(60); st.vidRes = 720; applyFps(); await wait(4000);
  await record(false); await wait(3000); $("recPause").click(); await wait(1500); $("recPause").click(); await wait(3000); const fixed = rec.fixed; $("shutter").click();
  for (let i = 0; i < 40 && !$("result").open; i++) await wait(250);
  const text = new TextDecoder("latin1").decode(await out.arrayBuffer()), v = document.createElement("video"); v.src = URL.createObjectURL(out); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(Error("video won't play")); });
  const r = { type: out.type, bytes: out.size, seconds: +v.duration.toFixed(1), size: [v.videoWidth, v.videoHeight], fixed, sound: text.includes("mp4a"), pill: $("fpsPill").textContent }; $("result").close(); return r;
}, o => o.bytes > 5000 && o.seconds > 3 && o.seconds < 9 && o.sound && o.size[0] === o.fixed[0]);
await step("flip camera", async () => { document.querySelector("#modes [data-mode=photo]").click(); await wait(2500); const was = st.facing; $("flip").click(); await wait(6000); return { was, now: st.facing, live: nat.live, front: nat.info.front, rate: nat.rate }; }, o => o.was !== o.now && o.live);
await step("background and return", async () => { suspendApp(); await wait(1500); const off = !nat.on; resumeApp(); await wait(6000); return { off, live: nat.live, rate: nat.rate }; }, o => o.off && o.live);
process.exit(bad ? 1 : 0);
