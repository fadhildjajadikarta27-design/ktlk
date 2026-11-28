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
  return {
    id, width: tiled.width, height: tiled.height, ground: tiles('ground'), decals: tiles('decals'), blocked: tiles('obstacles'),
    decor: objects('decor'), actions: [...objects('interactive'), ...objects('portals')],
    foreground: objects('foreground'), spawn: objects('spawn')[0],
  };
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
