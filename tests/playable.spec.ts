import { expect, test, type Page } from '@playwright/test';
import type { State } from '../supabase/functions/_shared/game';
import { storageKey } from '../src/domain/backend';
import { playFirstDay } from './helpers/first-day';

const readState = (page: Page) => page.evaluate((key) => {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved).state as State : undefined;
}, storageKey);

async function capture(page: Page, name: string) {
  if (process.env.KOTALOKA_SCREENSHOTS === '1') await page.screenshot({ path: 'docs/evidence/' + name + '.png' });
}

test('desktop walks through the full local demo and persists one wage', async ({ page, baseURL }) => {
  const errors: string[] = [];
  const commerce: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL! + '/')) commerce.push(request.url());
  });
  await page.goto('/');
  await playFirstDay(page, () => readState(page), (name) => capture(page, name));
  expect(commerce).toEqual([]);
  expect(errors).toEqual([]);
});

test('portrait touch joystick overrides a route and touch menus remain usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  const canvas = (await page.getByTestId('world').boundingBox())!;
  expect(canvas.width).toBe(390);
  const lastVital = (await page.getByRole('progressbar', { name: 'Kenyang' }).boundingBox())!;
  expect(lastVital.x + lastVital.width).toBeLessThanOrEqual(390);
  await capture(page, '05-portrait-kos');
  await page.touchscreen.tap(canvas.x + canvas.width / 2 - 32 * .62, canvas.y + canvas.height / 2 + (176 - 103.48) * .62);
  await expect.poll(async () => (await readState(page))?.location).toEqual({ map: 'kos', x: 5, y: 6 });
  await page.locator('.quest').getByRole('button', { name: 'Arahkan' }).tap();
  const joystick = (await page.getByRole('button', { name: 'Joystick gerak' }).boundingBox())!;
  const client = await context.newCDPSession(page);
  const x = joystick.x + joystick.width / 2;
  const y = joystick.y + joystick.height / 2;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 29 }] });
  await expect.poll(async () => {
    const position = (await readState(page))!.location;
    return position.x + position.y;
  }).toBeLessThan(11);
  await page.waitForTimeout(400);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(260);
  const stopped = (await readState(page))!.location;
  await page.waitForTimeout(600);
  expect((await readState(page))!.location).toEqual(stopped);
  expect(stopped).not.toEqual({ map: 'kos', x: 9, y: 8 });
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
  await expect(page.getByRole('button', { name: 'Joystick gerak' })).toBeInViewport();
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
