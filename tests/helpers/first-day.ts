import { expect, type Page } from '@playwright/test';
import { stations, taskData, type State } from '../../supabase/functions/_shared/game';

async function objective(page: Page, title: string, portal = false) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeHidden();
  const location = page.getByTestId('location');
  const previousLocation = await location.textContent();
  const quest = page.locator('.quest');
  const action = quest.locator('.quest-action');
  const interact = quest.getByRole('button', { name: 'Interaksi', exact: true });
  await expect(action).toBeEnabled();
  // Wait for one stable action control. Its label can change between reading and clicking.
  await action.click();
  if (!portal && await dialog.isVisible()) {
    await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
    return dialog;
  }
  await expect.poll(async () => {
    if (portal && await location.textContent() !== previousLocation) return 'arrived';
    if (!portal && await dialog.isVisible()) return 'arrived';
    if (await interact.isVisible() && await action.isEnabled()) return 'ready';
    return 'moving';
  }, {timeout:45000, message:`Reach ${title} from ${previousLocation}`}).not.toBe('moving');
  if (!(portal ? await location.textContent() !== previousLocation : await dialog.isVisible())) {
    await expect(action).toBeEnabled();
    await action.click();
  }
  if (!portal) await expect(dialog.getByRole('heading', { name: title, exact: true })).toBeVisible();
  else {
    await expect(location).not.toHaveText(previousLocation!);
    await expect(dialog).toBeHidden();
  }
  return dialog;
}

export async function createCharacter(page: Page) {
  await page.getByLabel('Nama karakter').fill('Rara Melati');
  await page.getByLabel('Perempuan').check();
  await page.getByRole('button', { name: 'Mulai Petualangan' }).click();
}

export async function playFirstDay(page: Page, readState: () => Promise<State | undefined>, capture?: (name: string) => Promise<void>) {
  await createCharacter(page);
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  await expect(page.getByTestId('location')).toHaveText('Kos Melati');
  await expect(page.getByTestId('balance')).toHaveText('KC 500.000');
  await capture?.('01-kos-desktop');
  await objective(page, 'Keluar', true);
  await expect(page.getByTestId('location')).toHaveText('Kampung Melati');
  await expect.poll(async () => (await readState())?.location).toEqual({ map: 'district', x: 20, y: 21 });
  const camera = page.getByRole('button', { name: 'Ubah sudut pandang kamera' });
  await expect(camera).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.stage')).toHaveClass(/street-view/);
  if (capture) {
    await page.waitForTimeout(250);
    await capture('02-kampung-desktop');
  }
  await camera.click();
  await expect(camera).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.stage')).not.toHaveClass(/street-view/);
  await expect.poll(async () => (await readState())?.location).toEqual({ map: 'district', x: 20, y: 21 });
  if(capture) await capture('08-kampung-overview');
  await camera.click();
  await expect(camera).toHaveAttribute('aria-pressed','true');
  await expect.poll(async () => (await readState())?.location).toEqual({ map: 'district', x: 20, y: 21 });
  await (await objective(page, 'Pak Damar')).getByRole('button', { name: 'Tutup' }).click();
  await page.keyboard.press('p');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Ponsel' })).toBeVisible();
  await expect.poll(async () => (await readState())?.tutorial.phone).toBe(true);
  await page.getByRole('dialog').getByRole('button', { name: 'Tutup' }).click();
  await objective(page, 'Bursa Kerja', true);
  await expect(page.getByTestId('location')).toHaveText('Bursa Kerja');
  const apply = await objective(page, 'Daftar Lowongan');
  await apply.getByRole('button', { name: 'Lamar pekerjaan' }).click();
  await expect(apply.getByText('Lamaran diterima oleh Bu Sari')).toBeVisible();
  await apply.getByRole('button', { name: 'Menuju Warung Bu Sari' }).click();
  await objective(page, 'Keluar', true);
  await objective(page, 'Warung Bu Sari', true);
  await expect(page.getByTestId('location')).toHaveText('Warung Bu Sari');
  await (await objective(page, 'Mulai Shift')).getByRole('button', { name: 'Mulai bekerja' }).click();
  await expect(page.getByRole('progressbar', { name: 'Energi' })).toHaveAttribute('value', '85');
  const labels = ['Pesanan', 'Rak Bahan', 'Meja Siap', 'Meja Saji', 'Kasir', 'Stok Belakang'];
  for (const [ordinal, station] of stations.entries()) {
    const dialog = await objective(page, labels[ordinal]);
    const shift = (await readState())!.shift!;
    expect(stations[shift.ordinal]).toBe(station);
    if (ordinal === 0) await capture?.('03-shift-desktop');
    await dialog.getByRole('button', { name: taskData(shift).correct, exact: true }).click();
  }
  await expect(page.getByTestId('balance')).toHaveText('KC 575.000');
  const food = await objective(page, 'Beli Makanan');
  await food.getByRole('button', { name: 'Beli dan makan' }).click();
  await expect(page.getByTestId('balance')).toHaveText('KC 560.000');
  await objective(page, 'Keluar', true);
  await objective(page, 'Toko Rona', true);
  await expect(page.getByTestId('location')).toHaveText('Toko Rona');
  const product = await objective(page, 'Tas Kanvas Melati');
  await product.getByLabel('Varian').selectOption('forest');
  await product.getByLabel('Jumlah').fill('2');
  await product.getByRole('button', { name: 'Lihat estimasi demo' }).click();
  const checkout = page.getByRole('dialog');
  await expect(checkout.getByText('Rp 193.000')).toBeVisible();
  await checkout.getByRole('button', { name: 'Lihat QRIS demo' }).click();
  await expect(checkout.getByText('SIMULASI · TIDAK DAPAT DIBAYAR')).toBeVisible();
  await expect(checkout.getByRole('img', { name: /tidak dapat digunakan/ })).toBeVisible();
  const before = (await readState())!;
  await page.keyboard.down('w');
  await page.waitForTimeout(1200);
  await page.keyboard.up('w');
  expect(await readState()).toMatchObject({ active: before.active, location: before.location });
  await capture?.('04-qris-desktop');
  await checkout.getByRole('button', { name: 'Kembali ke permainan' }).click();
  await expect(page.getByTestId('balance')).toHaveText('KC 560.000');
  await objective(page, 'Keluar', true);
  await objective(page, 'Kos Melati', true);
  await (await objective(page, 'Tempat Tidur')).getByRole('button', { name: 'Tidur sampai pagi' }).click();
  await expect(page.getByRole('progressbar', { name: 'Energi' })).toHaveAttribute('value', '100');
  await page.reload();
  await expect(page.getByTestId('location')).toHaveText('Kos Melati');
  await expect(page.getByTestId('balance')).toHaveText('KC 560.000');
  const saved = (await readState())!;
  expect(saved.ledger.filter(({ reason }) => reason === 'wage')).toEqual([expect.objectContaining({ delta: 75000 })]);
  expect(saved.tutorial).toMatchObject({ paid: true, ate: true, slept: true, viewed: true, home: true });
}
