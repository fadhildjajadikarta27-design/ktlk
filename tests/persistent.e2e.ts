import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { signedLaunch } from './helpers/telegram';
import type { State } from '../supabase/functions/_shared/game';
import { createCharacter, playFirstDay } from './helpers/first-day';

const account = Date.now();
const launchHash = (raw: string) => createHash('sha256').update(raw).digest('hex');
const sdkUrl = 'https://telegram.org/js/telegram-web-app.js';
const sdkFile = process.env.KOTALOKA_TEST_TELEGRAM_SDK;

async function webView(context: BrowserContext, initData: string) {
  if (sdkFile) {
    await context.route(sdkUrl, (route) => route.fulfill({ path: sdkFile, contentType: 'application/javascript' }));
    const fragment = new URLSearchParams({ tgWebAppData: initData, tgWebAppVersion: '9.1', tgWebAppPlatform: 'android' });
    return '#' + fragment.toString();
  }
  await context.addInitScript((raw) => Object.defineProperty(window, 'Telegram', {
    value: { WebApp: { initData: raw, ready() {}, expand() {} } },
  }), initData);
  return '';
}

function saved(page: Page, initData: string): Promise<State> {
  return page.evaluate(async (hash) => {
    const reply = await fetch('/api/kotaloka/state', { headers: { 'x-kotaloka-launch': hash } });
    if (!reply.ok) throw new Error('Save request was rejected.');
    return (await reply.json()).state;
  }, launchHash(initData));
}

test('persistent mode requires a Telegram launch', async ({ page }) => {
  await page.route(sdkUrl, (route) => sdkFile
    ? route.fulfill({ path: sdkFile, contentType: 'application/javascript' })
    : route.fulfill({ body: '', contentType: 'application/javascript' }));
  await page.goto('/');
  await expect(page.getByText('Buka Kotaloka dari Telegram untuk masuk.')).toBeVisible();
  await expect(page.getByTestId('world')).toHaveCount(0);
  if (process.env.KOTALOKA_SCREENSHOTS === '1') await page.screenshot({ path: 'docs/evidence/phase-2-telegram-required.png' });
});

test('signs in, saves gameplay, resumes after reload and reconnects the same account', async ({ browser, baseURL }) => {
  const secure = baseURL!.startsWith('https:');
  const first = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: secure });
  const initData = signedLaunch(account);
  const fragment = await webView(first, initData);
  const page = await first.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(baseURL! + '/' + fragment);
  await createCharacter(page);
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  await expect(page.getByText('SIMPAN SERVER')).toBeVisible();
  await expect(page.getByText('SIMPAN SERVER')).toBeInViewport();
  if (process.env.KOTALOKA_SCREENSHOTS === '1') await page.screenshot({ path: 'docs/evidence/phase-2-server-save.png' });
  expect((await first.cookies()).find(({ name }) => name === 'kotaloka_session')).toMatchObject({ httpOnly: true, sameSite: 'Strict', secure });
  expect(await page.evaluate(() => localStorage.getItem('kotaloka.phase1.v1'))).toBeNull();
  await page.locator('.quest').getByRole('button', { name: 'Arahkan' }).click();
  await expect.poll(async () => (await saved(page, initData)).tutorial.moved).toBe(true);
  await expect(page.locator('.quest').getByRole('button', { name: 'Interaksi' })).toBeVisible();
  await page.getByRole('button', { name: 'Ponsel' }).click();
  await expect.poll(async () => (await saved(page, initData)).tutorial.phone).toBe(true);
  const committed = await saved(page, initData);

  await page.reload();
  await expect(page.getByText('SIMPAN SERVER')).toBeVisible();
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  expect((await saved(page, initData)).location).toEqual(committed.location);
  await first.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'TERPUTUS' })).toBeVisible();
  await page.keyboard.down('s');
  await page.waitForTimeout(350);
  await page.keyboard.up('s');
  await first.setOffline(false);
  await expect(page.getByText('SIMPAN SERVER')).toBeVisible();
  await expect.poll(async () => (await saved(page, initData)).location).toEqual(committed.location);
  await first.close();

  const second = await browser.newContext({ ignoreHTTPSErrors: secure });
  const fresh = signedLaunch(account);
  const nextFragment = await webView(second, fresh);
  const reopened = await second.newPage();
  await reopened.goto(baseURL! + '/' + nextFragment);
  await expect(reopened.getByText('SIMPAN SERVER')).toBeVisible();
  expect((await saved(reopened, fresh))).toMatchObject({ location: committed.location, character: { name: 'Rara Melati', gender: 'female' }, tutorial: { phone: true, moved: true } });
  expect((await saved(reopened, fresh)).ledger).toHaveLength(1);
  await second.close();
  expect(errors).toEqual([]);
});

test('character creation and reload work when cookies are blocked', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ignoreHTTPSErrors: baseURL!.startsWith('https:') });
  try {
    const fragment = await webView(context, signedLaunch(account + 2));
    await context.route('**/api/kotaloka/**', async route => {
      const headers = { ...route.request().headers() };
      delete headers.cookie;
      await route.continue({ headers });
    });
    const page = await context.newPage();
    await page.goto(baseURL! + '/' + fragment);
    await createCharacter(page);
    await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
    await context.clearCookies();
    await page.reload();
    await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
    await expect(page.getByText('SIMPAN SERVER')).toBeVisible();
  } finally { await context.close(); }
});

test('the HTTPS trial proxies only game API routes', async ({ request, baseURL }) => {
  test.skip(!baseURL?.startsWith('https:'), 'The route allowlist is configured on the trial gateway.');
  const upstream = await request.get('/api/kotaloka/state');
  expect(upstream.status()).toBe(401);
  expect(upstream.headers()['cache-control']).toBe('no-store');
  for (const path of ['/rest/v1/', '/api/kotaloka/unknown', '/supabase/functions/.env.local', '/.env']) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

test('the HTTPS trial persists one shift wage and keeps checkout in simulation', async ({ browser, baseURL }) => {
  test.skip(!baseURL?.startsWith('https:'), 'Runs against the statically served Telegram build.');
  test.setTimeout(120000);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const launch = signedLaunch(account + 1);
  const fragment = await webView(context, launch);
  const page = await context.newPage();
  const errors: string[] = [];
  const external: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL + '/') && url !== sdkUrl) external.push(url);
  });
  try {
    await page.goto(baseURL + '/' + fragment);
    await playFirstDay(page, () => saved(page, launch));
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
