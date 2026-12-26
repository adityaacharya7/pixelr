"use strict";
/* Recreate mode: pick a meme, or any picture of your own, line yourself up with it, and get both side by side.
   Meme pictures come from the Memegen project, through the jsDelivr network, when the list is opened, and are then kept on this device. Your own picture never leaves it. Loaded after crop.js. */
const recreate = (() => {
  // the ones shown first: id at Memegen, name, and the part of the picture to pose as: left, top, width, height. Memes made of several panels are cut down to one pose
  const MEMES = [
    ["drake", "Drake: nope", [0, 0, 1, .5]], ["drake", "Drake: yep", [0, .5, 1, .5]], ["laughing-leo", "Laughing Leo"], ["disastergirl", "Disaster Girl"], ["db", "Distracted Boyfriend"], ["spiderman", "Spider-Men Pointing"],
    ["saltbae", "Salt Bae"], ["cheers", "Leo's Toast"], ["rollsafe", "Roll Safe"], ["success", "Success Kid"], ["harold", "Hide the Pain Harold"], ["pikachu", "Surprised Pikachu", [0, .415, 1, .585]],
    ["woman-cat", "Woman Yelling", [0, .23, .5, .77]], ["woman-cat", "Table Cat", [.5, .23, .5, .77]], ["leo", "Leo Strutting"], ["mordor", "One Does Not Simply"], ["kombucha", "Kombucha: eww", [0, .04, .5, .96]], ["kombucha", "Kombucha: hmm", [.5, .04, .5, .96]],
    ["facepalm", "Facepalm"], ["cinema", "Absolute Cinema"], ["khaby-lame", "Khaby Lame Shrug", [.505, .51, .475, .485]], ["trade", "Trade Offer"], ["aag", "Ancient Aliens Guy"], ["wonka", "Condescending Wonka"],
    ["michael-scott", "No God No"], ["fellow-kids", "Fellow Kids"], ["oag", "Overly Attached"], ["wddth", "We Don't Do That Here"], ["keanu", "Conspiracy Keanu"], ["interesting", "Most Interesting Man"],
    ["handshake", "Epic Handshake"], ["spongebob", "Mocking SpongeBob"], ["kermit", "Kermit Sipping Tea"], ["pigeon", "Is This a Pigeon?"], ["money", "Take My Money"], ["fwp", "First World Problems"],
    ["vince", "Vince Loses It", [.505, .685, .495, .315]], ["pablo", "Waiting Pablo", [0, 0, 1, .49]], ["sparta", "This Is Sparta"], ["captain", "I Am the Captain Now"], ["scientist", "Something of a Scientist"], ["officespace", "That Would Be Great"]
  ];
  // one fixed version of the project for these, so a picture never changes under its crop. Nearly all are jpg
  const REPO = "https://cdn.jsdelivr.net/gh/jacebrowning/memegen@", SITE = REPO + "c435ac45c7ea0f275b91f3a0863d73f86616109e/templates/", PNG = "_error astronaut because box chair cmm crazypills dragon drake drowning elmo exit feelsgood fine firsttry friends fry genie glasses grave headaches ive jim jw kombucha kramer ll made millers mouth nails ntot panik-kalm-panik pooh pool prop3 reveal right sb ski slap snek sohappy sohot stonks tdk wddth wishes".split(" "), STORE = "pixelr-memes", CELL = 1440, limit = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = $("rcPick"), done = $("rcDone"), over = $("rcOver"), pane = $("rcGhost"), on = () => st.mode === "recreate" && st.screen === "camera";
  let model = null, busy = 0, mine = null, side = true, line = "none"; // model: the chosen picture, a canvas. mine: the pix just taken, until it is kept or taken again
  let strength = 45; try { strength = limit(+localStorage.rcStrength || 45, 0, 100); } catch { }
  // how the picture is shown while posing: over the camera, beside it, or above it
  let view3 = "over"; try { if (["side", "stack"].includes(localStorage.rcView)) view3 = localStorage.rcView; } catch { } side = view3 !== "stack";
  let where = { x: 0, y: 0, k: 1, flip: false };

  /* ---------- pictures ---------- */
  // urls: where the picture is, fastest place first. That one is asked twice: it can stumble over a file nobody has wanted for a while
  async function fetchMeme(urls) {
    let store = null, last; try { store = await caches.open(STORE); for (const u of urls) { const hit = await store.match(u); if (hit) return await hit.blob(); } } catch { }
    for (const [i, u] of [urls[0], ...urls].entries()) try { if (i === 1) await wait(700); const r = await grab(u); if (!/^image\//.test(r.headers.get("content-type"))) throw Error("not a picture"); const keep = r.clone(), b = await r.blob(); store?.put(u, keep).catch(() => { }); return b; } catch (e) { last = e; if (!navigator.onLine || e.name === "AbortError") break; }
    throw last;
  }
  async function grab(u) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000);
    try { const r = await fetch(u, { signal: stop.signal, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw Error("meme " + r.status); return r; } finally { clearTimeout(t); } }

  /* ---------- every meme there is: the lists of Memegen and Imgflip, read when they are needed and kept for three days ---------- */
  const plain = t => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, " ").trim(), SKIP = ["fmr", "second"];
  const all = MEMES.map(([id, name, part]) => ({ id, name, cut: part, urls: [`${SITE}${id}/default.${PNG.includes(id) ? "png" : "jpg"}`], words: plain(name + " " + id) })); let listed = 0, listing = null;
  async function list(u, name) { let store = null, old = null; try { store = await caches.open(STORE); old = await store.match(u); if (old && Date.now() - (+localStorage[name] || 0) < 3 * 864e5) return await old.json(); } catch { }
    try { const r = await grab(u), keep = r.clone(), d = await r.json(); store?.put(u, keep).catch(() => { }); try { localStorage[name] = Date.now(); } catch { } return d; } catch (e) { if (old) return old.json(); throw e; } }
  function catalog() {
    if (listed === 2 || listing) return listing;
    // both lists have the most famous ones, under slightly different names
    const key = m => plain(m.name).split(" ").filter(w => !/^(a|an|the|at|of|to|is|x|i|and|in)$/.test(w)).join(""), same = (a, b) => a === b || Math.min(a.length, b.length) > 9 && (a.includes(b) || b.includes(a));
    const add = l => { const have = all.map(key); for (const m of l) { const k = key(m); if (!have.some(h => same(h, k))) { have.push(k); all.push(m); } } listed++; tiles(); find(); };
    const from = [list("https://api.memegen.link/templates/", "rcListA").then(d => add(d.filter(m => /^[\w-]+$/.test(m.id) && !SKIP.includes(m.id) && !MEMES.some(p => p[0] === m.id && !p[2])).map(m => ({ name: String(m.name), urls: [`${REPO}main/templates/${m.id}/default.${PNG.includes(m.id) ? "png" : "jpg"}`, ...(/^https:\/\/api\.memegen\.link\/images\/[\w-]+\.\w+$/.test(m.blank) ? [m.blank] : [])], words: plain([m.name, m.id, ...(m.keywords || [])].join(" ")) })))),
      list("https://api.imgflip.com/get_memes", "rcListB").then(d => add(d.data.memes.filter(m => !/9\/11/.test(m.name) && /^https:\/\/i\.imgflip\.com\/[\w.]+$/.test(m.url)).map(m => ({ name: String(m.name), urls: [m.url], words: plain(m.name) }))))];
    listed = 0; return listing = Promise.allSettled(from).then(r => { listing = null; for (const x of r) if (x.reason) console.warn(x.reason); find(); });
  }

  // cut: the wanted part. Very long shapes are trimmed, or there would be no room left to pose in
  async function toCanvas(blob, cut = [0, 0, 1, 1], most = CELL) {
    let im, u; try { im = await createImageBitmap(blob); } catch { im = new Image(); u = URL.createObjectURL(blob); im.src = u; try { await im.decode(); } catch (e) { URL.revokeObjectURL(u); throw e; } }
    let W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, x = cut[0] * W, y = cut[1] * H, w = cut[2] * W, h = cut[3] * H;
    if (w > h * 2) { x += (w - h * 2) / 2; w = h * 2; } else if (h > w * 2) { y += (h - w * 2) / 2; h = w * 2; }
    const k = Math.min(1, most / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const p = c.getContext("2d"); p.imageSmoothingQuality = "high"; p.drawImage(im, x, y, w, h, 0, 0, c.width, c.height); im.close?.(); if (u) URL.revokeObjectURL(u); return c;
  }

  /* ---------- choosing ---------- */
  // a small picture is drawn when it comes near and dropped again when it is far away, so a long list doesn't fill the memory
  const seen = new IntersectionObserver(l => { for (const e of l) { const b = e.target; b.near = e.isIntersecting; if (b.near) { if (!b.dataset.ok) face(b); } else if (b.dataset.ok) { delete b.dataset.ok; freeCanvas(b.firstChild); } } }, { root: pick, rootMargin: "500px" });
  async function face(b) { if (b.busy) return; b.busy = true; const m = all[b.dataset.n]; b.classList.remove("lost");
    try { const c = await toCanvas(await fetchMeme(m.urls), m.cut, 300); if (!b.near) freeCanvas(c); else { b.firstChild.replaceWith(c); b.dataset.ok = 1; } } catch (e) { console.warn(e); b.classList.add("lost"); $("rcSay").textContent = "Some memes didn't load. Check your internet, or use your own picture."; } finally { b.busy = false; } }
  function tiles() { const L = $("rcList"); for (let n = L.children.length; n < all.length; n++) { const b = document.createElement("button"), s = document.createElement("span"); b.type = "button"; b.dataset.n = n; s.textContent = all[n].name; b.append(document.createElement("canvas"), s); b.onclick = () => take(n, b); L.append(b); seen.observe(b); } }
  function find() { const text = $("rcFind").value.trim(), q = plain(text).split(" ").filter(Boolean); let n = 0; [...$("rcList").children].forEach((b, i) => { const w = " " + all[i].words, hit = q.every(x => w.includes(" " + x)) || q.length && w.replace(/ /g, "").includes(q.join("")); b.hidden = !hit; if (hit) n++; });
    $("rcCount").textContent = listing ? "Loading more memes…" : !text ? `${all.length} memes` : n ? `${n} found` : `Nothing found for “${text}”.`;
    const web = $("rcWeb"); web.hidden = !text || !!listing; web.textContent = `Search the web for “${text}”`; web.href = "https://www.google.com/search?udm=2&q=" + encodeURIComponent(text + " meme template"); $("rcWebNote").hidden = web.hidden; }
  $("rcFind").oninput = () => { find(); pick.scrollTop = 0; };
  $("rcForm").onsubmit = e => { e.preventDefault(); $("rcFind").blur(); };
  function open() {
    if (snapping || counting || rec) return; $("rcSay").textContent = ""; $("rcFind").value = ""; tiles(); for (const b of $("rcList").children) if (b.near && !b.dataset.ok) face(b);
    if (!pick.open) pick.showModal(); pick.scrollTop = 0; catalog(); find(); syncVolumeShutter();
  }
  async function take(n, b) { const turn = ++busy, m = all[n]; sfx.click(); b.classList.add("wait"); $("rcSay").textContent = "";
    try { const c = await toCanvas(await fetchMeme(m.urls), m.cut); if (turn !== busy || !pick.open) return freeCanvas(c); use(c, m.name); }
    catch (e) { console.warn(e); if (turn === busy) $("rcSay").textContent = "That meme couldn't be loaded. Check your internet, or use your own picture."; }
    finally { b.classList.remove("wait"); } }
  function use(c, name) { freeCanvas(model); model = c; model.title = name; where = { x: 0, y: 0, k: 1, flip: false }; moving(false);
    pane.width = c.width; pane.height = c.height; pane.getContext("2d").drawImage(c, 0, 0); const t = $("rcFace"), s = 88 / Math.min(c.width, c.height); t.width = t.height = 88; t.getContext("2d").drawImage(c, (88 - c.width * s) / 2, (88 - c.height * s) / 2, c.width * s, c.height * s);
    if (pick.open) pick.close(); sync(); toast("Copy the pose, then shoot.", 2600); }
  $("rcOwn").onclick = () => { sfx.click(); pickingFile = true; clearTimeout(pickTimer); $("rcFile").click(); };
  const back = () => { pickingFile = false; clearTimeout(pickTimer); if (!document.hidden) resumeApp(); };
  $("rcFile").addEventListener("cancel", back);
  $("rcFile").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; back(); if (!f) return; const turn = ++busy;
    try { const c = await toCanvas(f); if (turn !== busy || !pick.open) return freeCanvas(c); use(c, "your picture"); } catch (x) { console.warn(x); $("rcSay").textContent = "That file couldn't be opened. Try a JPG or PNG picture."; } };
  $("rcClose").onclick = () => { sfx.click(); pick.close(); };
  pick.addEventListener("close", () => { busy++; syncVolumeShutter(); dirty = true; if (!model && st.mode === "recreate") document.querySelector('#modes [data-mode="photo"]').click(); });

  /* ---------- the picture over the camera ---------- */
  function place() { if (view3 !== "over") { pane.style.transform = where.flip ? "scale(-1, 1)" : ""; pane.style.opacity = 1; return; } pane.style.transform = `translate(${where.x * 100}%, ${where.y * 100}%) scale(${where.k * (where.flip ? -1 : 1)}, ${where.k})`; pane.style.opacity = strength / 100; }
  function moving(v) { over.classList.toggle("move", v); $("rcMove").setAttribute("aria-pressed", v); hands.clear(); }
  function sync() {
    const live = on() && !!model; over.hidden = $("rcBox").hidden = !live; if (!live) moving(false); else { place(); $("rcLay").hidden = view3 !== "over"; for (const b of $("rcHow").children) b.setAttribute("aria-pressed", b.dataset.v === view3); const r = $("rcStrength"); r.value = strength; r.style.setProperty("--pct", strength + "%"); $("rcFlip").setAttribute("aria-pressed", where.flip); $("rcChange").setAttribute("aria-label", `Change the picture. Now: ${model.title}`); }
    fitKey = ""; levFresh = dirty = true; if (st.mode === "recreate" && st.screen === "camera" && !model && !pick.open) open();
  }
  $("rcStrength").oninput = e => { strength = +e.target.value; e.target.style.setProperty("--pct", strength + "%"); place(); sfx.dial(strength); try { localStorage.rcStrength = strength || 1; } catch { } };
  $("rcFlip").onclick = () => { if (snapping) return; sfx.click(); where.flip = !where.flip; sync(); };
  $("rcMove").onclick = () => { sfx.click(); const v = !over.classList.contains("move"); moving(v); toast(v ? "Drag the picture, or pinch to resize it. Double-tap puts it back." : "", 3200); };
  $("rcHow").onclick = e => { const b = e.target.closest("button"); if (!b || snapping || b.dataset.v === view3) return; sfx.tick(true); view3 = b.dataset.v; side = view3 !== "stack"; moving(false); try { localStorage.rcView = view3; } catch { } sync(); };
  $("rcChange").onclick = () => { sfx.click(); open(); };
  const hands = new Map(); let tapped = 0;
  const grip = () => { const l = [...hands.values()], n = l.length, x = l.reduce((a, p) => a + p.x, 0) / n, y = l.reduce((a, p) => a + p.y, 0) / n; return { x, y, d: n > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) || 1 : 0 }; };
  over.addEventListener("pointerdown", e => { e.stopPropagation(); if (e.isPrimary) hands.clear(); if (hands.size > 1) return; hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { over.setPointerCapture(e.pointerId); } catch { }
    if (e.isPrimary) { const now = performance.now(); if (now - tapped < 300) { where.x = where.y = 0; where.k = 1; place(); } tapped = now; } });
  over.addEventListener("pointermove", e => { if (!hands.has(e.pointerId)) return; const a = grip(); hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = grip(), r = over.getBoundingClientRect(); if (Math.hypot(b.x - a.x, b.y - a.y) > 2) tapped = 0;
    if (b.d) { const k = limit(where.k * b.d / a.d, .3, 4), f = k / where.k, X = (a.x - r.left) / r.width - .5, Y = (a.y - r.top) / r.height - .5; where.x = X + (where.x - X) * f; where.y = Y + (where.y - Y) * f; where.k = k; }
    where.x = limit(where.x + (b.x - a.x) / r.width, -1, 1); where.y = limit(where.y + (b.y - a.y) / r.height, -1, 1); place(); });
  for (const t of ["pointerup", "pointercancel"]) over.addEventListener(t, e => hands.delete(e.pointerId));
  over.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); where.k = limit(where.k * Math.exp(-e.deltaY * .0016), .3, 4); place(); }, { passive: false });

  /* ---------- the shot, and both pictures together ---------- */
  async function shoot() {
    if (snapping || !ready()) return; if (!model) return open(); snapping = true; const now = token;
    try { const c = await snapCanvas(CELL); if (now !== token || !on()) return freeCanvas(c); freeCanvas(mine); mine = c; mine.look = lookName(); moving(false); review(); }
    catch (e) { console.error(e); toast("That pix couldn't be taken. Try again.", 2400); } finally { snapping = false; }
  }
  // the meme is drawn exactly as it was posed for: flipped if it was, and in the shape of the pix
  function compose(c) {
    const long = CELL / Math.max(mine.width, mine.height), w = Math.round(mine.width * long), h = Math.round(mine.height * long), g = line === "none" ? 0 : Math.round(Math.min(w, h) * .025), x = c.getContext("2d");
    c.width = (side ? w * 2 + g : w) + g * 2; c.height = (side ? h : h * 2 + g) + g * 2; x.imageSmoothingQuality = "high"; x.fillStyle = line === "white" ? "#fff" : "#0d1014"; x.fillRect(0, 0, c.width, c.height);
    const k = Math.max(w / model.width, h / model.height), sw = w / k, sh = h / k; x.save(); x.translate(g, g); if (where.flip) { x.translate(w, 0); x.scale(-1, 1); }
    x.drawImage(model, (model.width - sw) / 2, (model.height - sh) / 2, sw, sh, 0, 0, w, h); x.restore(); x.drawImage(mine, side ? g * 2 + w : g, side ? g : g * 2 + h, w, h); return c;
  }
  function redraw() { compose($("rcView")); for (const b of $("rcSides").children) b.setAttribute("aria-pressed", (b.dataset.v === "side") === side); for (const b of $("rcLines").children) b.setAttribute("aria-pressed", b.dataset.v === line); }
  function review() { redraw(); if (!done.open) done.showModal(); syncVolumeShutter(); }
  $("rcSides").onclick = e => { const b = e.target.closest("button"); if (!b) return; sfx.tick(true); side = b.dataset.v === "side"; redraw(); };
  $("rcLines").onclick = e => { const b = e.target.closest("button"); if (!b) return; sfx.tick(true); line = b.dataset.v; redraw(); };
  $("rcAgain").onclick = () => { sfx.click(); done.close(); };
  $("rcKeep").onclick = () => { if (!mine) return; sfx.pop(); const c = compose(document.createElement("canvas")), look = mine.look; done.close(); savePix(jpeg(c), stamp() + "-recreate.jpg", true, look); };
  done.addEventListener("close", () => { freeCanvas(mine); mine = null; freeCanvas($("rcView")); syncVolumeShutter(); wakeTick(); dirty = true; });

  return { sync, shoot, open, split: () => on() && model && view3 !== "over" ? view3 : "", aspect: () => on() && model ? model.width / model.height : 0 };
})();
