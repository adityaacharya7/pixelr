"use strict";
/* In-app updates for the Android app: when to look, what to show and what to do next. Fetching, checking and installing the APK is
   done by AppUpdaterPlugin.kt. On the web there is nothing to install, so none of this runs. Loaded after app.js. */
const updater = (() => {
  const P = nativeApp ? window.Capacitor?.Plugins?.AppUpdater : null, box = $("updBox"), DAY = 864e5;
  if (!P) return { ok: false, manual() { }, beta() { }, back: () => false };
  let info = null, state = "", looking = null, after = "", asked = false, run = 0, hopeless = false;
  const mb = n => (n / 1048576).toFixed(1);
  const saved = () => { try { return JSON.parse(localStorage.updLater || "{}"); } catch { return {}; } };

  const WRONG = {
    NETWORK: "The connection was lost. Check your internet and try again.",
    TIMEOUT: "That took too long. Check your internet and try again.",
    SERVER: "The update isn't available right now. Try again in a few minutes.",
    MANIFEST: "The update information couldn't be read. Try again later.",
    SPACE: "There isn't enough free space on your phone. Free some up and try again.",
    HASH: "The download was damaged, so it was deleted. Try again.",
    SIZE: "The download wasn't what we expected, so it was deleted.",
    UNTRUSTED: "The download came from an unexpected place, so it was stopped.",
    INVALID: "Android couldn't read the update. Try again.",
    PACKAGE: "That file isn't Pixelr, so it was deleted.",
    VERSION: "That file isn't the version we expected, so it was deleted. Try again later.",
    SIGNATURE: "This copy of Pixelr was signed differently, so it can't be updated in place. Save your pix to your phone before you remove it, then install Pixelr from the Releases page.",
    INCOMPATIBLE: "This update doesn't work on your phone.",
    BLOCKED: "Your phone blocked the install. Check its security settings and try again.",
    BUSY: "An update is already on its way.",
    SETTINGS: "That settings page didn't open. Look for \"Install unknown apps\" in your phone's settings.",
    CANCELLED: "The update wasn't installed. You can try again whenever you like."
  };
  const wrong = e => WRONG[e?.code] || "The update couldn't be installed. Try again.";

  /* ---------- the dialog ---------- */
  function notes(text) {
    $("updNotes").replaceChildren(...text.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
      const li = document.createElement("li"), m = l.match(/^([^:]{2,60}:)\s+(.*)$/);
      if (m) { const b = document.createElement("b"); b.textContent = m[1] + " "; li.append(b, m[2]); } else li.textContent = l;
      return li; }));
  }
  function bar(done, total) {
    const p = total > 0 ? Math.min(100, Math.floor(done / total * 100)) : 0;
    $("updBar").style.setProperty("--pct", p + "%"); $("updBar").setAttribute("aria-valuenow", p); $("updPct").textContent = p + "%"; $("updMb").textContent = total > 0 ? `${mb(done)} of ${mb(total)} MB` : `${mb(done)} MB`;
  }
  // next: what the big button does. no: the quiet button, left out where a required update leaves no choice
  const VIEW = {
    offer: () => ({ say: info.beta ? "This is a test version, so expect some rough edges. Your pix and settings stay, and the next full release replaces it." : info.mandatory ? "This update is needed to keep using Pixelr." : "Your pix and settings stay where they are.", next: ["Update now", begin], no: ["Later", later] }),
    permission: () => ({ say: "Android needs your OK before Pixelr can install its own updates. Turn on \"Allow from this source\", then come back here.", next: ["Open settings", settings], no: ["Not now", later] }),
    downloading: () => ({ say: "Downloading…", bar: true, no: ["Cancel", stop], always: true }),
    checking: () => ({ say: "Checking the download…", bar: true }),
    installing: () => ({ say: "Getting Android ready…" }),
    confirm: () => ({ say: "Android is asking you to confirm. Pixelr closes while it updates; open it again when it's done.", next: ["Show it again", again], no: ["Cancel", stop], always: true }),
    done: () => ({ say: "Updated. Close Pixelr and open it again." }),
    // where trying again can't help, even a required update has to let people in: their pix are in here
    error: () => ({ say: after, bad: true, next: hopeless ? ["Releases page", () => openExternal(REPO_RELEASES_PAGE)] : ["Try again", begin], no: [hopeless ? "Not now" : "Later", later], always: hopeless })
  };
  function show(name) {
    state = name; const v = VIEW[name](), no = v.no && (v.always || !info.mandatory) ? v.no : null;
    box.dataset.state = name; $("updNew").textContent = `v${info.version}`; $("updOld").textContent = `You have v${info.installedVersion}`;
    $("updSay").textContent = v.say; $("updSay").classList.toggle("bad", !!v.bad); $("updProg").hidden = !v.bar; $("updNotesBox").hidden = !!v.bar || !info.notes || name !== "offer";
    const set = (b, a) => { b.hidden = !a; if (a) { b.textContent = a[0]; b.onclick = () => { sfx.click(); a[1](); }; } }; set($("updGo"), v.next); set($("updNo"), no);
    if (!box.open) { box.showModal(); syncVolumeShutter(); }
  }
  function open(i) { info = i; asked = true; notes(i.notes || ""); bar(0, i.size); show("offer"); }
  function shut() { state = ""; if (box.open) box.close(); syncVolumeShutter(); wakeTick(); dirty = true; }
  function later() { if (info.beta) { P.cancel().catch(() => { }); say("The beta is here whenever you want it."); return shut(); } try { localStorage.updLater = JSON.stringify({ code: info.versionCode, at: Date.now() }); } catch { } P.cancel().catch(() => { }); say(`v${info.version} is ready when you are.`); shut(); }
  box.addEventListener("cancel", e => { e.preventDefault(); back(); });
  // true when Back was used up here; a required update lets it through, which leaves the app
  function back() {
    if (!box.open) return false;
    if (state === "downloading" || state === "confirm") { stop(); return true; }
    if (state === "checking" || state === "installing") return true;
    if (info.mandatory && !(state === "error" && hopeless)) return false; later(); return true;
  }

  /* ---------- updating ---------- */
  function failed(e) { console.warn(e); after = wrong(e); hopeless = ["SIGNATURE", "INCOMPATIBLE"].includes(e?.code); show("error"); }
  async function begin() {
    const mine = ++run;
    try {
      if (!(await P.canInstall()).allowed) { if (mine === run) show("permission"); return; }
      if (mine !== run) return;
      bar(0, info.size); show("downloading");
      // the release may have moved on since the dialog opened
      const now = await P.check({ beta: !!info.beta }); if (mine !== run) return;
      if (!now.newer) { say("You're up to date."); return shut(); }
      if (now.version !== info.version) notes(now.notes || ""); info = now; show("downloading");
      await P.download(); if (mine !== run) return;
      show("installing"); await P.install();
    } catch (e) {
      if (mine !== run) return; // stopped on purpose
      if (e.code === "PERMISSION") show("permission"); else failed(e);
    }
  }
  async function stop() { run++; try { await P.cancel(); } catch (e) { console.warn(e); } if (box.open) { bar(0, info.size); show("offer"); } }
  async function settings() { try { await P.openInstallSettings(); } catch (e) { failed(e); } }
  async function again() { try { await P.confirm(); } catch { after = WRONG.CANCELLED; show("error"); } }
  P.addListener("progress", m => { if (state !== "downloading") return; bar(m.done, m.total); if (m.total > 0 && m.done >= m.total) show("checking"); });
  P.addListener("install", m => {
    if (!box.open || state !== "installing" && state !== "confirm") return;
    if (m.state === "confirm") show("confirm"); else if (m.state === "success") show("done"); else { run++; failed({ code: m.state === "cancelled" ? "CANCELLED" : m.code }); }
  });
  // back from the settings page: carry on if it was allowed, otherwise leave the explanation up
  addEventListener("pixelr:resume", async () => { if (state !== "permission") return; try { if ((await P.canInstall()).allowed && state === "permission") begin(); } catch (e) { console.warn(e); } });

  /* ---------- looking for one ---------- */
  const look = () => looking ??= P.check().finally(() => { looking = null; });
  const say = t => { $("updStatus").textContent = t; };
  // never over a shot, a recording or something that is already open
  const free = i => !document.hidden && !rec && !snapping && !counting && !st.trail && !box.open && (i.mandatory || (!anyDialogOpen() && st.screen === "camera" && performance.now() - touched > 1500));
  async function launch() {
    if (asked) return; let i; try { i = await look(); } catch (e) { return console.warn("update check", e.code || e); }
    if (!i.newer || i.debug || asked) return;
    say(`v${i.version} is available.`); const s = saved();
    if (!i.mandatory && s.code === i.versionCode && Date.now() - s.at < DAY) return;
    const t = setInterval(() => { if (asked) return clearInterval(t); if (free(i)) { clearInterval(t); open(i); } }, 700);
  }
  async function manual() {
    const b = $("updCheck"); b.disabled = true; b.textContent = "Checking…"; say("Looking for a newer version…");
    try { const i = await look(); if (i.newer) { say(`v${i.version} is available.`); open(i); } else say(`You're up to date (v${i.installedVersion}).`); }
    catch (e) { console.warn(e); say(["NETWORK", "TIMEOUT"].includes(e.code) ? "Couldn't check. Look at your internet connection and try again." : "Couldn't check for updates right now. Try again later."); }
    finally { b.disabled = false; b.textContent = "Check updates"; }
  }
  // only ever looked for when this button is tapped, so nobody is offered a test version unasked
  async function beta() {
    const b = $("updBeta"); b.disabled = true; b.textContent = "Checking…"; say("Looking for a beta…");
    try { const i = await P.check({ beta: true }); if (i.newer) { say(`Beta v${i.version} is available.`); open(i); } else say(betaOf(i.installedVersion) ? `You have the newest beta (v${i.installedVersion}).` : "There's no beta newer than your version right now."); }
    catch (e) { console.warn(e); say(["NETWORK", "TIMEOUT"].includes(e.code) ? "Couldn't check. Look at your internet connection and try again." : "There's no beta right now."); }
    finally { b.disabled = false; b.textContent = "Try the beta"; }
  }
  const betaOf = v => /-beta\./.test(v || "");
  $("updBeta").hidden = false; $("updBeta").onclick = () => { sfx.click(); beta(); };
  say("Pixelr looks for updates when it opens."); setTimeout(launch, 3500);
  return { ok: true, manual, beta, back };
})();
