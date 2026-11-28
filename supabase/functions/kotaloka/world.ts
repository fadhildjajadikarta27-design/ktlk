import seed from '../_shared/maps.json' with { type: 'json' };
import { mapIds, parseMap, type World } from '../_shared/world.ts';

export const world = Object.fromEntries(mapIds.map((id) => [id, parseMap(id, seed[id])])) as World;
