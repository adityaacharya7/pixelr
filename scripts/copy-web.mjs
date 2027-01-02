import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "www");

const files = [
  "index.html",
  "terms.html",
  "privacy.html",
  "style.css",
  "effects.js",
  "looks.js",
  "films.js",
  "prints.js",
  "packs.js",
  "build-info.js",
  "sfx.js",
  "native.js",
  "app.js",
  "mp4.js",
  "gallery.js",
  "presets.js",
  "extras.js",
  "astro.js",
  "updater.js",
  "layout.js",
  "crop.js",
  "recreate.js",
  "poses.js",
  "poselab.js",
  "wheel.js",
  "viewer.js",
  "videokit.js",
  "clip.js",
  "editor.js",
  "gifmaker.js",
  "mediabunny.js",
  "camera.js",
  "stamp.js",
  "sw.js",
  "manifest.webmanifest",
  "pixelr-180.png",
  "pixelr-192.png",
  "pixelr-512.png"
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const f of files) {
  fs.copyFileSync(path.join(root, f), path.join(out, f));
}

fs.cpSync(path.join(root, "fonts"), path.join(out, "fonts"), { recursive: true });
console.log(`Copied ${files.length} files + fonts/ into www/`);
