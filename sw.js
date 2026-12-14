/* Carroll Lowcountry Table — offline cache for kitchen use on GitHub Pages */
const CACHE = "carroll-lowcountry-v95";
const SHELL = [
  "./",
  "./index.html",
  "./recipes.html",
  "./styles.css",
  "./fonts/cormorant-garamond-600-latin-ext.woff2",
  "./fonts/cormorant-garamond-600-latin.woff2",
  "./fonts/fraunces-500-latin-ext.woff2",
  "./fonts/fraunces-500-latin.woff2",
  "./fonts/pinyon-script-400-latin-ext.woff2",
  "./fonts/pinyon-script-400-latin.woff2",
  "./fonts/source-sans-3-400-latin-ext.woff2",
  "./fonts/source-sans-3-400-latin.woff2",
  "./recipe.js",
  "./made-log.js",
  "./site.js",
  "./meal-planner.html",
  "./meal-planner.js",
  "./calendar.html",
  "./meal-calendar.js",
  "./fridge-menu.html",
  "./fridge-menu.js",
  "./shopping-list.js",
  "./week-template.js",
  "./leftover-nights.js",
  "./what-can-i-make.html",
  "./have-finder.js",
  "./ingredients.json",
  "./search-index.json",
  "./recipe-meta.json",
  "./related.json",
  "./logo.webp",
  "./logo.jpg",
  "./logo-mark.webp",
  "./logo-mark.png",
  "./images/logo-crest-320.webp",
  "./images/logo-crest-640.webp",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./favicon.png",
  "./apple-touch-icon.png",
  "./icon.svg",
  "./manifest.webmanifest",
  "./copyright.html",
  "./help.html",
  "./welcome-tip.js",
  "./sw.js",
  "./category-weekend-dinners.html",
  "./category-weekday-dinners.html",
  "./category-game-day.html",
  "./category-sides-salads.html",
  "./category-dessert.html",
  "./category-breads.html",
  "./category-breakfast.html",
  "./category-healthy-snacks.html",
];

async function addAllSafe(cache, urls) {
  await Promise.all(
    urls.map((url) =>
      cache.add(new Request(url, { cache: "reload" })).catch(() => {
        /* skip missing or failed assets */
      })
    )
  );
}

async function htmlHrefs(path) {
  try {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) return [];
    const html = await res.text();
    const found = new Set();
    const re = /href="([^"]+\.html)"/g;
    let m;
    while ((m = re.exec(html))) {
      const href = m[1];
      if (/^https?:/i.test(href)) continue;
      const clean = href.replace(/^\.\//, "");
      found.add("./" + clean);
    }
    return Array.from(found);
  } catch (_) {
    return [];
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await addAllSafe(cache, SHELL);
      const fromSplash = await htmlHrefs("./index.html");
      const fromBook = await htmlHrefs("./recipes.html");
      const all = Array.from(new Set([...fromSplash, ...fromBook]));
      await addAllSafe(cache, all);
      self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never cache or intercept GoatCounter (or any other third-party) requests.
  if (url.hostname === "gc.zgo.at" || /(?:^|\.)goatcounter\.com$/.test(url.hostname)) return;
  if (url.origin !== self.location.origin) return;

  const isAsset = /\.(?:css|js|webp|png|jpg|jpeg|svg|woff2?)$/i.test(url.pathname);

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);

      // Network-first for CSS/JS so style and script updates always land.
      const isCode = /\.(?:css|js)$/i.test(url.pathname);
      if (isCode) {
        try {
          const fresh = await fetch(req, { cache: "no-cache" });
          if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
          return fresh;
        } catch (_) {
          const fallback = cached || (await cache.match(req, { ignoreSearch: true }));
          if (fallback) return fallback;
          throw _;
        }
      }

      // Cache-first for images.
      if (isAsset && cached) {
        // Refresh in background
        fetch(req).then((fresh) => {
          if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
        }).catch(() => {});
        return cached;
      }

      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && url.protocol.startsWith("http")) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (_) {
        if (cached) return cached;
        if (req.mode === "navigate") {
          const fallback = await cache.match("./index.html");
          if (fallback) return fallback;
        }
        throw _;
      }
    })()
  );
});
