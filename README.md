# Pixelr

A retro **matte black pocket camera** as a web app and standalone offline Android APK. Snap photos, shoot 4-frame photo booth strips, record video, apply 160+ live WebGL2 filters, and save or share with instant print frames.

- **Live Web / PWA:** [blockbooth.vercel.app](https://blockbooth.vercel.app)
- **Android APK (Direct Download):** [Latest Release](https://github.com/adityaacharya7/pixelr/releases/latest)

---

## Features

- **160+ Live WebGL2 Looks:** Digicam, Film, Movies, Nostalgia, Aesthetic, Modes, Retro, Minecraft Blocks (including custom `.zip` / `.mcpack` / `.jar` texture packs), Letters, and Print.
- **Search & My Presets:** Find a filter by name, color or mood, and save a filter with your own settings in the `Mine` group.
- **In-App Updates (Android):** Finds, downloads, checks and installs new versions without a browser. See [docs/UPDATES.md](docs/UPDATES.md).
- **Lens Filters:** `Fisheye` bends the picture inside a round glass, and `Miniature world` (tilt-shift) makes real places look like tiny models. `Star lights` and `Heart lights` turn every small light into a star or a heart, and `Dreamy glow` is a soft mist lens.
- **Color Wheel:** Recolor 16 of the filters, such as a pink terminal or blue night vision.
- **Movable Buttons:** Drag the camera buttons anywhere on a grid, with a reset.
- **Astro Mode:** Timed long exposures (10 s to 10 min) with focus at infinity, manual ISO and shutter where available, frame stacking, star trails and a red screen. On Android it follows the turning sky, so stars stay sharp for minutes, and removes hot pixels.
- **Double Exposure, Light Trails & Flare:** Blend two pix, paint with moving lights, and add anamorphic streaks.
- **Movable Date Stamp:** Drag it anywhere on the picture, or pick one of nine places. Choose its color, size, format and day, turn it sideways, and show it on filters that have one, on every pix, or never.
- **Frame Colors:** 16 colors and patterns, your own color, or a new one for every pix. Used by the print filters, `Polaroid`, `35mm` and Booth strips.
- **Filter Sheet:** Every filter with a live picture, search, groups and favorites.
- **Camera-like UI:** Matte black body, rounded viewfinder, amber accents, round shutter, seven-segment date readout and camera sounds.
- **Accessibility:** Large touch targets, labels for screen readers, keyboard control, reduced motion, and a High contrast switch.
- **Telephoto Zoom:** Up to 30× on phones with a telephoto, including Android phones that list it as a separate camera.
- **6 Camera Modes:** `Pix` and `Video` up front, the rest under `More`. `Pix`, `Booth` (4-shot vertical photo booth strip), `Video` (with pause/resume, instant stop, and pix while recording), `Pro` (live histogram + hardware/software controls), and `Astro`.
- **Recreate:** Pose like a famous meme or your own picture with it over, beside or above the live camera, then save both side by side. Multi-panel memes are shot one pose at a time.
- **Pose Lab:** 150 solo pose outlines (street, squat and floor, sitting, mirror, close-up, motion) over the live camera. Move, resize, turn, flip and recolor the outline, shoot, then compare. Works offline.
- **Timeline:** Put several videos and pix together: trim, split, reorder, copy, mute, change speed, fill or fit, pick a shape, undo and redo, and add a song. Up to one minute at up to 1080p, made on the device.
- **Clip:** Cut a part out of any video in your pix and keep it as a video, a looping GIF or a boomerang. Add music from an audio file or from the sound of another video, choose the part, and set both volumes. Runs on the device, using [Mediabunny](https://github.com/Vanilagy/mediabunny) 1.66.8 (MPL 2.0, unmodified, `mediabunny.js`).
- **Turn, Straighten & Crop:** Quarter turns, flip, a straighten slider and a draggable frame for any opened pix, always from the original.
- **Instant Print Frames & Watermark:** Export photos with no frame, `Caption`, `Polaroid`, or `35mm` film sprocket frames featuring `PIXELR`, the filter used, your name, optional GPS/manual location, and capture timestamp.
- **Everyday Ergonomics:** `MENU` quick popover, multi-step timer (`3s / 5s / 10s / 15s / 30s`), front-camera Screen Flash, `★ Favs` tab, Random look (`🎲`), double-tap to flip camera, and tap-to-focus vertical exposure drag.
- **Standalone Offline Android APK (Capacitor):**
  - 100% offline-ready out of the box (all code, fonts, icons, shaders, and SFX bundled inside the APK).
  - Saves photos and videos straight to your Android Gallery under the **`Pixelr`** album (chunked streaming for large videos).
  - Native Android Share Sheet, Volume-button shutter, tactile haptics, and Back-gesture handling.

---

## Install on Android

1. Open **[Releases](https://github.com/adityaacharya7/pixelr/releases/latest)** on your Android phone.
2. Tap **`pixelr.apk`** to download.
3. Open the downloaded file to install *(allow "Install unknown apps" if prompted)*.

Or install as a **PWA** on Android or iOS by opening [blockbooth.vercel.app](https://blockbooth.vercel.app) and choosing **Add to Home Screen**.

---

## Local Development

Pure vanilla HTML/CSS/JS — no build step required for the web app:

```bash
# Serve locally (e.g. with Node or any static server)
npx serve .
```

### Android (Capacitor)

```bash
npm install
npm run cap:sync
```

Pushing to `main` automatically deploys the web/PWA to Vercel and builds/publishes a fresh `pixelr.apk` to **GitHub Releases** via `.github/workflows/android-apk.yml`.
