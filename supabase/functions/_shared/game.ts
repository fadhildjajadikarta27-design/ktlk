import { careerDefinition, publicJob, careerRank, type CareerProgress, type CareerId } from './careers.ts';
import { type Location, type World, type WorldObject, canStep, inRange, walkable } from './world.ts';

export const rules = {
  startingKC: 500000, foodPrice: 15000, day: 1800, hungerPeriod: 300, hungerDrop: 5,
  shiftDuration: 240, shiftEnergy: 15, shiftWage: 75000, shiftXP: 60, shiftCooldown: 30,
  dailyCap: 1200000, restTime: 60, restEnergy: 35, rentPrice: 350000, rentInterval: 7, rentGrace: 2,
} as const;

export const orders = [
  { name: 'Nasi Telur', ingredient: 'Nasi & telur', price: 15000, stock: 'Telur' },
  { name: 'Mi Goreng', ingredient: 'Mi & sayur', price: 12000, stock: 'Mi' },
  { name: 'Roti Bakar', ingredient: 'Roti & selai', price: 10000, stock: 'Roti' },
] as const;
export const stations = ['order', 'retrieve', 'prepare', 'serve', 'checkout', 'restock'] as const;
export type Station = typeof stations[number] | `career-${CareerId}-${number}`;
export function shiftStation(shift: Shift): Station { return shift.career && shift.career !== 'shopkeeper' ? `career-${shift.career}-${shift.ordinal}` : stations[shift.ordinal]; }
export function shiftLength(shift: Shift) { return publicJob(shift.career)?.tasks.length ?? stations.length; }
export function shiftDuration(shift: Shift) { return careerDefinition(shift.career)?.duration ?? rules.shiftDuration; }

export interface Shift {
  id: string; seed: number; started: number; ordinal: number; mistakes: number; career?: CareerId;
}
export interface LedgerEntry {
  id: string; reason: 'grant' | 'wage' | 'food' | 'rent'; delta: number; after: number; at: number;
}
export type Character = { name: string; gender: 'male' | 'female' };
export function validCharacterName(name: string): boolean {
  return name === name.trim() && /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'-]{1,23}$/u.test(name);
}
export interface State {
  character?: Character;
  careers?: Partial<Record<CareerId, CareerProgress>>;
  schema: 1; version: number; location: Location; active: number; clock: number; energy: number;
  satiety: number; happiness: number; reputation: number; balance: number; ledger: LedgerEntry[];
  rentDue: number; application: 'none' | 'accepted'; shift: Shift | null; cooldown: number;
  shifts: number; xp: number; restUntil: number | null;
  lastShift: { status: 'completed' | 'expired'; tasks: number; wage: number; xp: number } | null;
  tutorial: { moved: boolean; left: boolean; met: boolean; phone: boolean; paid: boolean; ate: boolean; slept: boolean; viewed: boolean; home: boolean; skipped: boolean };
  preferences: { reducedMotion: boolean; sound: boolean };
}
export type Action =
  | { type: 'character'; name: string; gender: Character['gender'] }
  | { type: 'step'; location: Location }
  | { type: 'tick'; seconds: number }
  | { type: 'interact'; object: string; action: 'enter' | 'talk' | 'apply' | 'start' | 'buy' | 'meal' | 'rest' | 'sleep' | 'inspect' }
  | { type: 'task'; station: Station; choice: string; shift: string; ordinal: number }
  | { type: 'phone' | 'skip' }
  | { type: 'preference'; key: keyof State['preferences']; value: boolean };
export type Command = { requestId: string; expectedVersion: number; action: Action };
export type Result = { state: State; feedback?: string };

export const initial = (world: World): State => ({
  schema: 1, version: 0, location: { map: 'kos', x: world.kos.spawn.x, y: world.kos.spawn.y },
  active: 0, clock: 0, energy: 100, satiety: 100, happiness: 70, reputation: 0, balance: rules.startingKC,
  ledger: [{ id: 'initial-kc-grant', reason: 'grant', delta: rules.startingKC, after: rules.startingKC, at: 0 }],
  rentDue: rules.rentInterval, application: 'none', shift: null, cooldown: 0, shifts: 0, xp: 0,
  restUntil: null, lastShift: null,
  tutorial: { moved: false, left: false, met: false, phone: false, paid: false, ate: false, slept: false, viewed: false, home: false, skipped: false },
  preferences: { reducedMotion: false, sound: true },
});

export const day = (state: State) => 1 + Math.floor(state.clock / rules.day);
export const rentGraceLeft = (state: State) => day(state) <= state.rentDue ? undefined : Math.max(0, rules.rentGrace - (day(state) - 1 - state.rentDue));
export function timeLabel(state: State): string {
  const minutes = (360 + Math.floor(state.clock / rules.day * 1440)) % 1440;
  return [Math.floor(minutes / 60), minutes % 60].map((value) => value.toString().padStart(2, '0')).join('.');
}

export function taskData(shift: Shift) {
  const job = publicJob(shift.career);
  if (job) { const task = job.tasks[shift.ordinal]; return {...task, options: [...task.options].sort((a,b)=> ((a.length+shift.seed)%7)-((b.length+shift.seed)%7))}; }
  const order = orders[shift.seed % orders.length];
  const steps = [
    { title: 'Catat pesanan', clue: 'Pelanggan memesan ' + order.name + '.', correct: order.name, options: orders.map((item) => item.name) },
    { title: 'Ambil bahan', clue: 'Cari bahan untuk ' + order.name + '.', correct: order.ingredient, options: orders.map((item) => item.ingredient) },
    { title: 'Siapkan porsi', clue: 'Satu pelanggan, satu porsi hangat.', correct: '1 porsi', options: ['1 porsi', '2 porsi', '3 porsi'] },
    { title: 'Antar hidangan', clue: 'Pelanggan menunggu di meja ' + (shift.seed % 3 + 1) + '.', correct: 'Meja ' + (shift.seed % 3 + 1), options: ['Meja 1', 'Meja 2', 'Meja 3'] },
    { title: 'Proses kasir', clue: 'Harga ' + order.name + ' adalah KC ' + order.price.toLocaleString('id-ID') + '.', correct: 'KC ' + order.price.toLocaleString('id-ID'), options: orders.map((item) => 'KC ' + item.price.toLocaleString('id-ID')) },
    { title: 'Isi kembali stok', clue: 'Stok ' + order.stock + ' perlu diisi kembali.', correct: order.stock, options: orders.map((item) => item.stock) },
  ];
  return steps[shift.ordinal];
}

function changeKC(state: State, amount: number, reason: LedgerEntry['reason'], id: string, now: number) {
  if (!Number.isSafeInteger(amount) || state.balance + amount < 0) throw new Error('Kota Cash tidak cukup.');
  if (state.ledger.some((entry) => entry.id === id)) return;
  state.balance += amount;
  state.ledger.push({ id, delta: amount, reason, after: state.balance, at: now });
}

export function scoreShift(tasks: number, mistakes: number) {
  const quality = Math.max(75, 100 - mistakes * 5);
  return {
    wage: Math.floor(rules.shiftWage * tasks * quality / (stations.length * 100)),
    xp: Math.floor(rules.shiftXP * tasks * quality / (stations.length * 100)),
  };
}

function settle(state: State, now: number, status: 'completed' | 'expired') {
  const shift = state.shift!;
  const score = scoreShift(shift.ordinal, shift.mistakes);
  const career = shift.career ?? 'shopkeeper';
  const definition = careerDefinition(career)!;
  const quality = Math.max(75,100-shift.mistakes*5);
  score.wage = Math.floor(definition.wage * shift.ordinal * quality / (shiftLength(shift)*100));
  score.xp = Math.floor(rules.shiftXP * shift.ordinal * quality / (shiftLength(shift)*100));
  const priorCareer = state.careers?.[career] ?? { xp: 0, shifts: 0 };
  score.wage = Math.floor(score.wage * careerRank(priorCareer.xp).multiplier);
  state.careers = { ...state.careers, [career]: { xp: priorCareer.xp + score.xp, shifts: priorCareer.shifts + Number(status === 'completed') } };
  const daily = state.ledger.filter(({ reason, at }) => reason === 'wage' && at > now - 86400000)
    .reduce((sum, entry) => sum + entry.delta, 0);
  const wage = Math.min(score.wage, Math.max(0, rules.dailyCap - daily));
  if (wage) changeKC(state, wage, 'wage', 'wage-' + shift.id, now);
  if (status === 'completed') {
    state.shifts++;
    state.reputation++;
  }
  state.xp += score.xp;
  if (wage) state.tutorial.paid = true;
  state.cooldown = state.active + rules.shiftCooldown;
  state.lastShift = { status, tasks: shift.ordinal, wage, xp: score.xp };
  state.shift = null;
}

function collectRent(state: State, now: number) {
  if (Math.floor(state.clock / rules.day) < state.rentDue || state.balance < rules.rentPrice) return;
  changeKC(state, -rules.rentPrice, 'rent', 'rent-' + state.rentDue, now);
  state.rentDue = Math.floor(state.clock / rules.day) + rules.rentInterval;
}

function interact(state: State, action: Extract<Action, { type: 'interact' }>, object: WorldObject, world: World, id: string, now: number) {
  switch (action.action) {
    case 'enter': {
      if (!object.target || object.tx === undefined || object.ty === undefined || !walkable(world[object.target], { x: object.tx, y: object.ty })) throw new Error('Pintu ini tidak tersedia.');
      if (state.location.map === 'kos') state.tutorial.left = true;
      if (object.target === 'kos' && state.tutorial.paid && state.tutorial.viewed) state.tutorial.home = true;
      state.location = { map: object.target, x: object.tx, y: object.ty };
      state.restUntil = null;
      return;
    }
    case 'talk':
      if (object.kind !== 'npc') break;
      if (object.key === 'landlord') state.tutorial.met = true;
      return;
    case 'apply':
      if (!['job-desk', 'recruiter', 'sari'].includes(object.key)) break;
      state.application = 'accepted';
      return;
    case 'start':
      const job = publicJob(object.key.replace(/^work-/,''));
      if (object.key !== 'work' && (!job || object.key !== 'work-'+job.id)) break;
      if (!job && state.application !== 'accepted') throw new Error('Daftar lowongan terlebih dahulu.');
      if (state.shift) throw new Error('Shift masih berjalan.');
      if (state.cooldown > state.active) throw new Error('Tunggu jeda sebelum shift berikutnya.');
      if (state.energy < rules.shiftEnergy || state.satiety < 15) throw new Error('Isi energi dan satietas sebelum bekerja.');
      state.energy -= rules.shiftEnergy;
      state.lastShift = null;
      state.shift = { id, career: (job?.id ?? 'shopkeeper') as CareerId, seed: state.shifts + state.ledger.filter((entry) => entry.reason === 'wage').length * 2 + Math.floor(state.active), started: state.active, ordinal: 0, mistakes: 0 };
      return;
    case 'buy':
    case 'meal':
      if (object.kind !== 'food') break;
      if (action.action === 'meal' && state.balance >= rules.foodPrice) throw new Error('Bantuan makan tersedia saat KC kurang.');
      if (action.action === 'buy') changeKC(state, -rules.foodPrice, 'food', id, now);
      state.satiety = Math.min(100, state.satiety + 35);
      state.tutorial.ate = true;
      return;
    case 'rest':
    case 'sleep':
      if (object.kind !== 'bed') break;
      if (state.shift) throw new Error('Selesaikan shift aktif terlebih dahulu.');
      if (action.action === 'rest') {
        if (state.restUntil !== null) throw new Error('Kamu sedang beristirahat.');
        state.restUntil = state.active + rules.restTime;
      } else {
        state.clock = day(state) * rules.day;
        state.energy = 100;
        state.restUntil = null;
        state.tutorial.slept = true;
        collectRent(state, now);
      }
      return;
    case 'inspect':
      if (object.kind !== 'product') break;
      state.tutorial.viewed = true;
      return;
  }
  throw new Error('Aksi tidak tersedia di tempat ini.');
}

export function apply(previous: State, action: Action, world: World, id: string, now: number): { state: State; feedback?: string } {
  const state = { ...previous, tutorial: { ...previous.tutorial }, preferences: { ...previous.preferences }, ledger: [...previous.ledger], shift: previous.shift && { ...previous.shift } };
  const map = world[state.location.map];
  let feedback: string | undefined;
  switch (action.type) {
    case 'character':
      if (state.character || !validCharacterName(action.name) || !['male', 'female'].includes(action.gender)) throw new Error('Profil karakter tidak valid atau sudah dibuat.');
      state.character = { name: action.name, gender: action.gender };
      break;
    case 'step':
      if (action.location.map !== map.id || !canStep(map, state.location, action.location)) throw new Error('Jalur tidak dapat dilewati.');
      state.location = action.location;
      state.restUntil = null;
      state.tutorial.moved = true;
      break;
    case 'tick': {
      if (!Number.isFinite(action.seconds) || action.seconds <= 0 || action.seconds > 2) throw new Error('Waktu bermain tidak valid.');
      const priorHunger = Math.floor(state.active / rules.hungerPeriod);
      state.active += action.seconds;
      state.clock += action.seconds;
      if (Math.floor(state.active / rules.hungerPeriod) > priorHunger) state.satiety = Math.max(0, state.satiety - rules.hungerDrop);
      if (state.restUntil !== null && state.active >= state.restUntil) {
        state.energy = Math.min(100, state.energy + rules.restEnergy);
        state.restUntil = null;
        feedback = 'Istirahat selesai. Energi pulih.';
      }
      if (state.shift && state.active >= state.shift.started + shiftDuration(state.shift)) settle(state, now, 'expired');
      collectRent(state, now);
      break;
    }
    case 'interact': {
      const object = map.actions.find((candidate) => candidate.key === action.object);
      if (!object || !inRange(map, state.location, object)) throw new Error('Dekati lokasi untuk berinteraksi.');
      interact(state, action, object, world, id, now);
      break;
    }
    case 'task': {
      const shift = state.shift;
      const object = map.actions.find(({ key }) => key === action.station);
      if (!shift || shift.id !== action.shift || shift.ordinal !== action.ordinal || shiftStation(shift) !== action.station) throw new Error('Tugas shift ini sudah berubah.');
      if (!object || !inRange(map, state.location, object)) throw new Error('Dekati stasiun tugas terlebih dahulu.');
      if (action.choice === taskData(shift).correct) {
        shift.ordinal++;
        if (shift.ordinal === shiftLength(shift)) settle(state, now, 'completed');
      } else {
        shift.mistakes++;
        feedback = 'Pilihan kurang tepat. Baca petunjuk dan coba lagi.';
      }
      break;
    }
    case 'phone':
      state.tutorial.phone = true;
      break;
    case 'skip':
      if (state.tutorial.moved) state.tutorial.skipped = true;
      break;
    case 'preference':
      state.preferences[action.key] = action.value;
      break;
  }
  state.version++;
  return { state, feedback };
}
