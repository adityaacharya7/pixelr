// Writes update.json, which tells installed copies of the Android app about a release.
// node scripts/make-update-manifest.mjs <apk> <version> <versionCode> <apkUrl> [out]
import fs from "node:fs";
import crypto from "node:crypto";

const [apk, version, code, apkUrl, out = "update.json"] = process.argv.slice(2);
const versionCode = Number(code);
if (!apk || !version || !apkUrl || !Number.isInteger(versionCode) || versionCode < 1) throw Error("usage: make-update-manifest.mjs <apk> <version> <versionCode> <apkUrl> [out]");

// the notes are the app's own What's New entry for this build; a beta shows the entry of the release it is leading up to
const app = fs.readFileSync("app.js", "utf8").replaceAll("\r\n", "\n"), from = app.indexOf("const CHANGELOG = ["), to = app.indexOf("\n];", from);
if (from < 0 || to < 0) throw Error("CHANGELOG not found in app.js");
const log = new Function(`return ${app.slice(from + "const CHANGELOG = ".length, to + 2)}`)();
const entry = /-beta\./.test(version) ? log[0] : log.find(r => r.build === versionCode);
if (!entry) console.warn(`::warning::no What's New entry for build ${versionCode}, so the update gets a general note`);
const releaseNotes = entry ? entry.items.map(([lead, body]) => `${lead} ${body}`).join("\n") : "Fixes and improvements.";

const policy = JSON.parse(fs.readFileSync("update-policy.json", "utf8")), bytes = fs.readFileSync(apk);
if (!Number.isInteger(policy.minVersionCode) || policy.minVersionCode > versionCode) throw Error("update-policy.json: minVersionCode must be a whole number no higher than this build");
const manifest = { version, versionCode, apkUrl, sha256: crypto.createHash("sha256").update(bytes).digest("hex"), size: bytes.length, releaseNotes, mandatory: policy.mandatory === true, minVersionCode: policy.minVersionCode };
fs.writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n");
console.log(manifest);
