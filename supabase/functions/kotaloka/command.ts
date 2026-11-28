import { validCharacterName, stations, type Action, type Command, type Station } from '../_shared/game.ts';
import { publicJobs } from '../_shared/careers.ts';
import { mapIds, type MapId } from '../_shared/world.ts';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const careerStations = new Set<string>(publicJobs.flatMap(job => job.tasks.map((_, i) => `career-${job.id}-${i}`)));
const interaction = ['enter', 'talk', 'apply', 'start', 'buy', 'meal', 'rest', 'sleep', 'inspect'] as const;

type ClientAction = Exclude<Action, { type: 'tick' }> | { type: 'tick' };
export type ClientCommand = Omit<Command, 'action'> & { action: ClientAction };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function parseCommand(input: unknown): ClientCommand | undefined {
  const { requestId, expectedVersion, action } = record(input);
  if (typeof requestId !== 'string' || !uuid.test(requestId) || typeof expectedVersion !== 'number' ||
    !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) return;
  const data = record(action);
  const parsed = parseAction(data);
  if (parsed) return { requestId, expectedVersion, action: parsed };
}

function parseAction(data: Record<string, unknown>): ClientAction | undefined {
  const { type } = data;
  switch (type) {
    case 'tick':
    case 'phone':
    case 'skip':
      return { type };
    case 'character': {
      if (typeof data.name === 'string' && validCharacterName(data.name) && (data.gender === 'male' || data.gender === 'female')) return { type, name: data.name, gender: data.gender };
      return;
    }
    case 'step': {
      const { map, x, y } = record(data.location);
      if (mapIds.includes(map as MapId) && typeof x === 'number' && typeof y === 'number' &&
        Number.isSafeInteger(x) && Number.isSafeInteger(y)) return { type, location: { map: map as MapId, x, y } };
      return;
    }
    case 'interact': {
      const action = data.action as typeof interaction[number];
      if (typeof data.object === 'string' && data.object.length <= 32 && interaction.includes(action)) return { type, object: data.object, action };
      return;
    }
    case 'task': {
      const station = data.station as Station;
      const { shift, ordinal, choice } = data;
      if ((stations.some(s=>s===station) || (typeof station === 'string' && careerStations.has(station))) && typeof shift === 'string' && uuid.test(shift) &&
        typeof ordinal === 'number' && Number.isInteger(ordinal) && ordinal >= 0 && ordinal < stations.length &&
        typeof choice === 'string' && choice.length <= 64) return { type, station, shift, ordinal, choice };
      return;
    }
    case 'preference':
      if ((data.key === 'reducedMotion' || data.key === 'sound') && typeof data.value === 'boolean') {
        return { type, key: data.key, value: data.value };
      }
  }
}
