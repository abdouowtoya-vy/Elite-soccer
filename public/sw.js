/* =====================================================================
   ELITE SOCCER — Service worker (application installable)
   - Fichiers du site (CSS, JS, images) : affichés depuis le cache puis
     mis à jour en arrière-plan → ouverture rapide de l'application.
   - Pages : toujours chargées depuis Internet (créneaux à jour) ; sans
     connexion, une page « hors ligne » s'affiche.
   - API et espace admin : jamais mis en cache.
   Changer CACHE_VERSION à chaque mise à jour importante des fichiers.
   ===================================================================== */

const CACHE_VERSION = 'elite-soccer-v5';
const PRECACHE = [
    'offline.html',
    'assets/css/style.css',
    'assets/js/main.js',
    'assets/img/favicon.svg',
    'assets/img/app/icon-192.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    // Supprime les anciens caches après une mise à jour.
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname.includes('/api/') || url.pathname.includes('/admin/')) return;

    // Pages : réseau d'abord, page hors ligne sinon.
    if (req.mode === 'navigate') {
        event.respondWith(fetch(req).catch(() => caches.match('offline.html')));
        return;
    }

    // Fichiers statiques : cache d'abord, mise à jour en arrière-plan.
    if (url.pathname.includes('/assets/')) {
        event.respondWith(
            caches.open(CACHE_VERSION).then(async (cache) => {
                const cached = await cache.match(req);
                const network = fetch(req)
                    .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
                    .catch(() => cached);
                return cached || network;
            })
        );
    }
});

/* ---------------- Notifications du responsable (Web Push, gratuit) ---------------- */
self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'ELITE SOCCER', body: event.data ? event.data.text() : '' }; }
    event.waitUntil(self.registration.showNotification(data.title || 'ELITE SOCCER', {
        body: data.body || '',
        tag: data.tag || undefined,
        icon: '/assets/img/app/icon-192.png',
        badge: '/assets/img/app/icon-192.png',
        data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/admin' },
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = (event.notification.data && event.notification.data.url) || '/admin';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
            for (const c of list) {
                if (new URL(c.url).pathname.startsWith('/admin') && 'focus' in c) { c.navigate(url); return c.focus(); }
            }
            return self.clients.openWindow(url);
        })
    );
});
