# In-app updates (Android)

The Android app finds, downloads and installs its own updates. The website and the iPhone web app update themselves and don't use any of this.

## How it works

1. A few seconds after opening, the app reads `update.json` from the GitHub release tagged `latest`.
2. If `versionCode` is higher than the installed one, it shows the update dialog. It waits until nothing is being shot, recorded or edited. It asks once per session, and **Later** hides that version for 24 hours. **Settings > Check updates** always works.
3. **Update now** checks that Pixelr may install apps. If not, it explains why and offers a button to the right settings page.
4. The APK is downloaded to private storage and checked: SHA-256, package name, version and signing key.
5. Android asks the person to confirm, then installs over the existing app. Photos and settings stay.

| Part | File |
|---|---|
| When to ask, what to show | `updater.js`, `#updBox` in `index.html` and `style.css` |
| Capacitor plugin `AppUpdater` | `android/.../update/AppUpdaterPlugin.kt` |
| APK checks, `PackageInstaller`, `UpdateStatusReceiver` | `android/.../update/UpdateInstaller.kt` |
| Download, allowed addresses, manifest rules | `android/.../update/UpdateRules.kt` (tests in `UpdateRulesTest.kt`) |
| Writes the manifest | `scripts/make-update-manifest.mjs` |

The page never passes an address to the native side. The manifest address is fixed in `UpdateRules.kt`, and only this repository's release files are accepted. If the repository is renamed or moved, change `RELEASES` there **before** moving it: installed copies keep looking at the old address.

## The manifest

```json
{
  "version": "1.0.25",
  "versionCode": 25,
  "apkUrl": "https://github.com/adityaacharya7/pixelr/releases/download/latest/pixelr-1.0.25.apk",
  "sha256": "64 hexadecimal characters",
  "size": 4059314,
  "releaseNotes": "First thing: what it does\nSecond thing: what it does",
  "mandatory": false,
  "minVersionCode": 0
}
```

Each line of `releaseNotes` becomes one bullet; text before the first colon is bold.

## Making a release

Push to `main`. GitHub Actions builds and signs the APK, then uploads `pixelr.apk` (the link people already have), `pixelr-1.1.N.apk` and, last, `update.json`. The three newest numbered APKs are kept.

The version is set in `android-apk.yml`: build 30 is 1.1.0, build 31 is 1.1.1, and so on. Phones compare build numbers, not versions.

- **Release notes** are the `CHANGELOG` entry in `app.js` whose `build` equals the run number. Without one, a general note is used.
- **Required updates** are set in `update-policy.json`:
  - `minVersionCode: 25` makes the update required for everyone older than build 25. Prefer this one: it still works for people who skip a release.
  - `mandatory: true` makes it required for everyone. Remember to turn it off again.
- **Keep the signing key safe.** Android refuses an update signed with a different key. If the key is lost, everyone has to remove the app, which deletes their gallery. Without the `KEYSTORE_BASE64` secret, no in-app update is published.

To pull a bad release, delete `update.json` from the GitHub release: no new offers are made. Then push a fixed build. Android doesn't install older versions over newer ones.

## Testing

Automatic: `./gradlew testDebugUnitTest` in `android/` covers downloads, cancelling, timeouts, broken files, redirects and the address and manifest rules. The `native-camera` workflow runs it too.

On a phone. A build from the `native-camera` branch has the same version code and key as the current release, so it installs over it and sees the next release as an update.

1. **Update:** install the test build, take a photo, change a setting. Push to `main` and wait for the build. Reopen Pixelr, choose Update now and confirm. The new version should have the photo and the setting.
2. **Permission:** first turn off "Install unknown apps" for Pixelr in Android settings. The app should explain, open the page, and carry on when you come back.
3. **Say no:** choose Cancel on Android's screen. The app should offer Try again.
4. **Connection:** turn on airplane mode during the download. It should show an error, and Try again should work afterwards.
5. **Leftovers:** Downloads has no Pixelr file. For a debug build, `adb shell run-as com.pixelr.camera ls no_backup/updates` is empty after reopening the app.
6. **Fresh install:** remove Pixelr, install the newest APK. No update is offered.

`adb logcat -s PixelrUpdate` shows the reason for any failure.

## Android Studio

Nothing to set up by hand. Kotlin 1.9.25 is added in the Gradle files; let Android Studio sync when it asks. Debug builds aren't offered updates on launch, because they are signed with a different key.

## Limits

- Copies older than build 25 don't have the updater. They need one last update through the browser.
- Android always asks for confirmation and closes Pixelr while it updates. It can't reopen by itself.
- A required update can only be enforced once the app has reached `update.json`; offline, the app opens normally.
- An interrupted download starts again from the beginning.
