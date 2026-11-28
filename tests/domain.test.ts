import { parseCommand } from '../supabase/functions/kotaloka/command';
import { publicJobs, careerDefinition } from '../supabase/functions/_shared/careers';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuote, LocalBackend, storageKey, VersionConflict } from '../src/domain/backend';
import { apply, initial, rentGraceLeft, rules, scoreShift, stations, taskData, shiftStation, shiftLength, type State, type Action } from '../supabase/functions/_shared/game';
import { approach, canStep, mapIds, parseMap, pathfind, project, recover, unproject, walkable, type MapId, type World } from '../supabase/functions/_shared/world';

const world = Object.fromEntries(mapIds.map((id) => [
  id, parseMap(id, JSON.parse(readFileSync(new URL('../public/maps/' + id + '.tmj', import.meta.url), 'utf8'))),
])) as World;

describe('isometric world', () => {
  it('round trips positive, negative, and fractional projections', () => {
    for (const point of [{ x: 1, y: 1 }, { x: 47, y: 34 }, { x: -3, y: 2.5 }]) {
      const screen = project(point.x, point.y);
      expect(unproject(screen.x, screen.y)).toEqual(point);
    }
  });

  it('routes to every object and validates every portal destination', () => {
    for (const map of Object.values(world)) {
      expect(walkable(map, map.spawn)).toBe(true);
      for (const object of map.actions) {
        const route = approach(map, map.spawn, object);
        expect(route, map.id + ':' + object.key).toBeDefined();
        let from = { x: map.spawn.x, y: map.spawn.y };
        for (const to of route ?? []) {
          expect(canStep(map, from, to)).toBe(true);
          expect(walkable(map, to)).toBe(true);
          from = to;
        }
        if (object.target) expect(walkable(world[object.target], { x: object.tx!, y: object.ty! })).toBe(true);
      }
    }
  });

  it('rejects wall, furniture and invalid destinations and recovers to the spawn', () => {
    const map = world.kos;
    expect(pathfind(map, map.spawn, { x: 3, y: 2 })).toBeUndefined();
    expect(pathfind(map, map.spawn, { x: 1, y: 8 })).toBeUndefined();
    expect(pathfind(map, map.spawn, { x: 9, y: 9.1 })).toBeUndefined();
    expect(recover(map, { x: -1, y: 666 })).toEqual({ x: 6, y: 6 });
  });
});

describe('economy and shift', () => {
  let state: State;
  let id: number;

  beforeEach(() => { state = initial(world); id = 0; });
  function act(action: Action) {
    const result = apply(state, action, world, 'request-' + ++id, 1000 + state.active * 1000);
    state = result.state;
    return result.feedback;
  }
  function at(map: MapId, x: number, y: number) { state = { ...state, location: { map, x, y } }; }
  function interact(object: string, action: Extract<Action, { type: 'interact' }>['action']) { return act({ type: 'interact', object, action }); }
  function start() {
    at('job', 5, 4);
    interact('job-desk', 'apply');
    expect(state.application).toBe('accepted');
    at('warung', 6, 4);
    interact('work', 'start');
  }
  function task(choice?: string) {
    const shift = state.shift!;
    const station = stations[shift.ordinal];
    const object = world.warung.actions.find(({ key }) => station === key)!;
    at('warung', object.x, object.y);
    return act({ type: 'task', station, choice: choice ?? taskData(shift).correct, shift: shift.id, ordinal: shift.ordinal });
  }

  it('grants integer KC once and requires proximity and a valid shift', () => {
    expect(state.balance).toBe(500000);
    expect(state.ledger).toHaveLength(1);
    expect(() => interact('job-desk', 'apply')).toThrow('Dekati');
    expect(() => act({ type: 'step', location: { map: 'kos', x: 9, y: 8 } })).toThrow('Jalur');
    at('warung', 6, 4);
    expect(() => interact('work', 'start')).toThrow('Daftar');
    start();
    expect(state.energy).toBe(85);
    expect(() => interact('work', 'start')).toThrow('berjalan');
    expect(() => act({ type: 'task', station: 'order', choice: 'Mi Goreng', shift: state.shift!.id, ordinal: 0 })).toThrow('Dekati');
  });

  it('pays a full wage once on the sixth valid task and applies a cooldown', () => {
    start();
    const shift = state.shift!.id;
    for (let index = 0; index < stations.length; index++) task();
    expect(state.balance).toBe(575000);
    expect(state.xp).toBe(60);
    expect(state.lastShift).toEqual({ status: 'completed', tasks: 6, wage: 75000, xp: 60 });
    expect(() => act({ type: 'task', station: 'restock', choice: 'Mi', shift, ordinal: 5 })).toThrow('sudah berubah');
    expect(state.ledger.filter((entry) => entry.reason === 'wage')).toHaveLength(1);
    at('warung', 6, 4);
    expect(() => interact('work', 'start')).toThrow('jeda');
  });

  it('scores mistakes, settles expired partial work, and enforces the rolling cap', () => {
    start();
    expect(task('invalid')).toMatch('kurang tepat');
    expect(state.shift?.ordinal).toBe(0);
    task();
    const score = scoreShift(1, 1);
    state = {
      ...state, active: rules.shiftDuration - 1,
      ledger: [...state.ledger, { id: 'prior-wage', reason: 'wage', delta: rules.dailyCap - 20, after: state.balance, at: 0 }],
    };
    act({ type: 'tick', seconds: 1 });
    expect(state.lastShift).toEqual({ status: 'expired', tasks: 1, wage: 20, xp: score.xp });
    expect(scoreShift(0, 0).wage).toBe(0);
    expect(scoreShift(6, 999).wage).toBe(56250);
  });

  it('drains hunger only during play, debits food, and handles insufficient KC', () => {
    state = { ...state, active: 299, satiety: 54 };
    act({ type: 'tick', seconds: 1 });
    expect(state.satiety).toBe(49);
    expect(() => act({ type: 'tick', seconds: 500 })).toThrow('tidak valid');
    at('warung', 8, 4);
    interact('warung-food', 'buy');
    expect(state.satiety).toBe(84);
    expect(state.balance).toBe(485000);
    state = { ...state, balance: 0, satiety: 0 };
    expect(() => interact('warung-food', 'buy')).toThrow('tidak cukup');
    interact('warung-food', 'meal');
    expect(state.satiety).toBe(35);
    expect(state.balance).toBe(0);
  });

  it('recovers energy with rest and sleep and processes rent without lockout', () => {
    at('kos', 5, 4);
    state = { ...state, energy: 10, satiety: 41, clock: rules.day * 6 };
    interact('bed', 'rest');
    for (let i = 0; i < 60; i++) act({ type: 'tick', seconds: 1 });
    expect(state.energy).toBe(45);
    interact('bed', 'sleep');
    expect(state.energy).toBe(100);
    expect(state.clock).toBe(rules.day * 7);
    expect(state.satiety).toBe(41);
    expect(state.balance).toBe(150000);
    state = { ...state, clock: rules.day * 13 };
    interact('bed', 'sleep');
    expect(state.balance).toBe(150000);
    expect(state.rentDue).toBe(14);
    expect(rentGraceLeft(state)).toBe(2);
    interact('bed', 'sleep');
    expect(rentGraceLeft(state)).toBe(1);
    interact('bed', 'sleep');
    expect(rentGraceLeft(state)).toBe(0);
  });
});

describe('local command and quote contracts', () => {
  it('commits ledger and state as one snapshot, survives reload and rejects replay mutation', async () => {
    const entries = new Map<string, string>();
    entries.set(storageKey, JSON.stringify({ state: { ...initial(world), location: { map: 'warung', x: 8, y: 4 }, satiety: 35 }, requests: {} }));
    const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
    const local = new LocalBackend(world, storage);
    const command = { requestId: 'unique', expectedVersion: 0, action: { type: 'interact', object: 'warung-food', action: 'buy' } } as const;
    expect((await local.command(command)).state.balance).toBe(485000);
    const reload = new LocalBackend(world, storage);
    expect(reload.load().location.map).toBe('warung');
    const replay = await reload.command(command);
    expect(replay.state.balance).toBe(485000);
    expect(replay.state.ledger).toHaveLength(2);
    await expect(reload.command({ ...command, action: { type: 'phone' } })).rejects.toThrow('telah dipakai');
    await expect(reload.command({ ...command, requestId: 'different' })).rejects.toBeInstanceOf(VersionConflict);
  });

  it('does not apply an economic update when writing the snapshot fails', async () => {
    const saved = JSON.stringify({ state: { ...initial(world), location: { map: 'warung', x: 8, y: 4 }, satiety: 35 }, requests: {} });
    const local = new LocalBackend(world, { getItem: () => saved, setItem: () => { throw new Error('quota'); } });
    await expect(local.command({ requestId: 'bad', expectedVersion: 0, action: { type: 'interact', object: 'warung-food', action: 'buy' } })).rejects.toThrow('quota');
    expect(local.load().balance).toBe(500000);
    expect(local.load().ledger).toHaveLength(1);
  });

  it('calculates a fixed IDR quote with expiry and rejects bad quantity and stock', () => {
    const data = { productId: 'tote', variantId: 'forest', quantity: 2 };
    expect(demoQuote(data, 100, 'DEMO-TEST')).toMatchObject({
      subtotal: 178000, shipping: 15000, total: 193000, currency: 'IDR', mode: 'demo', expiresAt: 1800100,
    });
    for (const quantity of [0, 1.5, 9, NaN]) expect(() => demoQuote({ ...data, quantity }, 0, 'DEMO')).toThrow('stok');
    expect(() => demoQuote({ productId: 'cup', variantId: 'clay', quantity: 1 }, 0, 'DEMO')).toThrow('stok');
  });
});

 describe('character creation', () => {
  it('saves a valid profile once and rejects invalid names and repeat creation', () => {
    const before = initial(world);
    const action = {type:'character',name:'Rara Melati',gender:'female'} as const;
    const after = apply(before,action,world,'character',0).state;
    expect(after.character).toEqual({name:'Rara Melati',gender:'female'});
    expect(after.balance).toBe(before.balance);
    expect(() => apply(after,action,world,'repeat',0)).toThrow();
    expect(() => apply(before,{...action,name:'<script>'},world,'bad',0)).toThrow();
  });
});

describe('V2 city and public careers', () => {
  it('preserves the original spawn and reserves 64 brand plots outside public workplaces', () => {
    const map = world.district;
    expect([map.width,map.height]).toEqual([192,192]);
    expect(map.spawn).toMatchObject({x:20,y:21});
    const plots = map.actions.filter(a=>a.key.startsWith('merchant-plot-'));
    expect(plots).toHaveLength(64);
    expect(plots.every(a=>a.kind==='locked' && !a.target)).toBe(true);
    for (const job of publicJobs) {
      expect(job.x).toBeLessThan(48);
      expect(approach(map,map.spawn,map.actions.find(a=>a.key==='work-'+job.id)!)).toBeDefined();
    }
  });
  for (const job of publicJobs) {
    it('validates and pays '+job.id+' once, tracking separate career XP', () => {
      let state: State = {...initial(world), location:{map:'district',x:job.x,y:job.y}};
      const command = (action: Action, id: string) => { state=apply(state,action,world,id,1000).state; };
      command({type:'interact',object:'work-'+job.id,action:'start'},'start');
      const shiftId = state.shift!.id;
      expect(state.shift?.career).toBe(job.id);
      expect(()=>command({type:'task',station:shiftStation(state.shift!),choice:taskData(state.shift!).correct,shift:shiftId,ordinal:0},'far')).toThrow('Dekati');
      const length=shiftLength(state.shift!);
      const first=state.shift!;
      expect(()=>command({type:'task',station:shiftStation(first),choice:taskData(first).correct,shift:shiftId,ordinal:1},'out-of-order')).toThrow('sudah berubah');
      for(let i=0;i<length;i++){
        const shift=state.shift!;
        const station=shiftStation(shift);
        const object=world.district.actions.find(a=>a.key===station)!;
        state={...state,location:{map:'district',x:object.x,y:object.y}};
        command({type:'task',station,choice:taskData(shift).correct,shift:shiftId,ordinal:i},'task-'+i);
      }
      expect(state.balance).toBe(500000+careerDefinition(job.id)!.wage);
      expect(state.careers?.[job.id]).toEqual({xp:60,shifts:1});
      const settled=state;
      expect(()=>command({type:'task',station:`career-${job.id}-${length-1}`,choice:'retry',shift:shiftId,ordinal:length-1},'replay')).toThrow('sudah berubah');
      expect(state).toBe(settled);
      expect(state.ledger.filter(e=>e.reason==='wage')).toHaveLength(1);
    });
  }
});

describe('career command validation',()=> {
  const requestId='a0000000-0000-4000-8000-000000000001';
  const shift='a0000000-0000-4000-8000-000000000002';
  const parse=(station:string,ordinal:number)=>parseCommand({requestId,expectedVersion:0,action:{type:'task',station,ordinal,shift,choice:'test'}});
  it('accepts valid stations for all public careers and rejects unknown station keys',()=> {
    for(const job of publicJobs) for(let i=0;i<job.tasks.length;i++) expect(parse('career-'+job.id+'-'+i,i)).toBeDefined();
    for(const station of ['career-unknown-0','career-cleaning-3','merchant-plot-61-61']) expect(parse(station,0)).toBeUndefined();
    expect(parse('career-cleaning-0',-1)).toBeUndefined();
  });
});
