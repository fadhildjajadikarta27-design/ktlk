import { defineConfig } from '@playwright/test';

const port = Number(process.env.KOTALOKA_TEST_PORT ?? 5175);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('KOTALOKA_TEST_PORT must be an integer between 1024 and 65535.');
const localUrl = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 240000,
  expect: { timeout: 10000 },
  reporter: 'list',
  use: {
    baseURL: localUrl,
    channel: process.env.KOTALOKA_BROWSER ?? (process.platform === 'win32' ? 'msedge' : undefined),
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js ' + (process.env.KOTALOKA_TEST_PREVIEW === '1' ? 'preview ' : '') + '--host 127.0.0.1 --port ' + port + ' --strictPort',
    url: localUrl,
  },
});
