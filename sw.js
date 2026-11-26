const CACHE_NAME = 'rishi-music-pro30-v1';
const ASSETS = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './voice-dj.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            await Promise.allSettled(ASSETS.map(url => cache.add(url).catch(() => {})));
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.map((key) => {
                if (key.startsWith('rishi-music-') && key !== CACHE_NAME) return caches.delete(key);
            }))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        caches.match(event.request).then(async (cached) => {
            if (cached) return cached;
            try {
                const netRes = await fetch(event.request);
                if (netRes && netRes.ok && event.request.destination !== 'audio') {
                    const cache = await caches.open(CACHE_NAME);
                    cache.put(event.request, netRes.clone());
                }
                return netRes;
            } catch (_) {
                if (event.request.mode === 'navigate') return caches.match('./index.html');
                return new Response('Offline', { status: 503 });
            }
        })
    );
});
