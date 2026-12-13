"use strict";

/* Answers the installed app from the copies offline.js has saved, which is also where
   this is registered. It never saves anything itself. */

const SIZES = [600, 1200, 1600, 2400]; // as in tools/build_site.py
const PATIENCE = 3000; // how long a poor connection may hold up the app before the saved copy is used
let poorUntil = 0;     // it has just done so: don't wait again for the next file

const home = new URL("./", location).href;
const at = (path) => new URL(path, home).href;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || request.cache === "no-store") return; // offline.js, saving a copy
  const url = request.url.split("#")[0];
  const picture = url.startsWith(home) && url.slice(home.length).match(/^img\/(\d+)\/([^?]+)(\?.*)?$/);
  if (picture) e.respondWith(page(request, +picture[1], picture[2], picture[3] ?? ""));
  else if (url === home || url === at("index.html")) e.respondWith(newest(request, home));
  else if (url === at("journal.json")) e.respondWith(newest(request, url));
  else if (request.mode !== "navigate") e.respondWith(kept(request));
});

// The page and its text: the server's if it answers in time, so corrections show up
// straight away; otherwise the saved copy.
async function newest(request, url) {
  const saved = await caches.match(url, { ignoreVary: true });
  if (!saved) return fetch(request);
  if (Date.now() < poorUntil) return saved;
  return new Promise((answer) => {
    const timer = setTimeout(() => { poorUntil = Date.now() + 20000; answer(saved); }, PATIENCE);
    fetch(request).then((r) => answer(r.ok ? r : saved), () => answer(saved)).finally(() => clearTimeout(timer));
  });
}

// Scripts, styles and typeface: the address changes when the file does, so a saved copy
// is always right. With no connection, an older version beats none.
async function kept(request) {
  const saved = await caches.match(request, { ignoreVary: true });
  if (saved) return saved;
  try { return await fetch(request); } catch (e) {
    const older = await caches.match(request, { ignoreVary: true, ignoreSearch: true });
    if (older) return older;
    throw e;
  }
}

// A picture of a page: the size asked for or the next one up, else a smaller one that is
// still sharp (a phone keeps only 600 and 1600). Failing those the server, and with no
// connection whatever there is.
async function page(request, size, file, version) {
  const cache = await caches.open("pages");
  const find = (h, v, options) => cache.match(at(`img/${h}/${file}${v}`), { ignoreVary: true, ...options });
  const larger = SIZES.filter((h) => h >= size), smaller = SIZES.filter((h) => h < size).reverse();
  for (const h of [...larger, ...smaller.filter((h) => h > SIZES[0])]) {
    const saved = await find(h, version);
    if (saved) return saved;
  }
  try { return await fetch(request); } catch (e) {
    for (const h of [...larger, ...smaller]) {
      const saved = (await find(h, version)) ?? (await find(h, "", { ignoreSearch: true }));
      if (saved) return saved;
    }
    throw e;
  }
}
