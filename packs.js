"use strict";
/* Loads block textures from the person's own Minecraft game file (.jar) or texture pack
   (.zip, .mcpack). Everything happens on the device; no game files ship with this app. */
const PACK_SKIP = /_bed_|^bed_|shulker|_door_|trapdoor|_shelf|command_block|structure|jigsaw|^test_|debug|repeater|comparator|sculk_|vault|spawner|crafter|dried_ghast|cauldron|hopper|brewing|anvil|item_frame|portal|_fence|lightning|daylight|campfire|chorus|copper_bulb|respawn|creaking|lectern|enchanting|beacon|_on$|observer|piston|dispenser|dropper|carpet|bee|glazed|destroy|_stage|dragon_egg|glass|_mers?$|_normal$|_n$|_s$|_e$/;
const PACK_TINT = [[/^(grass_block_top|grass_top)$/, [124, 189, 107]], [/^spruce_leaves$/, [97, 153, 97]], [/^birch_leaves$/, [128, 167, 85]], [/^(oak|jungle|acacia|dark_oak|mangrove)_leaves$/, [119, 171, 47]], [/^water_still$/, [63, 118, 228]]];

async function unzipList(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65558)).arrayBuffer()); let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error("not a zip");
  const n = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true), buf = await file.slice(at, at + n).arrayBuffer(), d = new DataView(buf), dec = new TextDecoder(), list = [];
  for (let p = 0; p + 46 <= d.byteLength && d.getUint32(p, true) === 0x02014b50;) { const nl = d.getUint16(p + 28, true); list.push({ name: dec.decode(new Uint8Array(buf, p + 46, nl)), method: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), real: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true) }); p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); }
  return list;
}
async function unzipOne(file, f) {
  const h = new DataView(await file.slice(f.at, f.at + 30).arrayBuffer()), s = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(s, s + f.size);
  return f.method === 0 ? raw : new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
}
/* returns a list of 16x16 RGBA tiles, or throws with .say set to a message for the person */
async function readPack(file) {
  const fail = m => Object.assign(Error(m), { say: m });
  if (!("DecompressionStream" in window)) throw fail("This browser is too old to open texture packs. Update it and try again.");
  let list; try { list = await unzipList(file); } catch { throw fail("That isn't a Minecraft texture pack. Choose a .zip, .mcpack or .jar file."); }
  const want = new Map(); for (const f of list) { const m = /(?:^|\/)textures\/blocks?\/([^/]+)\.png$/.exec(f.name); if (m && f.real < 4e6 && !PACK_SKIP.test(m[1]) && !want.has(m[1])) want.set(m[1], f); }
  if (!want.size) throw fail("No block textures found in that file. Choose a Minecraft texture pack or game file.");
  const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d", { willReadFrequently: true }), out = [], seen = new Set(), jobs = [...want];
  const one = async ([name, f]) => { let im; try { im = await createImageBitmap(new Blob([await unzipOne(file, f)], { type: "image/png" })); } catch { return; }
    const s = im.width; if (s < 8 || im.height < s || im.height % s) { im.close(); return; }
    // animated blocks are a tall strip: use the first frame
    x.clearRect(0, 0, 16, 16); x.imageSmoothingEnabled = s > 16; x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, s, s, 0, 0, 16, 16); im.close();
    const d = x.getImageData(0, 0, 16, 16).data, tint = PACK_TINT.find(t => t[0].test(name))?.[1], leaf = /leaves/.test(name); let clear = 0; for (let i = 3; i < 1024; i += 4) if (d[i] < 250) clear++;
    if (clear && !leaf && !tint) return;
    const grey = d.every((v, i) => i % 4 === 3 || Math.abs(v - d[i - i % 4]) < 9); let r = [0, 0, 0], k = 0;
    if (tint && grey) for (let i = 0; i < 1024; i++) if (i % 4 < 3) d[i] = d[i] * tint[i % 4] / 255;
    for (let i = 0; i < 1024; i += 4) if (d[i + 3] > 20) { k++; for (let j = 0; j < 3; j++) r[j] += d[i + j]; } if (!k) return;
    for (let i = 0; i < 1024; i += 4) { if (d[i + 3] <= 20) for (let j = 0; j < 3; j++) d[i + j] = r[j] / k * .45; d[i + 3] = 255; }
    const key = d.join(); if (!seen.has(key)) { seen.add(key); out.push(new Uint8ClampedArray(d)); } };
  for (let i = 0; i < jobs.length; i += 24) await Promise.all(jobs.slice(i, i + 24).map(one));
  if (out.length < 12) throw fail("That pack has too few block textures. Try a full texture pack or the game file.");
  return bestTiles(out);
}
const tileStats = d => { const a = [0, 0, 0]; let v = 0; for (let i = 0; i < 1024; i += 4) for (let j = 0; j < 3; j++) a[j] += d[i + j] / 256; for (let i = 0; i < 1024; i += 4) for (let j = 0; j < 3; j++) v += (d[i + j] - a[j]) ** 2 / 768; return [...a, v * .5]; };
// the graphics card index holds 256 tiles, so keep the ones that win the most colours
function bestTiles(all) { if (all.length <= 256) return all; const st = all.map(tileStats), n = new Uint32Array(all.length);
  for (let r = 6; r < 256; r += 12) for (let g = 6; g < 256; g += 12) for (let b = 6; b < 256; b += 12) n[nearestTile(st, r, g, b)]++;
  return all.map((t, i) => [n[i], t]).sort((a, b) => b[0] - a[0]).slice(0, 256).filter(t => t[0]).map(t => t[1]); }

/* remembered on this device only */
const packDB = () => new Promise((ok, no) => { const r = indexedDB.open("blockbooth", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function packStore(mode, fn) { const db = await packDB(); try { return await new Promise((ok, no) => { const t = db.transaction("kv", mode), r = fn(t.objectStore("kv")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } }
const savePack = p => packStore("readwrite", s => s.put(p, "pack")), loadPack = () => packStore("readonly", s => s.get("pack")), dropPack = () => packStore("readwrite", s => s.delete("pack"));
