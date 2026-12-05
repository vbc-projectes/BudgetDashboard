'use strict';
// Service worker for the web (non-Electron) build.
// Scope is intentionally narrow: it only ever answers same-origin GET
// requests for the static app shell. Everything else (API calls, CDN
// scripts, non-GET requests) passes straight through to the network
// exactly as it does today — this file adds an offline/caching layer,
// it does not change what any request returns while online.

const CACHE_VERSION = 'v5';
const CACHE_NAME = `dashboard-shell-${CACHE_VERSION}`;

const APP_SHELL = [
    '/',
    '/index.html',
    '/style.css',
    '/main.js',
    '/manifest.json',
    '/favicon.svg',
    '/favicon.ico',
    '/apple-touch-icon.png',
    '/apple-touch-icon-precomposed.png',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-512-maskable.png',
    '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all(
                APP_SHELL.map((url) =>
                    cache.add(url).catch(() => {
                        // Missing/optional shell resource: skip it, don't fail install.
                    })
                )
            )
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((names) => Promise.all(
                names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
            ))
            .then(() => self.clients.claim())
    );
});

function isAppShellRequest(url) {
    if (url.origin !== self.location.origin) return false;
    if (APP_SHELL.includes(url.pathname)) return true;
    return /\.(?:css|js|png|svg|ico|json)$/.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return; // never intercept writes
    const url = new URL(request.url);

    // Full page navigations: network-first so users always get the latest
    // shell when online, with the cached shell as an offline fallback.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
                    return response;
                })
                .catch(() => caches.match('/index.html'))
        );
        return;
    }

    if (!isAppShellRequest(url)) return; // let API/CDN/data requests hit the network untouched

    // Static app-shell assets: stale-while-revalidate.
    event.respondWith(
        caches.match(request).then((cached) => {
            const networkFetch = fetch(request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => cached);
            return cached || networkFetch;
        })
    );
});

// La página pregunta qué versión de service worker está realmente activa en
// este dispositivo. Es la única forma de detectar que un móvil sigue con una
// copia cacheada antigua, que es justo lo que cuesta diagnosticar a distancia.
self.addEventListener('message', (event) => {
    if (event.data?.type !== 'GET_VERSION') return;
    event.ports?.[0]?.postMessage({ cacheVersion: CACHE_VERSION });
});

// ── Push notifications (pagos próximos) ────────────────────────────────
self.addEventListener('push', (event) => {
    let payload = { title: 'Dashboard Económico', body: '' };
    try {
        if (event.data) payload = { ...payload, ...event.data.json() };
    } catch (_) {
        if (event.data) payload.body = event.data.text();
    }

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            data: { url: payload.url || '/' },
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = event.notification.data?.url || '/';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
            for (const client of clientsList) {
                if ('focus' in client) return client.focus();
            }
            if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        })
    );
});
