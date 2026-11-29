import { type Command, type Result, type State } from '../../supabase/functions/_shared/game';
import { digest } from '../../supabase/functions/_shared/telegram';
import { demoQuote, VersionConflict, type GameBackend, type QuoteInput } from './backend';

const api = '/api/kotaloka';
const sessionKey = 'kotaloka.session.v2';
const validToken = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function readSession(launch: string): string | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null');
    if (saved?.launch === launch && validToken(saved.token)) return saved.token;
  } catch { /* WebViews may disable storage; in-memory sessions still work. */ }
}
function writeSession(launch: string, token?: string) {
  try {
    if (token) sessionStorage.setItem(sessionKey, JSON.stringify({ launch, token }));
    else sessionStorage.removeItem(sessionKey);
  } catch { /* Keep the token in memory. */ }
}

export class SaveError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

type Reply = Result & { canonical?: State; error?: string; sessionToken?: string };

async function request(path: string, launch: string, body?: object, token?: string): Promise<Reply> {
  const headers: Record<string, string> = { 'x-kotaloka-launch': launch };
  if (body) headers['content-type'] = 'application/json';
  if (token) headers['x-kotaloka-session'] = token;
  let response: Response;
  try {
    response = await fetch(api + path, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers,
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(4500),
    });
  } catch {
    throw new SaveError(503, 'Simpanan server tidak tersedia. Coba lagi.');
  }
  const reply = await response.json().catch(() => ({})) as Reply;
  if (response.status === 409 && reply.state) throw new VersionConflict(reply.state);
  if (!response.ok || !reply.state) throw new SaveError(response.ok ? 503 : response.status, reply.error ?? 'Simpanan server tidak tersedia. Coba lagi.');
  return reply;
}

export class PersistentBackend implements GameBackend {
  private constructor(private state: State, private launch: string, private expired: () => void, private token?: string) {}

  static async connect(initData: string, expired: () => void) {
    if (!initData) throw new SaveError(401, 'Buka Kotaloka dari Telegram untuk masuk.');
    const launch = await digest(initData);
    let token = readSession(launch);
    let reply: Reply;
    try {
      reply = await request('/state', launch, undefined, token);
    } catch (error) {
      if (!(error instanceof SaveError) || error.status !== 401) throw error;
      writeSession(launch);
      reply = await request('/auth/telegram', launch, { initData, transport: 'header' }, token);
      token = validToken(reply.sessionToken) ? reply.sessionToken : undefined;
      writeSession(launch, token);
    }
    return new PersistentBackend(reply.state, launch, expired, token);
  }

  load() { return this.state; }

  private failure(error: unknown): never {
    if (error instanceof SaveError && error.status === 401) { writeSession(this.launch); this.expired(); }
    if (error instanceof VersionConflict && error.canonical.version >= this.state.version) this.state = error.canonical;
    throw error;
  }

  async sync() {
    try {
      const { state } = await request('/state', this.launch, undefined, this.token);
      if (state.version >= this.state.version) this.state = state;
      return this.state;
    } catch (error) { return this.failure(error); }
  }

  async command(command: Command): Promise<Result> {
    if (!navigator.onLine) throw new SaveError(503, 'Sambungan terputus.');
    const body = command.action.type === 'tick' ? { ...command, action: { type: 'tick' } } : command;
    try {
      let reply: Reply;
      try {
        reply = await request('/command', this.launch, body, this.token);
      } catch (error) {
        const checkpoint = command.action.type === 'step' || command.action.type === 'tick';
        if (checkpoint || !(error instanceof SaveError) || error.status < 500 || !navigator.onLine) throw error;
        reply = await request('/command', this.launch, body, this.token);
      }
      const canonical = reply.canonical ?? reply.state;
      if (canonical.version >= this.state.version) this.state = canonical;
      return { state: this.state, feedback: reply.feedback };
    } catch (error) { return this.failure(error); }
  }

  async quote(input: QuoteInput) {
    return demoQuote(input, Date.now(), 'DEMO-' + crypto.randomUUID().slice(0, 8).toUpperCase());
  }
}
