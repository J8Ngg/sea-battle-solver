// Build-time allowlist. The static site, API and isolated tester have fixed origins.
export const gameOrigin = 'https://jonathan-garcia.dev';
export const testerOrigin = 'http://127.0.0.1:4173';
export const apiOrigins = {
  local: 'http://127.0.0.1:8787',
  staging: 'https://sea-battle-research-staging.sea-battle-j8ngg.workers.dev',
  production: 'https://sea-battle-research-production.sea-battle-j8ngg.workers.dev',
} as const;
export const route = '/v1/contributions';

export type Mode = 'off' | 'local' | 'staging' | 'withdraw' | 'production';
export function endpoint(mode: Mode, origin: string, pathname: string) {
  if (mode === 'local' || mode === 'staging') return origin === testerOrigin ? apiOrigins[mode] + route : '';
  if (mode === 'production' || mode === 'withdraw')
    return origin === gameOrigin && pathname.startsWith('/sea-battle-solver/')
      ? apiOrigins.production + route
      : '';
  return '';
}
