import { defineConfig } from '@playwright/test';

const trial = process.env.KOTALOKA_TELEGRAM_TRIAL === '1';
const origin = (trial ? 'https' : 'http') + '://127.0.0.1:5184';
const embedded = 'http://127.0.0.1:5185';
const actual = process.env.KOTALOKA_REAL_SUPABASE === '1';
const api = actual ? 'http://127.0.0.1:54321' : embedded;

export default defineConfig({
  testDir: 'tests',
  testMatch: 'persistent.e2e.ts',
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  reporter: 'list',
  use: {
    baseURL: origin,
    channel: process.env.KOTALOKA_BROWSER ?? (process.platform === 'win32' ? 'msedge' : undefined),
    ignoreHTTPSErrors: trial,
    trace: 'retain-on-failure',
  },
  webServer: [
    ...actual ? [] : [{
      command: 'node --experimental-strip-types tests/helpers/postgres-server.ts',
      url: embedded + '/health',
      env: { KOTALOKA_TEST_ORIGIN: origin },
    }],
    trial ? {
      command: 'caddy run --config Caddyfile --adapter caddyfile',
      url: origin,
      ignoreHTTPSErrors: true,
      env: { KOTALOKA_TRIAL_LISTEN: origin, KOTALOKA_TRIAL_UPSTREAM: new URL(api).host },
    } : {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5184 --strictPort',
      url: origin,
      env: { VITE_GAME_MODE: 'persistent', VITE_TELEGRAM_BRIDGE: 'false', KOTALOKA_LOCAL_FUNCTION: api + '/functions/v1/kotaloka' },
    },
  ],
});
