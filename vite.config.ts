import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

// Precache the complete hashed bundle, including the solver worker. Each build
// has an isolated cache; a waiting worker activates on the next app launch.
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    transformIndexHtml() {
      const demo=process.env.VITE_SYNTHETIC_PILOT==='1'?' http://127.0.0.1:8787':'';
      return [{tag:'meta',injectTo:'head-prepend' as const,attrs:{
        'http-equiv':'Content-Security-Policy',
        content:"connect-src 'self'"+demo+"; object-src 'none'; base-uri 'none'; form-action 'none'",
      }}];
    },
    generateBundle(_, bundle) {
      const assets = ['./', './index.html', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './manifest.webmanifest',
        ...Object.keys(bundle).map((name) => `./${name}`)];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const PREFIX = 'sea-battle:' + self.registration.scope + ':';
const CACHE = PREFIX + ${JSON.stringify(Date.now().toString(36))};
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', event => {
  // The browser may still have the last release's HTML cached for ten minutes.
  // Fill each new offline cache from the network, leaving active clients alone.
  const requests = ASSETS.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)));
});
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  // Static same-origin assets are identical regardless of Origin request header.
  // Preview/CDN Vary: Origin must not defeat the cross-origin-mode module cache.
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request, { ignoreVary: true })) || fetch(event.request)));
});` });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/sea-battle-solver/',
  plugins: [react(), offlineShell()],
  test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
