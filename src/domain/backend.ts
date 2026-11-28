import { merchant, products, type Quote } from './catalog';
import { apply, initial, type Action, type Command, type Result, type State } from '../../supabase/functions/_shared/game';
import { mapIds, recover, type World } from '../../supabase/functions/_shared/world';

export type QuoteInput = { productId: string; variantId: string; quantity: number };

export interface GameBackend {
  load(): State;
  command(command: Command): Promise<Result>;
  quote(input: QuoteInput): Promise<Quote>;
  sync?(): Promise<State>;
}

export class VersionConflict extends Error {
  constructor(readonly canonical: State) {
    super('Simpanan berubah di tab lain.');
  }
}

export const storageKey = 'kotaloka.phase1.v1';
type Snapshot = { state: State; requests: Record<string, string> };

export function demoQuote({ productId, variantId, quantity }: QuoteInput, now: number, id: string): Quote {
  const product = products.find((item) => item.id === productId);
  const variant = product?.variants.find((item) => item.id === variantId);
  if (!product || !variant || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > variant.stock) throw new Error('Varian atau jumlah melebihi stok contoh.');
  const subtotal = quantity * variant.price;
  return {
    mode: 'demo', id, merchant: merchant.owner, product: product.name, variant: variant.name,
    quantity, subtotal, shipping: merchant.shippingFee, total: subtotal + merchant.shippingFee,
    currency: 'IDR', expiresAt: now + 30 * 60 * 1000,
  };
}

export class LocalBackend implements GameBackend {
  private snapshot: Snapshot;

  constructor(private world: World, private storage: Pick<Storage, 'getItem' | 'setItem'>, private lock?: LockManager) {
    this.snapshot = this.read() ?? { state: initial(world), requests: {} };
  }

  private read(): Snapshot | undefined {
    const raw = this.storage.getItem(storageKey);
    if (!raw) return undefined;
    try {
      const saved: Snapshot = JSON.parse(raw);
      const state = saved.state;
      if (state?.schema !== 1 || !Number.isSafeInteger(state.version) || !Number.isSafeInteger(state.balance) ||
        state.balance < 0 || !Array.isArray(state.ledger) || !state.tutorial || !state.preferences || !saved.requests) return undefined;
      const map = mapIds.includes(state.location?.map) ? state.location.map : 'kos';
      const point = recover(this.world[map], state.location ?? this.world[map].spawn);
      return { ...saved, state: { ...state, location: { map, ...point } } };
    } catch {
      return undefined;
    }
  }

  load(): State {
    this.snapshot = this.read() ?? this.snapshot;
    return this.snapshot.state;
  }

  private commit({ requestId, expectedVersion, action }: Command): Result {
    const state = this.load();
    const tracked = action.type !== 'tick' && action.type !== 'step';
    const body = JSON.stringify(action);
    const prior = tracked && this.snapshot.requests[requestId];
    if (prior) {
      if (prior !== body) throw new Error('ID permintaan telah dipakai.');
      return { state };
    }
    if (state.version !== expectedVersion) throw new VersionConflict(state);
    const result = apply(state, action, this.world, requestId, Date.now());
    const requests = tracked ? { ...this.snapshot.requests, [requestId]: body } : this.snapshot.requests;
    const next = { state: result.state, requests };
    this.storage.setItem(storageKey, JSON.stringify(next));
    this.snapshot = next;
    return result;
  }

  command(command: Command): Promise<Result> {
    if (this.lock) return this.lock.request(storageKey, () => this.commit(command));
    return Promise.resolve().then(() => this.commit(command));
  }

  async quote(input: QuoteInput): Promise<Quote> {
    return demoQuote(input, Date.now(), 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase());
  }
}

export class GameSession {
  private state: State;
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(readonly backend: GameBackend) {
    this.state = backend.load();
  }

  get = () => this.state;
  subscribe = (callback: () => void) => {
    this.listeners.add(callback);
    return () => { this.listeners.delete(callback); };
  };

  private update(state: State) {
    if (state.version <= this.state.version) return;
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  refresh = () => this.update(this.backend.load());

  sync = async () => {
    const canonical = await this.backend.sync?.();
    if (canonical) this.update(canonical);
  };

  send(action: Action, allowed: () => boolean = () => true) {
    const requestId = crypto.randomUUID();
    const result = this.queue.then(async () => {
      try {
        if (!allowed()) throw new Error('Gerakan dibatalkan.');
        const response = await this.backend.command({ requestId, expectedVersion: this.state.version, action });
        this.update(response.state);
        return response;
      } catch (error) {
        if (error instanceof VersionConflict) this.update(error.canonical);
        throw error;
      }
    });
    this.queue = result.catch(() => undefined);
    return result;
  }
}
