const CACHE_NAME = 'yt-mic';

const APP_SHELL = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './manifest.json',
    './icons/icon-192.png',
    './icons/icon-512.png'
];

// --- INSTALL: precachea el "esqueleto" de la app ---
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
    );
    self.skipWaiting();
});

// --- ACTIVATE: borra caches viejos de versiones anteriores ---
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

// --- FETCH ---
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (
        url.hostname.includes('googleapis.com') ||
        url.hostname.includes('youtube.com') ||
        url.hostname.includes('ytimg.com')
    ) {
        return;
    }

    if (event.request.method !== 'GET') return;

    event.respondWith(
        caches.match(event.request).then((cached) => {
            const networkFetch = fetch(event.request)
                .then((res) => {
                    if (url.origin === location.origin && res && res.status === 200) {
                        const resClone = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
                    }
                    return res;
                })
                .catch(() => cached);

            return cached || networkFetch;
        })
    );
});