/* Serves the app from the phone. `publish` fills in FILES, so every change to the site is a new worker with its own set of files. */
const FILES = {
  "app.js": "f8044c299bfc4fe0",
  "el-mulato-3.html": "a2ad17b6f42f7a3a",
  "el-mulato-4.html": "c6bd9ccd6359f31e",
  "el-mulato.html": "424c32cd3b69e95f",
  "icon-180.png": "bbc30979511feff7",
  "icon-192.png": "bf8031d0c9a35914",
  "icon-512.png": "47c0a8f97aa2db4a",
  "index.html": "f018779f8850c6e8",
  "manifest.webmanifest": "11cdd3b6dc7acc16",
  "music/el-mulato.m4a": "dabb676b90b000a7"
};  // path: hash of its content
const CACHE = "choreos";
const keyOf = path => `${path}?v=${FILES[path]}`;

/* a file is only kept if it is the one this version was published with, so the song and the counts always belong together */
async function save(cache, path) {
  if (await cache.match(keyOf(path))) return;  // unchanged, or saved before a download broke off
  const got = await fetch(keyOf(path), { cache: "no-store" });
  const digest = await crypto.subtle.digest("SHA-256", await got.clone().arrayBuffer());
  const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  if (!got.ok || !hash.startsWith(FILES[path])) throw new Error(`${path} is not the published one yet`);
  await cache.put(keyOf(path), got);
}

/* the version in use keeps its files until this one takes over */
self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  for (const path of Object.keys(FILES)) await save(cache, path);
})()));
self.addEventListener("activate", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), keep = new Set(Object.keys(FILES).map(path => new URL(keyOf(path), self.location).href));
  for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request);
})()));
self.addEventListener("message", e => { if (e.data === "take over") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), scope = new URL("./", self.location);
  if (e.request.method !== "GET" || !url.href.startsWith(scope.href)) return;
  const path = decodeURIComponent(url.pathname.slice(scope.pathname.length)) || "index.html", v = url.searchParams.get("v");
  if (Object.hasOwn(FILES, path) && (!v || v === FILES[path])) e.respondWith(answer(e.request, path));
});

async function answer(request, path) {
  const saved = await (await caches.open(CACHE)).match(keyOf(path));
  if (!saved) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") || "");
  if (!range) return saved;
  /* Safari only plays a song, and jumps in it, if it gets just the part it asks for */
  const all = await saved.blob(), start = +range[1], end = Math.min(range[2] ? +range[2] : Infinity, all.size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${all.size}` } });
  const type = saved.headers.get("Content-Type") || "";
  return new Response(all.slice(start, end + 1, type), {
    status: 206,
    headers: { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${all.size}`, "Accept-Ranges": "bytes" },
  });
}
