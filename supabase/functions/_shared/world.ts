import { publicJobs } from './careers.ts';
export const mapIds = ['kos', 'district', 'job', 'warung', 'store'] as const;
export type MapId = typeof mapIds[number];
export type Point = { x: number; y: number };
export type Location = Point & { map: MapId };
export type WorldObject = Point & {
  id: number; kind: string; key: string; label: string; art?: string;
  target?: MapId; tx?: number; ty?: number; w?: number; h?: number;
  variant?: number; theme?: string; product?: string;
};
export type MapData = {
  id: MapId; width: number; height: number; ground: number[]; decals: number[];
  blocked: number[]; decor: WorldObject[]; actions: WorldObject[]; foreground: WorldObject[]; spawn: Point;
};
export type World = Record<MapId, MapData>;

type TiledLayer = {
  name: string; data?: number[];
  objects?: { id: number; x: number; y: number; type: string; name: string; properties?: { name: string; value: string | number | boolean }[] }[];
};
export type TiledMap = { width: number; height: number; layers: TiledLayer[] };

export const mapNames: Record<MapId, string> = {
  kos: 'Kos Melati', district: 'Kampung Melati', job: 'Bursa Kerja', warung: 'Warung Bu Sari', store: 'Toko Rona',
};

export function parseMap(id: MapId, tiled: TiledMap): MapData {
  const tiles = (name: string) => tiled.layers.find((layer) => layer.name === name)?.data ?? [];
  const objects = (name: string): WorldObject[] => (tiled.layers.find((layer) => layer.name === name)?.objects ?? []).map((object) => ({
    id: object.id, kind: object.type, key: object.type, label: object.name,
    x: (object.x - 16) / 32, y: (object.y - 16) / 32,
    ...Object.fromEntries((object.properties ?? []).map((property) => [property.name, property.value])),
  }));
  const parsed: MapData = {
    id, width: tiled.width, height: tiled.height, ground: tiles('ground'), decals: tiles('decals'), blocked: tiles('obstacles'),
    decor: objects('decor'), actions: [...objects('interactive'), ...objects('portals')],
    foreground: objects('foreground'), spawn: objects('spawn')[0],
  };
  return id === 'district' && parsed.width === 48 ? expandDistrict(parsed) : parsed;
}

export function project(x: number, y: number): Point {
  return { x: (x - y) * 32, y: (x + y) * 16 };
}

export function unproject(x: number, y: number): Point {
  return { x: (x / 32 + y / 16) / 2, y: (y / 16 - x / 32) / 2 };
}

export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const directions: readonly Point[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];

export function walkable(map: MapData, { x, y }: Point): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height && !map.blocked[y * map.width + x];
}

export function canStep(map: MapData, from: Point, to: Point): boolean {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (!walkable(map, from) || !walkable(map, to) || Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
  return !dx || !dy || (walkable(map, { x: from.x + dx, y: from.y }) && walkable(map, { x: from.x, y: from.y + dy }));
}
const routeDirections = [...directions, {x:1,y:1},{x:1,y:-1},{x:-1,y:1},{x:-1,y:-1}];
const screenDistance = (a: Point, b: Point) => Math.hypot((a.x-b.x-a.y+b.y)*32, (a.x-b.x+a.y-b.y)*16);

export function recover(map: MapData, point: Point): Point {
  return walkable(map, point) ? { x: point.x, y: point.y } : { x: map.spawn.x, y: map.spawn.y };
}

export function inRange(map: MapData, position: Point, object: WorldObject): boolean {
  return distance(position, object) <= (walkable(map, object) ? 0 : 1);
}

export function pathfind(map: MapData, start: Point, end: Point): Point[] | undefined {
  if (!walkable(map, start) || !walkable(map, end)) return undefined;
  if (samePoint(start, end)) return [];
  const key = ({ x, y }: Point) => y * map.width + x;
  const startKey = key(start);
  const endKey = key(end);
  const open = new Map([[startKey, { ...start, cost: 0, estimate: screenDistance(start, end) }]]);
  const costs = new Map([[startKey, 0]]);
  const parents = new Map<number, number>();
  while (open.size) {
    let best = open.values().next().value!;
    for (const candidate of open.values()) {
      if (candidate.estimate < best.estimate || (candidate.estimate === best.estimate && candidate.cost > best.cost)) best = candidate;
    }
    const index = key(best);
    if (index === endKey) {
      const path: Point[] = [];
      for (let at = index; at !== startKey; at = parents.get(at)!) path.push({ x: at % map.width, y: Math.floor(at / map.width) });
      return path.reverse();
    }
    open.delete(index);
    for (const direction of routeDirections) {
      const next = { x: best.x + direction.x, y: best.y + direction.y };
      const nextKey = key(next);
      const cost = best.cost + screenDistance(best, next);
      if (!canStep(map, best, next) || cost >= (costs.get(nextKey) ?? Infinity)) continue;
      costs.set(nextKey, cost);
      parents.set(nextKey, index);
      open.set(nextKey, { ...next, cost, estimate: cost + screenDistance(next, end) });
    }
  }
  return undefined;
}

export function approach(map: MapData, start: Point, object: WorldObject): Point[] | undefined {
  if (walkable(map, object)) return pathfind(map, start, object);
  const paths = directions.map(({ x, y }) => pathfind(map, start, { x: object.x + x, y: object.y + y }));
  return paths.filter((path): path is Point[] => path !== undefined).sort((a, b) => a.length - b.length)[0];
}

export function findAction(world: World, key: string): { map: MapId; object: WorldObject } | undefined {
  for (const map of mapIds) {
    const object = world[map].actions.find((candidate) => candidate.key === key);
    if (object) return { map, object };
  }
}

export function waypoint(world: World, current: MapId, key: string): WorldObject | undefined {
  const target = findAction(world, key);
  if (!target) return undefined;
  if (target.map === current) return target.object;
  const next = current === 'district' ? target.map : 'district';
  return world[current].actions.find((object) => object.target === next);
}

/** Shared deterministic expansion: same collision grid on client and server.
 * Original coordinates and portal destinations remain unchanged.
 */
export function expandDistrict(old: MapData): MapData {
  const size = 192;
  const ground = new Array<number>(size * size);
  const blocked = new Array<number>(size * size);
  const decals = new Array<number>(size * size).fill(0);
  const decor = [...old.decor];
  const actions = [...old.actions];
  let id = 100000;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (x < old.width && y < old.height) {
      const j = y * old.width + x;
      ground[i] = old.ground[j] ?? 0;
      blocked[i] = old.blocked[j] ?? 0;
      decals[i] = old.decals[j] ?? 0;
      continue;
    }
    const road = [23,55,87,119,151,183].some(n => Math.abs(x-n)<=1 || Math.abs(y-n)<=1);
    const sidewalk = [23,55,87,119,151,183].some(n => Math.abs(x-n)===2 || Math.abs(y-n)===2);
    const edge = x<2 || y<2 || x>=size-2 || y>=size-2;
    ground[i] = edge ? 9 : road ? 3 : sidewalk ? 4 : (x*7+y*3)%9<3 ? 2 : 1;
    blocked[i] = Number(edge);
  }
  for (const job of publicJobs) {
    for(let dy=0;dy<6;dy++) for(let dx=0;dx<8;dx++) ground[(job.y+dy)*size+job.x+dx]=4;
    actions.push({id:id++,kind:'work',key:'work-'+job.id,label:job.place,x:job.x,y:job.y});
    job.tasks.forEach((task,i)=>actions.push({id:id++,kind:'station',key:'career-'+job.id+'-'+i,label:task.title,x:job.x+2+i*2,y:job.y+3}));
  }
  // Reserve separated storefront plots; no fictional merchant is represented as a real brand.
  for (let y=61;y<=173;y+=16) for(let x=61;x<=173;x+=16) {
    const key = 'merchant-plot-'+x+'-'+y;
    for(let dy=0;dy<7;dy++) for(let dx=0;dx<8;dx++) {
      const i=(y+dy)*size+x+dx;
      if(ground[i]===3 || ground[i]===4) continue;
      ground[i]=4;
    }
    actions.push({id:id++,kind:'locked',key,label:'Kavling Brand',x:x+3,y:y+3});
  }
  for(let y=50;y<190;y+=12) for(let x=50;x<190;x+=12) {
    const i=y*size+x;
    if(ground[i]!==1 && ground[i]!==2) continue;
    if(actions.some(a=>Math.abs(a.x-x)<6 && Math.abs(a.y-y)<6)) continue;
    decor.push({id:id++,kind:'tree',key:'tree-'+x+'-'+y,label:'Pohon',x,y,variant:(x+y)%4});
    blocked[i]=1;
  }
  return {...old,width:size,height:size,ground,blocked,decals,decor,actions};
}
