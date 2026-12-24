// Writes the web app's own Y2K shader and settings into the test app, so both draw the same look.
// Run from the repo root: node native-test/export-look.mjs
import fs from "node:fs"; import vm from "node:vm";
const js = ["effects.js", "looks.js", "films.js", "packs.js"].map(f => fs.readFileSync(f, "utf8")).join("\n") + "\n;OUT={fx:ALL.find(f=>f.id==='d_y2k'),src:Engine.prototype.fxSource};HEAD=GLSL_HEAD;";
const c = vm.createContext({ console, OUT: null, HEAD: "", window: {}, document: { createElement: () => ({ getContext: () => null }) }, Image: function () { }, fetch: () => new Promise(() => { }) });
vm.runInContext(js, c);
const dir = "native-test/app/src/main/assets/", { fx, src } = c.OUT;
fs.writeFileSync(dir + "y2k.frag", src(fx));
fs.writeFileSync(dir + "y2k.params", Array.from({ length: 32 }, (_, i) => fx.p[i] ?? 0).join(" ") + "\n");
console.log(fx.name, fx.p.length, "params");
