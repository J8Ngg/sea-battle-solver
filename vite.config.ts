import { createHash } from 'node:crypto';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { apiOrigins, type Mode } from './src/research/targets.ts';

function researchConfig() {
  const mode = (process.env.RESEARCH_MODE ?? 'off') as Mode;
  if (!['off', 'local', 'staging', 'withdraw', 'production'].includes(mode))
    throw Error('Invalid research mode');
  const operator = (process.env.RESEARCH_OPERATOR ?? '').trim();
  const contact = process.env.RESEARCH_CONTACT ?? '';
  if (
    (mode === 'production' || mode === 'withdraw') &&
    (!operator || operator.length > 100 || !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact))
  )
    throw Error('Approved public operator and research email required');
  return {
    mode,
    operator: mode === 'production' || mode === 'withdraw' ? operator : '',
    contact: mode === 'production' || mode === 'withdraw' ? contact : '',
    connect: mode === 'off' ? '' : ' ' + apiOrigins[mode === 'withdraw' ? 'production' : mode],
  };
}

// Precache the complete hashed bundle, including the solver worker. Each build
// has an isolated cache; a waiting worker activates on the next app launch.
function offlineShell(): Plugin {
  return {
    name: 'offline-shell',
    transformIndexHtml(html) {
      const startup = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
      if (!startup) throw Error('Missing startup script');
      const hash = createHash('sha256').update(startup.replaceAll('\r\n', '\n')).digest('base64');
      const { connect } = researchConfig();
      return [
        {
          tag: 'meta',
          injectTo: 'head-prepend' as const,
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content:
              "connect-src 'self'" +
              connect +
              "; object-src 'none'; base-uri 'none'; form-action 'none'" +
              (process.env.NODE_ENV === 'production'
                ? "; default-src 'self'; script-src 'self' 'sha256-" +
                  hash +
                  "'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
                : ''),
          },
        },
      ];
    },
    generateBundle(_, bundle) {
      const assets = [
        './icon.svg',
        './icon-180.png',
        './icon-192.png',
        './icon-512.png',
        './manifest.webmanifest',
        ...Object.keys(bundle).map((name) => `./${name}`),
      ];
      const entries = Object.keys(bundle).filter(name => /^assets\/index-.*\.(js|css)$/.test(name));
      if (!entries.some(name => name.endsWith('.js'))) throw Error('Missing app entry');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const PREFIX = 'sea-battle:' + self.registration.scope + ':';
const CACHE = PREFIX + ${JSON.stringify(Date.now().toString(36))};
const ASSETS = ${JSON.stringify(assets)};
const ENTRIES = ${JSON.stringify(entries)};
self.addEventListener('install', event => {
  // A CDN can serve a new worker while the directory URL still serves old HTML.
  // Fetch one shell for both entry URLs, using only a build-wide cache key.
  event.waitUntil((async () => {
    const url = path => new URL(path, self.registration.scope);
    const page = url('./index.html');
    page.searchParams.set('build', CACHE.slice(PREFIX.length));
    const response = await fetch(page, { cache: 'reload', credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw Error('Offline shell unavailable');
    const html = await response.clone().text();
    if (!ENTRIES.every(name => html.includes(name))) throw Error('Offline assets still updating');
    const cache = await caches.open(CACHE);
    try {
      await cache.addAll(ASSETS.map(path => new Request(url(path), { cache: 'reload' })));
      await cache.put(url('./'), response.clone());
      await cache.put(url('./index.html'), response);
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  // Static same-origin assets are identical regardless of Origin request header.
  // Preview/CDN Vary: Origin must not defeat the cross-origin-mode module cache.
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request, { ignoreVary: true })) || fetch(event.request)));
});`,
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/sea-battle-solver/',
  plugins: [react(), offlineShell()],
  define: {
    'import.meta.env.RESEARCH_MODE': JSON.stringify(researchConfig().mode),
    'import.meta.env.RESEARCH_OPERATOR': JSON.stringify(researchConfig().operator),
    'import.meta.env.RESEARCH_CONTACT': JSON.stringify(researchConfig().contact),
  },
  test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
});
