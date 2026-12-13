"use strict";

/* Keeps a copy of the whole journal for the installed app, so it can be read without a
   connection. The browser does the offering and installing (manifest.webmanifest); this
   runs once that has happened. Someone just visiting the site downloads nothing extra.

   Two caches: "app" has the page itself, its scripts, styles, typeface and text, and
   "pages" the pictures. sw.js answers from them. Only this file writes to them. */

(() => {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;

  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const address = (path) => new URL(path, document.baseURI.split("#")[0]).href;

  // "no-store" is how sw.js knows to stay out of the way: what is saved must be what the
  // server has now, never a copy already saved or another size standing in for it.
  const download = (url) => fetch(url, { cache: "no-store", priority: "low" });

  async function store(cache, url) {
    const r = await download(url);
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    await cache.put(url, r.clone());
    return r;
  }

  // The files index.html names are saved before index.html itself, so the copy that
  // opens offline never asks for a script that isn't there.
  async function saveApp() {
    const cache = await caches.open("app");
    const keep = new Set([address("./"), address("journal.json")]);
    const need = async (url) => { keep.add(url); return (await cache.match(url, { ignoreVary: true })) ?? store(cache, url); };

    const index = await download(address("./"));
    if (!index.ok) throw new Error(`${index.status} for the page`);
    const doc = new DOMParser().parseFromString(await index.clone().text(), "text/html");
    for (const el of doc.querySelectorAll('script[src], link[rel="stylesheet"]')) {
      const url = address(el.getAttribute("src") ?? el.getAttribute("href"));
      if (url.startsWith(address("./"))) { await need(url); continue; }
      // The typeface: the stylesheet, and the font files it names. Nice to have.
      try { for (const [, font] of (await (await need(url)).text()).matchAll(/url\((https:[^)]+)\)/g)) await need(font); } catch { /* another time */ }
    }
    await cache.put(address("./"), index);
    const journal = await (await store(cache, address("journal.json"))).json();
    for (const { url } of await cache.keys()) if (!keep.has(url)) await cache.delete(url);
    return journal;
  }

  // Small copies first: they are quick, and make the whole journal readable. A computer
  // or tablet then gets every size (97 MB), the magnifier's included; a phone gets the
  // one that suits it (27 MB).
  async function savePages(J) {
    const phone = Math.min(screen.width, screen.height) < 600;
    const [small, ...sharp] = J.heights;
    const sizes = [small, ...(phone ? sharp.filter((h) => h <= 1600).slice(-1) : sharp.reverse())];
    const want = sizes.flatMap((h) => J.pages.map((p) => address(`img/${h}/${p.id}.webp?v=${p.v}`)));

    const cache = await caches.open("pages");
    const have = new Set((await cache.keys()).map((r) => r.url));
    const queue = want.filter((url) => !have.has(url));
    let complete = true;
    const worker = async () => {
      while (queue.length) {
        const url = queue.shift();
        try {
          const r = await download(url);
          if (r.ok) await cache.put(url, r); else complete = false;
        } catch (e) {
          queue.length = 0; // no connection, or no room: stop here, and carry on another time
          throw e;
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (!complete) return false;
    // Pictures since replaced go last, so until the new ones are in there is something to show.
    const wanted = new Set(want);
    for (const url of have) if (!wanted.has(url)) await cache.delete(url);
    return true;
  }

  let saving = false, saved = false, wait = 5000;
  async function save() {
    if (saving || saved) return;
    saving = true;
    try {
      await navigator.serviceWorker.register("sw.js");
      navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it when space runs low
      saved = await savePages(await saveApp());
    } catch { /* the connection dropped, or there is no room */ }
    saving = false;
    // Pick up where it left off in a while, then less and less often; or sooner, when the
    // connection or the reader comes back (below), or next time the app is opened.
    if (!saved) setTimeout(save, (wait *= 2));
  }

  function start() {
    save();
    addEventListener("online", save);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) save(); });
  }

  // Opened as an app; or installed just now, from this tab.
  if (installed) { if (document.readyState === "complete") start(); else addEventListener("load", start); }
  else addEventListener("appinstalled", start, { once: true });
})();
