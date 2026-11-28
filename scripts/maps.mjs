/* global console */
import { writeFileSync } from 'node:fs';
import { URL } from 'node:url';
import { PNG } from 'pngjs';

const directory = new URL('../public/maps/', import.meta.url);
const serverMaps = {};
const colors = ['#8d9b64', '#9ba96f', '#ad9a7c', '#d5ba92', '#b47d53', '#ce9568', '#e0c9a0', '#a96c5e', '#779362', '#475746', '#d9b17c'];
const png = new PNG({ width: colors.length * 64, height: 32 });
colors.forEach((color, i) => {
  const rgb = color.slice(1).match(/../g).map((part) => parseInt(part, 16));
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 64; x++) {
      if (Math.abs(x + 0.5 - 32) / 32 + Math.abs(y + 0.5 - 16) / 16 > 1) continue;
      const at = (y * png.width + i * 64 + x) * 4;
      png.data.set([...rgb, 255], at);
    }
  }
});
writeFileSync(new URL('terrain.png', directory), PNG.sync.write(png));

function createMap(id, size, terrain) {
  let nextObject = 1;
  const ground = Array.from({ length: size * size }, (_, i) => terrain(i % size, Math.floor(i / size)));
  const obstacles = ground.map((tile) => Number(!tile));
  const groups = Object.fromEntries(['decor', 'interactive', 'portals', 'spawn', 'foreground'].map((name) => [name, []]));
  function object(layer, kind, x, y, options = {}) {
    const properties = Object.entries(options).map(([name, value]) => ({
      name, value, type: typeof value === 'number' ? 'int' : typeof value === 'boolean' ? 'bool' : 'string',
    }));
    groups[layer].push({ id: nextObject++, name: options.label || kind, type: kind, point: true, x: x * 32 + 16, y: y * 32 + 16, rotation: 0, visible: true, width: 0, height: 0, properties });
  }
  function block(x, y, w = 1, h = 1) {
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) obstacles[(y + dy) * size + x + dx] = 1;
  }
  return {
    block,
    spawn: (x, y) => object('spawn', 'spawn', x, y),
    decor(kind, x, y, options = {}) {
      object('decor', kind, x, y, options);
      if (options.solid !== false) block(x, y, options.w, options.h);
    },
    foreground: (kind, x, y, options = {}) => object('foreground', kind, x, y, options),
    action: (kind, x, y, options) => object('interactive', kind, x, y, options),
    portal: (x, y, options) => object('portals', 'portal', x, y, options),
    save() {
      const tile = (name, data, visible = true) => ({ name, type: 'tilelayer', opacity: 1, visible, x: 0, y: 0, width: size, height: size, data });
      const layers = [tile('ground', ground), tile('decals', ground.map(() => 0)), tile('obstacles', obstacles, false),
        ...Object.entries(groups).map(([name, objects]) => ({ name, objects, type: 'objectgroup', opacity: 1, visible: true, draworder: 'topdown', x: 0, y: 0 }))]
        .map((layer, i) => ({ ...layer, id: i + 1 }));
      const map = {
        type: 'map', orientation: 'isometric', renderorder: 'right-down', width: size, height: size,
        tilewidth: 64, tileheight: 32, infinite: false, version: '1.10', tiledversion: '1.11.0',
        nextlayerid: layers.length + 1, nextobjectid: nextObject, layers,
        tilesets: [{ firstgid: 1, name: 'Kotaloka terrain', image: 'terrain.png', imagewidth: png.width, imageheight: 32, columns: colors.length, tilecount: colors.length, tilewidth: 64, tileheight: 32, margin: 0, spacing: 0 }],
      };
      writeFileSync(new URL(id + '.tmj', directory), JSON.stringify(map, null, 2) + '\n');
      serverMaps[id] = {
        width: size, height: size,
        layers: layers.filter((layer) => ['obstacles', 'interactive', 'portals', 'spawn'].includes(layer.name)),
      };
      console.log('Wrote ' + id + '.tmj');
    },
  };
}

const portal = (key, label, target, tx, ty) => ({ key, label, target, tx, ty });
const action = (key, label, extra = {}) => ({ key, label, ...extra });
const district = createMap('district', 48, (x, y) => {
  if (x < 3 || y < 3 || x > 44 || y > 44) return 9;
  if ((x >= 22 && x <= 24) || (y >= 22 && y <= 24)) return 3;
  if ([21, 25].includes(x) || [21, 25].includes(y)) return 4;
  if (x >= 27 && x < 35 && y >= 26 && y < 33) return 2;
  return (x * 7 + y * 3) % 9 < 3 ? 2 : 1;
});
district.spawn(20, 21);
district.decor('kosHouse', 17, 17, { w: 5, h: 4 });
district.decor('jobHouse', 15, 25, { w: 5, h: 4 });
district.decor('warungHouse', 25, 16, { w: 5, h: 4 });
district.decor('storeHouse', 17, 30, { w: 5, h: 4 });
district.decor('cafeHouse', 26, 33, { w: 5, h: 4 });
district.decor('depotHouse', 32, 17, { w: 5, h: 4 });
district.decor('rukoHouse', 10, 21, { w: 5, h: 4 });
district.decor('rukoHouse', 21, 36, { w: 5, h: 4 });
district.portal(20, 21, portal('to-kos', 'Kos Melati', 'kos', 9, 8));
district.portal(19, 29, portal('to-job', 'Bursa Kerja', 'job', 9, 8));
district.portal(28, 20, portal('to-warung', 'Warung Bu Sari', 'warung', 9, 8));
district.portal(20, 34, portal('to-store', 'Toko Rona', 'store', 9, 8));
district.action('npc', 19, 22, action('landlord', 'Pak Damar', { art: 'landlord' }));
district.action('npc', 30, 28, action('gardener', 'Mbak Ayu', { art: 'gardener' }));
district.action('locked', 28, 37, action('cafe', 'Kedai Kopi Taman'));
district.action('locked', 35, 21, action('depot', 'Depo Rantau'));
district.action('locked', 23, 42, action('gate', 'Gerbang Distrik'));
district.decor('gate', 23, 43, { solid: false });
district.decor('pavilion', 29, 29, { w: 3, h: 3 });
district.decor('parkSign', 28, 26, { solid: false });
for (const [x, y] of [[15,16],[16,19],[15,22],[16,31],[19,35],[25,13],[28,14],[30,16],[33,15],[38,22],[31,27],[27,31],[34,32],[31,36],[15,35],[11,28],[10,17],[36,27],[37,34],[13,37],[35,12],[27,39],[18,13],[13,19],[12,31],[20,38],[26,27],[31,22],[24,31]]) {
  district.decor(x % 3 === 0 ? 'palm' : 'tree', x, y, { variant: (x + y) % 4 });
}
for (const [x, y] of [[17,21],[27,21],[29,21],[20,30],[20,35],[25,32],[32,21]]) district.decor('bike', x, y, { variant: (x + y) % 3 });
for (const [x, y] of [[16,23],[21,21],[25,22],[21,28],[25,27],[32,24],[20,36],[22,40]]) district.decor('pole', x, y, { solid: false });
for (const [x, y] of [[26,28],[31,32],[19,17],[18,21],[15,29],[18,34],[26,20],[30,36]]) district.decor('planter', x, y, { solid: false, variant: x % 3 });
district.decor('bench', 29, 27);
district.decor('bench', 32, 32);
district.decor('flag', 20, 29, { solid: false });
district.decor('flag', 26, 21, { solid: false });
for (let i = 5; i < 44; i += 3) {
  for (const [x, y] of [[6,i],[41,i],[i,6],[i,41]]) {
    if (x >= 21 && x <= 25 || y >= 21 && y <= 25) continue;
    district.decor(i % 2 ? 'tree' : 'palm', x, y, { variant: i % 4 });
  }
}
district.save();

function interior(id, x, y, tiles, wall) {
  const map = createMap(id, 12, (gx, gy) => (gx >= 1 && gy >= 1 && gx <= 9 && gy <= 9 ? tiles(gx, gy) : 0));
  map.block(1, 1, 9, 1);
  map.block(1, 1, 1, 9);
  map.foreground('walls', 1, 1, { theme: wall });
  map.spawn(x, y);
  map.portal(9, 8, portal('exit-' + id, 'Keluar', 'district', ...({
    kos: [20, 21], job: [19, 29], warung: [28, 20], store: [20, 34],
  }[id])));
  return map;
}
const kos = interior('kos', 6, 6, (x, y) => x >= 4 && x <= 7 && y >= 4 && y <= 7 ? 8 : 5 + y % 2, 'kos');
kos.decor('bed', 3, 2, { w: 2, h: 3 });
kos.action('bed', 4, 4, action('bed', 'Tempat Tidur'));
kos.decor('desk', 6, 2, { w: 2, h: 1 });
kos.decor('chair', 6, 3);
kos.action('desk', 7, 2, action('desk', 'Meja Belajar'));
kos.decor('kitchen', 2, 6, { w: 1, h: 2 });
kos.action('food', 2, 6, action('home-food', 'Dapur Kos'));
kos.decor('dresser', 8, 2);
kos.decor('plant', 9, 3);
kos.decor('plant', 2, 8, { variant: 1 });
kos.decor('coffeeTable', 6, 5);
kos.decor('slippers', 8, 8, { solid: false });
kos.save();

const job = interior('job', 9, 8, (x, y) => (x + y) % 2 ? 7 : 4, 'job');
job.decor('counter', 4, 3, { w: 3, h: 1 });
job.action('npc', 5, 2, action('recruiter', 'Mbak Rina', { art: 'recruiter' }));
job.block(5, 2);
job.action('jobs', 5, 4, action('job-desk', 'Daftar Lowongan'));
job.decor('bench', 3, 7, { w: 2, h: 1 });
job.decor('shelf', 8, 2);
job.decor('plant', 2, 4);
job.decor('plant', 8, 4);
job.save();

const warung = interior('warung', 9, 8, (x, y) => (x + y) % 2 ? 7 : 11, 'warung');
warung.decor('shelf', 2, 3, { w: 1, h: 2 });
warung.decor('shelf', 2, 5);
warung.decor('counter', 5, 3, { w: 3, h: 1 });
warung.decor('stove', 8, 2);
warung.decor('coffeeTable', 4, 7);
warung.decor('coffeeTable', 6, 8);
warung.action('npc', 6, 2, action('sari', 'Bu Sari', { art: 'sari' }));
warung.block(6, 2);
warung.action('work', 6, 4, action('work', 'Mulai Shift'));
warung.action('food', 8, 4, action('warung-food', 'Beli Makanan'));
warung.action('station', 7, 7, action('order', 'Pesanan'));
warung.action('station', 3, 3, action('retrieve', 'Rak Bahan'));
warung.action('station', 8, 3, action('prepare', 'Meja Siap'));
warung.action('station', 7, 4, action('serve', 'Meja Saji'));
warung.action('station', 5, 4, action('checkout', 'Kasir'));
warung.action('station', 3, 5, action('restock', 'Stok Belakang'));
warung.action('npc', 7, 6, action('customer', 'Pelanggan', { art: 'customer' }));
warung.block(7, 6);
warung.decor('plant', 2, 8);
warung.save();

const store = interior('store', 9, 8, (x, y) => x >= 4 && y >= 5 && y <= 7 ? 8 : 5 + y % 2, 'store');
store.decor('counter', 5, 3, { w: 3, h: 1 });
store.decor('productShelf', 2, 4, { variant: 0 });
store.decor('productShelf', 2, 6, { variant: 1 });
store.decor('productShelf', 2, 8, { variant: 2 });
store.decor('plant', 8, 2);
store.decor('plant', 8, 7);
store.action('npc', 6, 2, action('merchant', 'Kak Hana', { art: 'merchant' }));
store.block(6, 2);
store.action('catalog', 6, 4, action('catalog', 'Katalog Toko'));
store.action('product', 3, 4, action('product-tote', 'Tas Kanvas Melati', { product: 'tote' }));
store.action('product', 3, 6, action('product-coffee', 'Kopi Bukit Pagi', { product: 'coffee' }));
store.action('product', 3, 8, action('product-cup', 'Cangkir Rona', { product: 'cup' }));
store.save();
writeFileSync(new URL('../supabase/functions/_shared/maps.json', import.meta.url), JSON.stringify(serverMaps) + '\n');
