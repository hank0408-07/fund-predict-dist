/* HANK Service Worker (merged coi-sw.js)
   Part 1 — COOP/COEP for SharedArrayBuffer: ONLY applied to /transcribe.html navigations.
            All other pages NEVER get COEP/COOP headers (so cross-origin fund/crypto APIs keep working).
   Part 2 — HANK app shell cache: network-first for every same-origin GET, so the installed app
            always shows the SAME content as the live website (no stale version). Cache is only
            used as an offline fallback. */
const HANK_VER = 'hank-v20-contracts';
const HANK_CACHE = 'hank-shell-' + HANK_VER;
const PINNED_CRYPTO_URL = 'https://gcore.jsdelivr.net/gh/hank0408-07/fund-predict-dist@2bb0c4a33fac395a9253d58bc2239e5bbcf7479e/crypto.html';
function pinnedHtmlResponse(text) {
  return new Response(text, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
const PINNED_ASSETS = {
  './src/crypto-snapshot.js': 'https://gcore.jsdelivr.net/gh/hank0408-07/fund-predict-dist@75713048bee4bdb1641662cd68859cb115477658/src/crypto-snapshot.js',
  './src/futures.js': 'https://gcore.jsdelivr.net/gh/hank0408-07/fund-predict-dist@bf477cc367587f0cd314103bcf0fae099c035004/src/futures.js',
  './src/crypto.js': 'https://gcore.jsdelivr.net/gh/hank0408-07/fund-predict-dist@bf477cc367587f0cd314103bcf0fae099c035004/src/crypto.js',
};
const HANK_CORE = [
  './', './index.html', './outlook.html', './rank.html', './my.html',
  './ai.html', './crypto.html', './weather.html', './transcribe.html', './app.html',
  './desktop.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './anime-bg3.jpg', './src/pro.css', './src/pro.js',
  './src/style.css', './src/app.js', './src/data.js', './src/crypto.js', './src/lab.js', './src/intro.js', './src/search.js', './src/crypto-snapshot.js', './src/futures.js', './src/realtime.js', './src/xhq-ai.js'
];
let coepCredentialless = false;

if (typeof window === 'undefined') {
  self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
      try {
        const c = await caches.open(HANK_CACHE);
        await Promise.all(HANK_CORE.map(async (u) => {
          try {
            const r = await fetch(u, { cache: 'no-store' });
            if (r && r.ok) await c.put(u, r);
          } catch (e) {}
        }));
        // 锁定已验收的虚拟币页面，避免 main 分支被其它任务覆盖后回退旧版
        let mainHtml = '', pinnedHtml = '';
        try {
          const mr = await fetch('./crypto.html', { cache: 'no-store' });
          if (mr && mr.ok) mainHtml = await mr.text();
        } catch (e) {}
        try {
          const r = await fetch(PINNED_CRYPTO_URL, { cache: 'no-store' });
          if (r && r.ok) {
            pinnedHtml = await r.text();
            await c.put('./crypto.html', pinnedHtmlResponse(pinnedHtml));
          }
        } catch (e) {}
        try {
          const diff = mainHtml !== pinnedHtml ? '1' : '0';
          await c.put(new Request(self.registration.scope + '__pin_diff__'), new Response(diff));
        } catch (e) {}
        await Promise.all(Object.keys(PINNED_ASSETS).map(async (k) => {
          try {
            const r = await fetch(PINNED_ASSETS[k], { cache: 'no-store' });
            if (r && r.ok) await c.put(k, r);
          } catch (e) {}
        }));
      } catch (e) {}
      await self.skipWaiting();
    })());
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
      let hadOldCache = false, pinDiff = false;
      try {
        const keys = await caches.keys();
        hadOldCache = keys.some((k) => k.indexOf('hank-shell-') === 0 && k !== HANK_CACHE);
        await Promise.all(
          keys.filter((k) => k.indexOf('hank-shell-') === 0 && k !== HANK_CACHE).map((k) => caches.delete(k))
        );
      } catch (e) {}
      try {
        const c = await caches.open(HANK_CACHE);
        const m = await c.match(self.registration.scope + '__pin_diff__');
        if (m) pinDiff = (await m.text()) === '1';
      } catch (e) {}
      await self.clients.claim();
      if (hadOldCache || pinDiff) {
        try {
          const cls = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
          for (const client of cls) {
            if (/\/crypto\.html(\?|$)/.test(client.url)) {
              try { client.navigate(client.url); } catch (e) {}
            }
          }
        } catch (e) {}
      }
    })());
  });

  function withCoep(response) {
    if (response.status === 0) return response;
    const newHeaders = new Headers(response.headers);
    if (coepCredentialless) {
      newHeaders.set('Cross-Origin-Embedder-Policy', 'credentialless');
    } else {
      newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
    }
    newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
    newHeaders.delete('Cross-Origin-Embedder-Policy-Report-Only');
    newHeaders.delete('Cross-Origin-Opener-Policy-Report-Only');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }

  self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
    let u;
    try { u = new URL(req.url); } catch (e) { return; }
    if (u.origin !== self.location.origin) return; // cross-origin: let the browser handle it directly

    // ---- pinned crypto assets: serve verified copies, never main-branch rollbacks ----
    if (/\/src\/(?:futures|crypto|crypto-snapshot)\.js$/.test(u.pathname)) {
      event.respondWith((async () => {
        const cacheKey = u.origin + u.pathname;
        try {
          const cached = await caches.match(cacheKey);
          if (cached) return cached;
        } catch (e) {}
        return fetch(req);
      })());
      return;
    }

    // ---- crypto.html: always serve the verified pinned page (immune to main-branch rollback) ----
    if (req.mode === 'navigate' && /\/crypto\.html$/.test(u.pathname)) {
      event.respondWith((async () => {
        try {
          const cached = await caches.match(u.origin + u.pathname);
          if (cached) {
            const ct = cached.headers.get('content-type') || '';
            if (ct.indexOf('text/html') >= 0) return cached;
            return pinnedHtmlResponse(await cached.text());
          }
        } catch (e) {}
        try {
          const r = await fetch(PINNED_CRYPTO_URL, { cache: 'no-store' });
          if (r && r.ok) {
            const html = await r.text();
            try {
              const c = await caches.open(HANK_CACHE);
              await c.put(u.origin + u.pathname, pinnedHtmlResponse(html));
            } catch (e) {}
            return pinnedHtmlResponse(html);
          }
        } catch (e) {}
        return fetch(req, { cache: 'no-store' });
      })());
      return;
    }

    // ---- transcribe.html: add COOP/COEP, offline fallback to cache ----
    if (req.mode === 'navigate' && /\/transcribe\.html$/.test(u.pathname)) {
      event.respondWith(
        fetch(req).then((response) => withCoep(response)).catch((e) => {
          console.warn(e);
          return caches.match(req, { ignoreSearch: true }).then((r) => (r ? withCoep(r) : Response.error()));
        })
      );
      return;
    }

    // ---- everything else (HANK app shell + data): network-first, cache fallback offline ----
    const isNav = req.mode === 'navigate';
    const cacheKey = isNav ? (u.origin + u.pathname) : req;
    event.respondWith(
      fetch(req, isNav ? { cache: 'no-store' } : undefined).then((response) => {
        try {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(HANK_CACHE).then((c) => c.put(cacheKey, copy)).catch(() => {});
          }
        } catch (e) {}
        return response;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => {
        if (r) return r;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
    );
  });
} else {
  (() => {
    const reloadedBySelf = window.sessionStorage.getItem('coiReloadedBySelf');
    if (reloadedBySelf) window.sessionStorage.removeItem('coiReloadedBySelf');
    const ua = navigator.userAgent || '';
    coepCredentialless = /Chrome\//.test(ua) && !/Edg\//.test(ua);
    const coi = {
      shouldRegister: () => !reloadedBySelf,
      shouldDeregister: () => false,
      doReload: () => {
        window.sessionStorage.setItem('coiReloadedBySelf', 'true');
        window.location.reload();
      },
      quiet: true,
      ...((window.coi) || {}),
    };
    if (window.crossOriginIsolated === true) return;
    if (!coi.shouldRegister()) return;
    if (!window.isSecureContext) return;
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register(window.document.currentScript.src).then(
        (registration) => {
          if (registration.active && !navigator.serviceWorker.controller) {
            coi.doReload();
          }
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (window.crossOriginIsolated !== true) coi.doReload();
          });
        },
        (err) => { console.warn('coi sw register failed', err); }
      );
    }
  })();
}
