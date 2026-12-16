const CACHE = 'foodiefind-shell-v2';

const CORE = [
'/',
'/manifest.webmanifest',
'/icon.svg'
];

// Only cache static files served by FoodieFind.
function isStaticAsset(url) {
return (
url.origin === self.location.origin &&
(
url.pathname.startsWith('/assets/') ||
/\.(?:js|css|svg|png|jpg|jpeg|webp|ico|woff2?|ttf|otf)$/i.test(url.pathname)
)
);
}

async function cacheStaticAsset(request) {
const cache = await caches.open(CACHE);

const cached = await cache.match(request);
if (cached) return cached;

const response = await fetch(request);

if (response.ok && response.type === 'basic') {
await cache.put(request, response.clone());
}

return response;
}

async function handleNavigation() {
try {
const response = await fetch('/');

if (response.ok && response.type === 'basic') {
const cache = await caches.open(CACHE);
await cache.put('/', response.clone());
}

return response;
} catch {
const cached = await caches.match('/');
if (cached) return cached;

return new Response('FoodieFind is offline. Please reconnect to the internet.', {
status: 503,
headers: { 'Content-Type': 'text/plain; charset=utf-8' }
});
}
}

self.addEventListener('install', event => {
event.waitUntil(
caches.open(CACHE)
.then(cache => cache.addAll(CORE))
.then(() => self.skipWaiting())
);
});

self.addEventListener('activate', event => {
event.waitUntil(
caches.keys()
.then(keys =>
Promise.all(
keys
.filter(key => key !== CACHE)
.map(key => caches.delete(key))
)
)
.then(() => self.clients.claim())
);
});

self.addEventListener('fetch', event => {
const request = event.request;

if (request.method !== 'GET') return;

const url = new URL(request.url);

// Never intercept cross-origin requests, including OSM and Supabase.
if (url.origin !== self.location.origin) return;

// Page navigation: network first, cached app shell if offline.
if (request.mode === 'navigate') {
event.respondWith(handleNavigation());
return;
}

// Cache only approved static assets.
if (isStaticAsset(url)) {
event.respondWith(cacheStaticAsset(request));
}

// All other requests pass through without service-worker caching.
});