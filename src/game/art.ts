import type Phaser from 'phaser';
import { paintedSprite } from './painted';
import { project, type MapData, type WorldObject } from '../../supabase/functions/_shared/world';

type Canvas = CanvasRenderingContext2D;
type V = [number, number];
type Iso = (x: number, y: number, z?: number) => V;
const ink = '#293a32';
const gold = '#efc778';
const terrain = ['#596f5b', '#a3b37b', '#b4bd87', '#bab6a0', '#e6d4af', '#c79c74', '#e0b78c', '#bd8b7c', '#91a77c', '#718e69', '#60725e', '#e3c59a'];
const seed = (x: number, y: number) => ((Math.imul(x + 113, 374761393) ^ Math.imul(y + 37, 668265263)) >>> 0) % 1000 / 1000;

function poly(ctx: Canvas, points: V[], fill: string | CanvasGradient, stroke?: string, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function line(ctx: Canvas, points: V[], color: string, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function oval(ctx: Canvas, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

const iso: Iso = (x, y, z = 0) => [(x - y) * 32, (x + y) * 16 - z];
const offset = (x: number, y: number, z = 0): Iso => (dx, dy, dz = 0) => iso(x + dx, y + dy, z + dz);

function box(ctx: Canvas, p: Iso, w: number, d: number, h: number, colors: [string, string, string], outline?: string) {
  poly(ctx, [p(0, d), p(w, d), p(w, d, h), p(0, d, h)], colors[1], outline);
  poly(ctx, [p(w, 0), p(w, d), p(w, d, h), p(w, 0, h)], colors[2], outline);
  poly(ctx, [p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], colors[0], outline);
}

function text(ctx: Canvas, x: number, y: number, value: string, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 ' + size + 'px system-ui, sans-serif';
  ctx.fillText(value, x, y);
}

export function groundTexture(scene: Phaser.Scene, map: MapData, x0 = 0, y0 = 0, width = map.width, height = map.height) {
  const key = `terrain-${map.id}-${x0}-${y0}-${width}-${height}`;
  const origin = project(x0, y0);
  const left = origin.x - height * 32;
  const top = origin.y - 17;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, (width + height) * 32, (width + height) * 16 + 30)!;
    const ctx = texture.context;
    if (map.id !== 'district') {
      ctx.save();
      ctx.translate(-left, -top);
      box(ctx, offset(.48, .48, -26), 9.04, 9.04, 25, ['#b8825f', '#856047', '#694e40']);
      box(ctx, offset(.39, .39, -30), 9.22, 9.22, 5, ['#8d6c51', '#645244', '#55493c']);
      ctx.restore();
    }
    for (let y = y0; y < y0 + height; y++) {
      for (let x = x0; x < x0 + width; x++) {
        const color = map.ground[y * map.width + x];
        if (!color) continue;
        const point = project(x, y);
        const a = point.x - left;
        const b = point.y - top;
        const corners: V[] = [[a, b - 16.2], [a + 32.5, b], [a, b + 16.2], [a - 32.5, b]];
        poly(ctx, corners, terrain[color], color >= 4 && color <= 7 ? '#83654b24' : undefined, .5);
        ctx.save(); ctx.beginPath(); corners.forEach(([px,py],i)=>i ? ctx.lineTo(px,py) : ctx.moveTo(px,py)); ctx.closePath(); ctx.clip();
        for (let k=0;k<4;k++) {
          const px=a+(seed(x*19+k,y)-.5)*64, py=b+(seed(x,y*17+k)-.5)*32;
          const blot=ctx.createRadialGradient(px,py,0,px,py,5+seed(k,y)*7);
          blot.addColorStop(0,k%2?'#f7e6b822':'#576e4920'); blot.addColorStop(1,'#ffffff00');
          oval(ctx,px,py,11,7,blot);
        }
        ctx.restore();
        const noise = seed(x, y);
        if (color === 3 && ((x === 23 && (y < 20 || y > 26) && y % 2 === 0) || (y === 23 && (x < 20 || x > 26) && x % 2 === 0))) {
          const p = (i: number, j: number): V => [a + (i - j) * 32, b + (i + j) * 16];
          const alongY = x === 23;
          const start = alongY ? .05 : .31;
          const end = alongY ? .13 : -.31;
          const low = alongY ? -.36 : -.04;
          const high = alongY ? .34 : .04;
          poly(ctx, [p(start, low), p(end, low), p(end, high), p(start, high)], '#e4c486');
        }
        if (map.id === 'district') {
          for (let i = 0; i < 5; i++) {
            const fx = (seed(x * 7 + i, y) - .5) * 39;
            const fy = (seed(x, y * 13 + i) - .5) * 11;
            oval(ctx, a + fx, b + fy, 1 + seed(i, x) * 3, .7, color === 3 ? '#5d635159' : '#f4da8d53');
            if ((color === 1 || color === 2) && noise > .56 && i % 2 === 0) {
              line(ctx, [[a + fx - 3, b + fy + 1], [a + fx, b + fy + 2], [a + fx + 2, b + fy - 2]], '#527349', .9);
              if (noise > .9) oval(ctx, a + fx + 2, b + fy - 3, 1.4, 1.25, '#e9c971');
            }
          }
          if (color === 4) line(ctx, [[a - 27, b], [a, b + 13], [a + 28, b]], '#96734b65');
        } else if (color === 5 || color === 6) {
          for (let i = 1; i <= 3; i++) {
            const start = [a - 22 + i * 5, b - 4 - i] as V;
            line(ctx, [start, [start[0] + 25, start[1] + 12.5]], '#6345352c', .8);
          }
        } else if (color === 8) {
          poly(ctx, [[a, b - 9], [a + 18, b], [a, b + 9], [a - 18, b]], map.id === 'kos' ? '#b3a364' : '#b7ac78');
          poly(ctx, [[a, b - 5], [a + 9, b], [a, b + 5], [a - 9, b]], '#496b53');
          oval(ctx, a, b, 2.6, 1.5, gold);
        }
        if (map.decals[y * map.width + x]) oval(ctx, a, b, 9, 4, '#f4da8d');
      }
    }
    texture.refresh();
  }
  return scene.add.image(left, top, key).setOrigin(0).setDepth(-3);
}

const buildings: Record<string, { name: string; wall: string; side: string; roof: string; shade: string; accent: string }> = {
  kosHouse: { name: 'KOS MELATI', wall: '#e9caa0', side: '#bf956c', roof: '#b65f49', shade: '#874336', accent: '#577452' },
  warungHouse: { name: 'WARUNG BU SARI', wall: '#e2b480', side: '#ac774e', roof: '#466e5a', shade: '#365748', accent: '#bc5d46' },
  jobHouse: { name: 'BURSA KERJA', wall: '#e6ce9b', side: '#b58362', roof: '#637f62', shade: '#3f6152', accent: '#9b5443' },
  storeHouse: { name: 'TOKO RONA', wall: '#e3c8a0', side: '#b38665', roof: '#c48058', shade: '#a05543', accent: '#507974' },
  cafeHouse: { name: 'KOPI TAMAN', wall: '#dac496', side: '#ab8d6b', roof: '#9d5a49', shade: '#784e42', accent: '#5a736b' },
  depotHouse: { name: 'DEPO RANTAU', wall: '#e2cdb2', side: '#a38e78', roof: '#638883', shade: '#466b66', accent: '#985d43' },
  rukoHouse: { name: 'RUKO MELATI', wall: '#dac6a3', side: '#ae9072', roof: '#a3644c', shade: '#7b5142', accent: '#677657' },
  pavilion: { name: '', wall: '#bf9e6e', side: '#a6845f', roof: '#687749', shade: '#485d42', accent: '#827050' },
};

function building(ctx: Canvas, object: WorldObject) {
  const { w = 5, h = 4, kind } = object;
  const style = buildings[kind];
  const p = offset(-.5, -.5);
  const height = kind === 'pavilion' ? 46 : 96;
  oval(ctx, 8, (w + h) * 8 + 2, (w + h) * 16, (w + h) * 8, '#243e3554');
  box(ctx, p, w, h, 8, ['#ceae82', '#977858', '#7d664e']);
  box(ctx, offset(-.38, -.38, 8), w - .24, h - .24, height - 8, [style.wall, style.wall, style.side], '#7257475a');
  const front = (x: number, z: number) => p(x, h + .01, z);
  const side = (y: number, z: number) => p(w + .02, y, z);
  const panel = (fn: (a: number, b: number) => V, a: number, b: number, bottom: number, top: number, fill: string, stroke?: string) =>
    poly(ctx, [fn(a, bottom), fn(b, bottom), fn(b, top), fn(a, top)], fill, stroke);
  if (style.name) {
    for (const x of [.45, 2.01]) {
      panel(front, x, x + 1.28, 23, 67, '#765a48');
      panel(front, x + .10, x + 1.18, 27, 63, '#537b71');
      panel(front, x + .16, x + 1.08, 42, 61, '#92aca0');
      line(ctx, [front(x + .63, 27), front(x + .63, 63)], '#dfbb8a', 2);
      line(ctx, [front(x, 23), front(x + 1.28, 23)], '#f1ce92', 3.5);
    }
    panel(front, 3.55, 4.65, 8, 67, '#765948');
    panel(front, 3.65, 4.55, 8, 63, style.accent);
    panel(front, 3.77, 4.43, 30, 59, '#8aa198');
    oval(ctx, ...front(4.39, 22), 2, 2, gold);
    for (const y of [.5, 1.83, 3.04]) {
      panel(side, y, y + .86, 33, 65, '#745d50');
      panel(side, y + .08, y + .77, 36, 62, '#456963');
      line(ctx, [side(y + .44, 36), side(y + .44, 62)], '#c29b76', 2);
      line(ctx, [side(y, 32), side(y + .85, 32)], '#daba8d', 3);
    }
    line(ctx, [front(.03, 15), front(w, 15), side(0, 15)], '#947353', 3);
    if (kind === 'warungHouse' || kind === 'storeHouse') {
      for (let stripe = 0; stripe < 19; stripe++) {
        const x = .2 + stripe * .24;
        poly(ctx, [p(x, h, 70), p(x + .24, h, 70), p(x + .24, h + .53, 57), p(x, h + .53, 57)], stripe % 2 ? '#e9c894' : style.accent);
        poly(ctx, [p(x, h + .53, 57), p(x + .24, h + .53, 57), p(x + .24, h + .53, 51), p(x, h + .53, 51)], stripe % 2 ? '#d4ad77' : '#754e41');
      }
    }
    const [sx, sy] = front(w / 2, 78);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.transform(1, .5, 0, 1, 0, 0);
    ctx.fillStyle = '#4b5945';
    ctx.fillRect(-w * 13.4, -10, w * 26.8, 20);
    ctx.strokeStyle = '#e5bf82';
    ctx.strokeRect(-w * 13.4 + 3, -7, w * 26.8 - 6, 14);
    text(ctx, 0, 0, style.name, 10, '#fff0ce');
    ctx.restore();
  }
  const eaves = height + 2;
  const apex = eaves + 34;
  const mid = h / 2;
  poly(ctx, [p(w + .25, -.27, eaves), p(w + .25, h + .27, eaves), p(w + .25, mid, apex)], style.side, '#734e43', 2.5);
  poly(ctx, [p(-.25, -.27, eaves), p(w + .25, -.27, eaves), p(w + .25, mid, apex), p(-.25, mid, apex)], style.shade, '#684936', 2);
  poly(ctx, [p(-.25, mid, apex), p(w + .25, mid, apex), p(w + .25, h + .27, eaves), p(-.25, h + .27, eaves)], style.roof, '#744b38', 2);
  for (let i = 0; i <= 24; i++) {
    const x = -.2 + i * (w + .4) / 24;
    line(ctx, [p(x, -.25, eaves), p(x, mid, apex), p(x, h + .25, eaves)], i % 4 === 0 ? '#edac795b' : '#4a3b3d4b', i % 4 === 0 ? 1.5 : .85);
  }
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    const roofY = mid + t * (h + .25 - mid);
    line(ctx, [p(-.24, roofY, apex - t * 34), p(w + .24, roofY, apex - t * 34)], '#593b3d58', 1.35);
  }
  line(ctx, [p(-.27, mid, apex), p(w + .27, mid, apex)], '#d49c70', 3);
  line(ctx, [p(-.25, h + .26, eaves), p(w + .25, h + .26, eaves)], '#553d31', 3);
}

function flora(ctx: Canvas, kind: string, variant: number) {
  const palm = kind === 'palm';
  const indoor = kind === 'plant' || kind === 'planter';
  const scale = indoor ? .45 : .87 + variant * .065;
  ctx.save();
  ctx.scale(scale, scale);
  oval(ctx, 8, 1, 36, 12, '#203a2c4a');
  if (indoor) {
    poly(ctx, [[-17,-9],[17,-9],[12,9],[-12,9]], '#a65a43');
    oval(ctx, 0, -9, 18, 6, '#d4865e');
    oval(ctx, 0, -10, 14, 4, '#725344');
  }
  line(ctx, [[-2,-2],[4,-24],[0,-54],[-5,-76]], '#77533d', palm ? 8 : 9);
  line(ctx, [[-3,-3],[2,-24],[-2,-54],[-7,-75]], '#c29162', 2.5);
  const leaves = ['#436a48', '#507b4f', '#6c9256', '#87a760', '#a1b96f', '#9caa53'];
  if (palm || indoor) {
    for (let i = 0; i < 9; i++) {
      const angle = i * .73 + variant;
      const dx = Math.cos(angle) * (36 + seed(i, variant) * 18);
      const dy = Math.sin(angle) * 22;
      const at = -70 - (i % 3) * 3;
      poly(ctx, [[-4,at],[dx * .58,at + dy - 13],[dx,at + dy + 12],[dx * .50,at + dy + 1]], leaves[i % leaves.length]);
      line(ctx, [[-4,at],[dx * .55,at + dy - 3],[dx,at + dy + 12]], '#c3b77691', 1.2);
    }
  } else {
    for (let i = 0; i < 20; i++) {
      const a = i * 2.399;
      const radius = Math.sqrt(i / 20);
      const x = Math.cos(a) * radius * 36;
      const y = -68 + Math.sin(a) * radius * 30;
      const leaf = ctx.createLinearGradient(x - 12, y - 17, x + 14, y + 14);
      leaf.addColorStop(0, leaves[(i + 3) % leaves.length]);
      leaf.addColorStop(1, leaves[i % 3]);
      oval(ctx, x, y, 16 + seed(i, variant) * 11, 13 + seed(variant, i) * 8, leaf);
    }
    for (let i = 0; i < 37; i++) {
      const x = (seed(i, 72) - .5) * 69;
      const y = -65 + (seed(73, i) - .5) * 55;
      if ((x / 40) ** 2 + ((y + 67) / 37) ** 2 < .94) line(ctx, [[x,y],[x + 2.5,y - 1.5]], i % 6 ? '#c5cc805e' : '#edc879', 1.7);
    }
  }
  ctx.restore();
}

function wall(ctx: Canvas, theme = 'kos') {
  const p = offset(-.52, -.52);
  const size = 9.04;
  const height = 132;
  const paper = theme === 'kos' ? '#ecd6aa' : theme === 'warung' ? '#dfba91' : '#dfcfad';
  const dark = theme === 'store' ? '#658275' : theme === 'warung' ? '#b76f54' : '#7f9671';
  const border = '#aa865f';
  const left = (t: number, z: number) => p(0, t, z);
  const right = (t: number, z: number) => p(t, 0, z);
  for (const [index, side] of [left, right].entries()) {
    const wash = ctx.createLinearGradient(...side(0,height), ...side(size,0));
    wash.addColorStop(0,index ? '#fff0d1' : paper);
    wash.addColorStop(.6,index ? paper : '#d8ba94');
    wash.addColorStop(1,index ? '#d8ba94' : '#b6977b');
    poly(ctx, [side(0, 0), side(size, 0), side(size, height), side(0, height)], wash, border, 1.4);
    ctx.save();
    ctx.beginPath(); [side(0,0),side(size,0),side(size,height),side(0,height)].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.closePath(); ctx.clip();
    for(let i=0;i<145;i++){
      const t=seed(i,index+30)*size,z=seed(index+31,i)*height;
      const [x,y]=side(t,z);
      oval(ctx,x,y,1+seed(i,17)*3,.6+seed(i,18),i%3?'#b08d6320':'#fff9e43c');
    }
    ctx.restore();
    poly(ctx, [side(0, 0), side(size, 0), side(size, 34), side(0, 34)], dark, border);
    line(ctx, [side(0, 34), side(size, 34)], '#ad875f', 3);
    line(ctx, [side(0, 5), side(size, 5)], '#735540', 6);
    line(ctx, [side(0, height), side(size, height)], '#fff0c8', 5);
    for (let i = 0; i < 13; i++) line(ctx, [side(i * .67 + .15, 6), side(i * .67 + .15, 31)], '#e9ddae47');
  }
  const frame = (side: (x: number, z: number) => V, start: number, end: number, from: number, to: number, color: string, frameColor?: string) =>
    poly(ctx, [side(start, from), side(end, from), side(end, to), side(start, to)], color, frameColor, 3);
  frame(right, 2.27, 5.12, 54, 115, '#70583f', '#d0a679');
  frame(right, 2.43, 4.96, 60, 109, '#92b4a3', '#5b6d54');
  frame(right, 2.5, 4.9, 61, 78, '#69865f');
  frame(right, 2.49, 4.92, 95, 107, '#bfd0a5');
  line(ctx, [right(3.69, 61), right(3.69, 109)], '#e1c598', 3);
  line(ctx, [right(2.45, 83), right(4.94, 83)], '#e1c598', 3);
  line(ctx, [right(2.22, 54), right(5.22, 54)], '#f8da9e', 4);
  // Painted window reflections and cloth folds give the room a layered, lived-in feel.
  poly(ctx,[right(2.54,105),right(3.04,105),right(2.54,75)],'#f7edd85e');
  poly(ctx,[right(3.84,103),right(4.18,103),right(3.84,84)],'#f7edd83c');
  if (theme === 'kos') {
    for (const x of [2.40, 4.99]) {
      frame(right, x - .23, x + .23, 55, 114, '#d2a75e');
      for(let fold=-2;fold<=2;fold++) line(ctx,[right(x+fold*.065,56),right(x+fold*.035,85),right(x+fold*.065,114)],fold%2?'#f3dcb5':'#b48e60',1.4);
    }
  }
  frame(left, 3.3, 4.38, 62, 103, '#efe0ba', '#77583e');
  frame(left, 3.49, 4.19, 67, 97, '#648373');
  frame(left, 4.7, 5.68, 69, 109, '#f2dbab', '#77583e');
  frame(left, 4.91, 5.47, 76, 102, '#b9674e');
  line(ctx, [left(6.6, 49), left(8.06, 49)], '#75533f', 4);
  const [x, y] = left(7.7, 51);
  floraAt(ctx, x, y);
}

function floraAt(ctx: Canvas, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(.72, .72);
  flora(ctx, 'plant', 2);
  ctx.restore();
}

function furniture(ctx: Canvas, object: WorldObject) {
  const { kind, w = 1, h = 1, variant = 0 } = object;
  const furniture = ['#d1a373', '#ab7954', '#866047'] as [string, string, string];
  const p = offset(-.42, -.42);
  const wood = '#704e3e';
  const top = (x: number, y: number, z: number) => p(x, y, z);
  oval(ctx, (w - h) * 16, (w + h) * 8 - 13, (w + h) * 13, (w + h) * 5, '#2c39323e');
  if (kind === 'bed') {
    box(ctx, p, 1.75, 2.70, 24, furniture, wood);
    box(ctx, offset(-.34, -.34, 24), 1.6, 2.53, 13, ['#ebdcb2', '#d5ba95', '#bc9d7a'], '#a6896a');
    box(ctx, offset(-.33, .52, 36), 1.57, 1.65, 5, ['#59816d', '#47705f', '#3a5e51'], '#405c4c');
    box(ctx, offset(-.33, 1.70, 41), 1.57, .26, 2, ['#e3bc72', '#9d7753', '#806a48']);
    box(ctx, offset(-.23, -.19, 37), 1.38, .58, 9, ['#f7e5b5', '#e4c89a', '#c8a884'], '#c4a680');
    box(ctx, offset(-.46, -.49), 1.83, .18, 58, furniture, wood);
    const blanket=offset(-.33,.52,42);
    for(let row=.12;row<1.61;row+=.22) line(ctx,[blanket(.08,row),blanket(.76,row+.025),blanket(1.49,row)],'#d0d4a55c',.85);
    for(let col=.2;col<1.52;col+=.25) line(ctx,[blanket(col,.08),blanket(col+.018,.8),blanket(col,1.57)],'#385e5750',.7);
    line(ctx,[blanket(.02,.02),blanket(.02,1.62),blanket(1.54,1.62)],'#e2c38b',1.5);
    const pillow=offset(-.23,-.19,47);
    line(ctx,[pillow(.1,.12),pillow(1.24,.12),pillow(1.24,.48)],'#fff0d0',1.6);
    return;
  }
  if (kind === 'slippers') {
    for (const x of [-5, 6]) {
      oval(ctx, x, 0, 4, 7, '#665a4f');
      oval(ctx, x, -1, 3.5, 3, '#d49a65');
    }
    return;
  }
  if (kind === 'bike') {
    for (const x of [-17, 22]) {
      oval(ctx, x + 2, x / 3 + 3, 8, 8, '#303632');
      oval(ctx, x + 2, x / 3 + 3, 4.8, 5, '#929483');
    }
    const paint = ['#b45744','#e0b46b','#527c77'][variant];
    poly(ctx, [[-17,-7],[-9,-18],[10,-18],[17,-5],[5,1],[-11,-1]], paint, '#4d493d', 2);
    line(ctx, [[17,2],[19,-20],[14,-27],[23,-26]], '#53564d', 3);
    line(ctx, [[-12,-20],[6,-21]], ink, 5);
    oval(ctx, 20, -17, 5, 3, '#f3d391');
    return;
  }
  if (kind === 'pole' || kind === 'flag') {
    const height = kind === 'flag' ? 95 : 126;
    line(ctx, [[0,0],[0,-height]], '#73604b', 4);
    line(ctx, [[-1,0],[-1,-height]], '#af9470', 1.5);
    if (kind === 'flag') {
      poly(ctx, [[1,-94],[15,-97],[36,-91],[36,-79],[15,-85],[1,-82]], '#b94d41');
      poly(ctx, [[1,-82],[15,-85],[36,-79],[36,-67],[15,-73],[1,-70]], '#f4dbc0');
    } else {
      line(ctx, [[-10,-113],[20,-122],[24,-116]], '#63594a', 3);
      oval(ctx, 24, -115, 5, 2.2, '#e7ca85');
      line(ctx, [[-11,-105],[0,-106],[9,-111]], '#776a51', 2);
    }
    return;
  }
  if (kind === 'gate' || kind === 'parkSign') {
    for (const x of [-26, 26]) line(ctx, [[x,3],[x,-55]], wood, 6);
    poly(ctx, [[-36,-66],[36,-66],[36,-42],[-36,-42]], '#526e4c', '#d5b77e', 2);
    text(ctx, 0, -54, kind === 'gate' ? 'MELATI' : 'TAMAN', 11, '#f3dbad');
    return;
  }
  if (kind === 'shelf' || kind === 'productShelf' || kind === 'dresser') {
    box(ctx, p, .8, h * .83, 68, furniture, wood);
    for (const z of [18, 39, 60]) {
      const a = top(.08, h * .83, z);
      const b = top(.75, h * .83, z);
      line(ctx, [a,b], '#e0b585', 2);
      for (let i = 0; i < 3; i++) {
        const [x, y] = top(.14 + i * .23, h * .82, z + 8);
        if (kind === 'dresser') line(ctx, [[x - 2,y],[x + 3,y + 1]], gold, 1.5);
        else {
          ctx.fillStyle = ['#bb684f', '#e5c07a', '#7b9d79'][(i + variant) % 3];
          ctx.fillRect(x - 2, y - 4, 5, 9);
          line(ctx, [[x - 2, y - 5], [x + 3, y - 4]], '#f4d9ab');
        }
      }
    }
    return;
  }
  const width = kind === 'coffeeTable' ? .82 : w - .13;
  const depth = kind === 'coffeeTable' ? .83 : h - .15;
  const height = kind === 'chair' ? 21 : kind === 'bench' ? 26 : kind === 'coffeeTable' ? 22 : 43;
  for (const x of [.10, width - .1]) for (const y of [.1, depth - .1]) {
    line(ctx, [top(x,y,0),top(x,y,height)], wood, 4.5);
  }
  if (['counter', 'kitchen', 'stove'].includes(kind)) box(ctx, p, width, depth, height - 6, furniture, wood);
  const tabletop: [string, string, string] = kind === 'stove' ? ['#8b9990', '#636b64', '#38443f'] : furniture;
  box(ctx, offset(-.48, -.48, height - 7), width + .11, depth + .11, 8, tabletop, wood);
  if(kind!=='stove') {
    const grain=offset(-.48,-.48,height+1);
    for(let j=.09;j<depth;j+=.13) {
      const bend=(seed(Math.round(j*100),variant)-.5)*.08;
      line(ctx,[grain(.08,j),grain(width*.4,j+bend),grain(width*.67,j-bend),grain(width-.03,j)],j%2>.5?'#8a5e4038':'#f5d3a35e',.75);
    }
  }
  if (kind === 'desk') {
    box(ctx, offset(-.19, -.22, height), .60, .45, 3, ['#5e806d', '#426853', '#3f6551']);
    box(ctx, offset(.76, -.08, height), .57, .42, 3, ['#e5d5af', '#b8926a', '#a67f60']);
    const [x, y] = top(1.47, .22, height + 2);
    line(ctx, [[x,y],[x,y - 20],[x - 7,y - 28]], wood, 2);
    oval(ctx, x - 7, y - 28, 7, 4, gold);
  } else if (kind === 'kitchen' || kind === 'stove') {
    const [x, y] = top(.42, .46, height);
    oval(ctx, x, y, 10, 5, '#57564b');
    oval(ctx, x, y - 3, 8, 4, '#9b9b80');
    oval(ctx, x, y - 4, 2, 1.6, '#473e38');
  } else if (kind === 'counter') {
    box(ctx, offset(.12, -.15, height), .60, .43, 10, ['#788f73','#4a6253','#46554a']);
    box(ctx, offset(1.53, -.14, height), .48, .36, 4, ['#e8dabb','#b99b74','#9d7f57']);
  } else if (kind === 'coffeeTable') {
    const [x, y] = top(.28, .31, height);
    oval(ctx, x, y, 8, 4, '#e4c991');
    oval(ctx, x, y - 3, 4.5, 4, '#d6c786');
    oval(ctx, x, y - 4, 3.1, 2, '#715540');
  }
}

type Style = { shirt: string; shade: string; hair: string; skin: string; trousers: string };
const characters: Record<string, Style> = {
  'player-female': { shirt: '#cf8066', shade: '#a75a4d', hair: '#34292c', skin: '#db9b6f', trousers: '#46665c' },
  player: { shirt: '#e3a54e', shade: '#b7753d', hair: '#352b30', skin: '#db9b6f', trousers: '#46665c' },
  landlord: { shirt: '#6e9071', shade: '#4a7058', hair: '#625f51', skin: '#b98761', trousers: '#52654d' },
  gardener: { shirt: '#cf8066', shade: '#a75a4d', hair: '#302e39', skin: '#cb8e62', trousers: '#536849' },
  recruiter: { shirt: '#77958c', shade: '#52766d', hair: '#7c5556', skin: '#e6a77b', trousers: '#485b64' },
  sari: { shirt: '#c3785f', shade: '#a45242', hair: '#8b7247', skin: '#d69a71', trousers: '#6d5350' },
  merchant: { shirt: '#8d9c54', shade: '#6f783f', hair: '#362f34', skin: '#ba835e', trousers: '#485e65' },
  customer: { shirt: '#86a6ab', shade: '#59838b', hair: '#342d37', skin: '#d1956e', trousers: '#69554d' },
};

function person(ctx: Canvas, style: Style, direction: number, frame: number, longHair = false) {
  const rear = direction >= 2;
  const mirror = direction === 1 || direction === 2;
  const walking = frame > 0 && frame <= 8;
  const step = walking ? Math.sin((frame - 1) * Math.PI / 4) * 5 : 0;
  const bounce = walking ? Math.cos((frame - 1) * Math.PI / 2) * 1.5 : frame === 10 ? 1 : 0;
  if (mirror) ctx.scale(-1, 1);
  const soft = ctx.createRadialGradient(0,1,1,0,1,17);
  soft.addColorStop(0,'#34473d66'); soft.addColorStop(1,'#34473d00');
  oval(ctx, 0, 1, 17, 7, soft);
  const leg = (x: number, stride: number) => {
    line(ctx, [[x,-21 + bounce],[x + stride*.5,-12],[x + stride,-3]], style.trousers, 7);
    oval(ctx, x + stride + 1, -3, 5.7, 3.3, '#443a36');
  };
  leg(-4, -step); leg(5, step);
  poly(ctx, [[-10,-40 + bounce],[6,-43 + bounce],[12,-33],[8,-19],[-8,-19],[-12,-29]], style.shirt, '#694c3e', 1.2);
  poly(ctx, [[3,-40],[10,-37],[11,-30],[7,-21],[1,-22]], style.shade);
  line(ctx, [[-10,-34],[-13,-26],[-10 - step*.7,-21]], style.shade, 5.5);
  line(ctx, [[-10 - step*.7,-22],[-9 - step*.7,-20]], style.skin, 4.3);
  line(ctx, [[9,-34],[13,-27],[12 + step*.6,-22]], style.shirt, 5);
  oval(ctx, 12 + step*.6, -21, 2.6, 3.1, style.skin);
  if (rear) {
    oval(ctx, 0, -30, 6.2, 9.4, '#6c7650');
    line(ctx, [[-5,-31],[5,-31]], '#b6a765', 1.6);
  } else {
    line(ctx, [[-4,-34],[-2,-23]], '#f3c87d', 1.4);
    oval(ctx, 4, -31, 2.1, 1.5, gold);
  }
  if (longHair) oval(ctx, 0, -39 + bounce, 13, 19, style.hair);
  const hair = ctx.createLinearGradient(-10,-60,10,-40);
  hair.addColorStop(0,'#685044'); hair.addColorStop(1,style.hair);
  oval(ctx, 0, -47 + bounce, 11.9, 11.7, hair);
  if (!rear) {
    const skin=ctx.createRadialGradient(-2,-50+bounce,1,3,-45+bounce,13);
    skin.addColorStop(0,'#f1c6a1'); skin.addColorStop(1,style.skin);
    oval(ctx, 2, -45 + bounce, 9.7, 10.5, skin);
    oval(ctx, -2, -41 + bounce, 2.6, 1.3, '#c9827066');
    oval(ctx, -7, -45 + bounce, 2.7, 3.1, style.skin);
    poly(ctx, [[-11,-49 + bounce],[-8,-57 + bounce],[2,-61 + bounce],[9,-56 + bounce],[11,-50 + bounce],[4,-51 + bounce],[-2,-47 + bounce],[-5,-50 + bounce],[-8,-43 + bounce]], style.hair);
    oval(ctx, .6, -45 + bounce, 1.2, 1.6, '#43342e');
    oval(ctx, 8.4, -46 + bounce, 1.1, 1.5, '#43342e');
    line(ctx, [[4,-40 + bounce],[7,-40.5 + bounce]], '#904f43');
  } else {
    line(ctx, [[-8,-50],[-2,-55],[5,-54]], '#b489656f', 1.2);
    oval(ctx, 9, -44 + bounce, 2.5, 3, style.skin);
  }
}

export function personTexture(scene: Phaser.Scene, name: string, direction = 0, frame = 0) {
  const key = [name, direction, frame].join('-');
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 46, 76)!;
    tex.context.translate(23, 68);
    person(tex.context, characters[name] ?? characters.player, direction, frame, name === 'player-female');
    tex.refresh();
  }
  return key;
}

export function objectSprite(scene: Phaser.Scene, object: WorldObject) {
  const pos = project(object.x, object.y);
  if (object.art) return scene.add.image(pos.x, pos.y, personTexture(scene, object.art)).setOrigin(.5, 68 / 76).setDepth(pos.y * 10 + 2);
  const painted = paintedSprite(scene, object.kind);
  if (painted && (object.kind === 'tree' || object.kind in buildings)) {
    const tree = object.kind === 'tree';
    const scale = tree ? .5 * (.88 + (object.variant ?? 0) * .07) : .5;
    return scene.add.image(pos.x,pos.y,painted).setOrigin(.5, tree ? 142/206 : 207/360).setScale(scale)
      .setDepth((pos.y + ((object.w ?? 1) + (object.h ?? 1) - 2) * 16) * 10 + 3);
  }
  const isWall = object.kind === 'walls';
  const large = object.kind in buildings;
  const key = [object.kind, object.w, object.h, object.theme, object.variant].join('-');
  const width = isWall ? 640 : large ? 390 : 210;
  const height = isWall ? 330 : large ? 340 : 206;
  const center = isWall ? 151 : large ? 207 : 142;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, width, height)!;
    tex.context.translate(width / 2, center);
    if (isWall) wall(tex.context, object.theme);
    else if (large) building(tex.context, object);
    else if (['palm', 'tree', 'plant', 'planter'].includes(object.kind)) flora(tex.context, object.kind, object.variant ?? 0);
    else furniture(tex.context, object);
    tex.refresh();
  }
  return scene.add.image(pos.x, pos.y, key).setOrigin(.5, center / height)
    .setDepth(isWall ? -1 : (pos.y + ((object.w ?? 1) + (object.h ?? 1) - 2) * 16) * 10 + 3);
}
