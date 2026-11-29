import type Phaser from 'phaser';

const sprites = ['kosHouse','warungHouse','jobHouse','storeHouse','cafeHouse','depotHouse','rukoHouse','tree'] as const;
export function preloadPaintedArt(scene: Phaser.Scene) {
  for (const kind of sprites) scene.load.svg('painted-' + kind, import.meta.env.BASE_URL + 'art/painted/' + kind + '.svg', { scale: 2 });
}
export function paintedSprite(scene: Phaser.Scene, kind: string) {
  const key = 'painted-' + kind;
  return scene.textures.exists(key) ? key : undefined;
}
