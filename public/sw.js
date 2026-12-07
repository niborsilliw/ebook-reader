// Nancy's service worker: keeps the library, the books opened on this
// device and the app itself, so reading carries on without a connection
// (on a plane, underground) and survives a refresh while offline.
//
// - Pages (/library, /read/<id>): from the network when it answers within a
//   few seconds, else the copy kept from last time.
// - The app's own files (/_next/static, fonts, icons): kept on first use.
//   Their names change with every deploy, so a kept copy is never stale.
// - Book files and covers (Supabase Storage signed URLs): kept on first use,
//   by path. The signature in the query changes on every page load; the file
//   behind it doesn't.
//
// The companion, notes and sync still need a connection; they fail as they
// would without this file. Signing out clears everything kept here.

const VERSION = "v1";
const PAGES = `nancy-pages-${VERSION}`;
const STATIC = `nancy-static-${VERSION}`;
const BOOKS = `nancy-books-${VERSION}`;
const KEEP = [PAGES, STATIC, BOOKS];
const NETWORK_WAIT_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("nancy-") && !KEEP.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

const isPage = (url) => url.origin === self.location.origin && (url.pathname === "/library" || url.pathname.startsWith("/read/"));
const isStatic = (url) =>
  url.origin === self.location.origin &&
  (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || /^\/(icon-\d+\.png|apple-icon\.png|favicon\.ico|manifest\.webmanifest)$/.test(url.pathname));
const isStoredFile = (url) => url.pathname.includes("/storage/v1/object/sign/");
const pageKey = (url) => url.origin + url.pathname;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    if (isPage(url)) event.respondWith(page(request, url));
    return;
  }
  // Client-side navigations fetch the page as React data (RSC); offline they
  // fail and Next falls back to a full navigation, which lands above.
  if (request.headers.get("RSC")) return;
  if (isStatic(url)) event.respondWith(keptFirst(STATIC, request, request.url));
  else if (isStoredFile(url)) event.respondWith(keptFirst(BOOKS, request, url.origin + url.pathname));
});

async function page(request, url) {
  const cache = await caches.open(PAGES);
  const network = fetch(request).then(async (res) => {
    await remember(cache, pageKey(url), res);
    return res;
  });
  const waited = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_WAIT_MS));
  try {
    const first = await Promise.race([network, waited]);
    if (first) return first;
  } catch {
    // offline: fall through to the kept copy
  }
  const kept = await cache.match(pageKey(url));
  if (kept) return kept;
  try {
    return await network; // slow, but nothing kept: keep waiting
  } catch {
    return offlinePage(url);
  }
}

// Only a real page for a signed-in reader: a redirect means signed out.
async function remember(cache, key, res) {
  if (res.ok && !res.redirected && res.type === "basic") await cache.put(key, res.clone());
}

async function keptFirst(name, request, key) {
  const cache = await caches.open(name);
  const kept = await cache.match(key);
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok) await cache.put(key, res.clone());
  return res;
}

// The reader asks for each page it shows to be kept, because pages reached by
// tapping a link arrive as React data, never as a page this worker sees.
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (msg?.type === "keep-page") {
    const url = new URL(msg.url, self.location.origin);
    if (!isPage(url)) return;
    event.waitUntil(
      (async () => {
        try {
          await remember(await caches.open(PAGES), pageKey(url), await fetch(url.href, { credentials: "same-origin" }));
        } catch {
          // offline: keep what we have
        }
      })(),
    );
  } else if (msg?.type === "forget-all") {
    event.waitUntil(Promise.all(KEEP.map((name) => caches.delete(name))));
  }
});

function offlinePage(url) {
  const book = url.pathname.startsWith("/read/");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nancy</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;font-family:Georgia,serif;color:#1f1d1a;background:#fff;text-align:center;padding:2rem}p{max-width:22rem;line-height:1.5}a{color:inherit}</style></head>
<body><main><p id="m"></p><p><a href="/library" id="l"></a></p></main><script>
var w={en:[${JSON.stringify(book ? "This book hasn’t been opened on this device yet, so it can’t be read offline." : "You’re offline, and Nancy hasn’t been opened on this device yet.")},"Library"],
es:[${JSON.stringify(book ? "Este libro aún no se ha abierto en este dispositivo, así que no se puede leer sin conexión." : "No hay conexión y Nancy aún no se ha abierto en este dispositivo.")},"Biblioteca"],
ca:[${JSON.stringify(book ? "Aquest llibre encara no s’ha obert en aquest dispositiu, així que no es pot llegir sense connexió." : "No hi ha connexió i la Nancy encara no s’ha obert en aquest dispositiu.")},"Biblioteca"]};
var t=w[(navigator.language||"en").slice(0,2)]||w.en;document.getElementById("m").textContent=t[0];document.getElementById("l").textContent=t[1];
</script></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
