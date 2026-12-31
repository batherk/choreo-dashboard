/* Installed as an app, the site saves itself and the music on the phone. In a browser tab it needs a connection. */
(() => {
  const worker = navigator.serviceWorker;
  const installed = navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  if (!worker || !(installed || worker.controller)) return;

  const say = text => { const p = document.getElementById("offline"); if (p) p.textContent = text; };
  let used = false;
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => { used = true; }, true);

  /* a new version loads the page again: only before you have touched it or while it is out of sight, and never while it plays */
  function update(reg) {
    const isPlaying = typeof playing !== "undefined" && playing;
    if (reg.waiting && worker.controller && !isPlaying && (!used || document.hidden)) reg.waiting.postMessage("take over");
  }
  let had = !!worker.controller;
  worker.addEventListener("controllerchange", () => { if (had) location.reload(); had = true; });

  function follow(reg) {
    const next = reg.installing;
    say(reg.active || reg.waiting ? "Saved on this device: works without a connection." : "Saving for use without a connection…");
    if (!next || next.followed) return;
    next.followed = true;
    next.addEventListener("statechange", () => {
      if (next.state === "redundant" && !reg.active) say("Not saved yet: open the app with a connection to try again.");
      else if (next.state !== "redundant") follow(reg);
      update(reg);
    });
  }
  async function save() {
    try {
      const reg = await worker.register("sw.js");
      reg.onupdatefound = () => follow(reg);
      follow(reg);
      update(reg);
      if (!reg.installing) await reg.update();
    } catch {
      if (!(await worker.getRegistration())?.active) say("Not saved yet: open the app with a connection to try again.");
    }
  }
  save();
  addEventListener("online", save);
  document.addEventListener("visibilitychange", async () => {
    if (!document.hidden) return save();
    const reg = await worker.getRegistration();
    if (reg) update(reg);
  });
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});  // ask the phone not to clear it when space runs low
})();
