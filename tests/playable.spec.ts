import { expect, test, type Page } from '@playwright/test';
import type { State } from '../supabase/functions/_shared/game';
import { storageKey } from '../src/domain/backend';
import { createCharacter, playFirstDay } from './helpers/first-day';

const readState = (page: Page) => page.evaluate((key) => {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved).state as State : undefined;
}, storageKey);

async function capture(page: Page, name: string) {
  if (process.env.KOTALOKA_SCREENSHOTS === '1') await page.screenshot({ path: (process.env.KOTALOKA_SCREENSHOT_DIR ?? 'docs/evidence') + '/' + name + '.png' });
}

test('desktop walks through the full local demo and persists one wage', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const commerce: string[] = [];
  const painted = new Set<string>();
  page.on('response', response => { if (response.ok() && response.url().includes('/art/painted/')) painted.add(new URL(response.url()).pathname.split('/').pop()!); });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url=new URL(request.url());
    // Phaser rasterizes local SVG files via same-origin blob URLs. They are not external network requests.
    if (url.origin !== new URL(baseURL!).origin && url.protocol !== 'data:') commerce.push(request.url());
  });
  await page.goto('/');
  await playFirstDay(page, () => readState(page), (name) => capture(page, name));
  expect(painted.size).toBe(8);
  expect(commerce).toEqual([]);
  expect(errors).toEqual([]);
});

test('portrait tap navigation and touch menus remain usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await createCharacter(page);
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  const canvas = (await page.getByTestId('world').boundingBox())!;
  expect(canvas.width).toBe(390);
  const lastVital = (await page.getByRole('progressbar', { name: 'Kenyang' }).boundingBox())!;
  expect(lastVital.x + lastVital.width).toBeLessThanOrEqual(390);
  await capture(page, '05-portrait-kos');
  await page.touchscreen.tap(canvas.x + canvas.width / 2 - 32 * .62, canvas.y + canvas.height / 2 + (176 - 103.48) * .62);
  await expect.poll(async () => (await readState(page))?.location).toEqual({ map: 'kos', x: 5, y: 6 });
  await expect(page.getByRole('button', { name: 'Joystick gerak' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ponsel' }).tap();
  const phone = page.getByRole('dialog');
  await expect(phone.getByRole('heading', { name: 'Ponsel' })).toBeVisible();
  await phone.getByRole('button', { name: 'Peta', exact: true }).tap();
  await expect(phone.getByRole('button', { name: /Bursa Kerja/ })).toBeVisible();
  await capture(page, '06-portrait-phone');
  await phone.getByRole('button', { name: 'Tutup' }).tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.getByTestId('world').locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const display = canvas.getBoundingClientRect();
    return { width: canvas.width, height: canvas.height, cssWidth: display.width, cssHeight: display.height };
  })).toEqual({ width: 844, height: 293, cssWidth: 844, cssHeight: 293 });
  await expect(page.getByRole('button', { name: 'Joystick gerak' })).toHaveCount(0);
  await expect(page.locator('.quest').getByRole('button', { name: 'Arahkan' })).toBeInViewport();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await capture(page, '07-landscape-kos');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const paused = (await readState(page))!.active;
  await page.waitForTimeout(1200);
  expect((await readState(page))!.active).toBe(paused);
  await context.close();
});
