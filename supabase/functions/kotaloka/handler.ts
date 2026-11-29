import { apply, initial, type Action, type Result, type State } from '../_shared/game.ts';
import { digest, hex, telegramMaxAge, verifyTelegram } from '../_shared/telegram.ts';
import type { World } from '../_shared/world.ts';
import { parseCommand } from './command.ts';

type RpcName = 'kotaloka_auth_attempt' | 'kotaloka_exchange' | 'kotaloka_read' | 'kotaloka_commit';
export type Rpc = (name: RpcName, parameters: Record<string, unknown>) => Promise<unknown>;

export const sessionSeconds = 1800;
const cookieName = 'kotaloka_session';
const cookiePath = '/api/kotaloka';
const sessionToken = /^[0-9a-f]{64}$/;

type Saved = {
  status: 'ok' | 'replay' | 'reused' | 'conflict' | 'rate' | 'unauthorized';
  state?: State; result?: Result; lastTick?: number; lastStep?: number; at?: number;
};

class ResponseError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) throw new ResponseError(400, 'Permintaan tidak valid.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ResponseError(413, 'Permintaan terlalu besar.');
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch (error) {
    if (error instanceof ResponseError) throw error;
    throw new ResponseError(400, 'Permintaan tidak valid.');
  } finally {
    reader.releaseLock();
  }
}

async function sessionHash(request: Request) {
  // Telegram embedded browsers may block third-party cookies. An explicit, opaque
  // session credential is still checked against the signed launch hash in Postgres.
  const header = request.headers.get('x-kotaloka-session');
  if (header !== null) return sessionToken.test(header) ? await digest(header) : null;
  const match = request.headers.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + '='));
  const token = match?.slice(cookieName.length + 1);
  return token && sessionToken.test(token) ? await digest(token) : null;
}

function acknowledgement(saved: Saved) {
  switch (saved.status) {
    case 'unauthorized': return json({ error: 'Sesi berakhir. Buka kembali Kotaloka dari Telegram.' }, 401);
    case 'conflict': return json({ error: 'Simpanan telah berubah.', state: saved.state }, 409);
    case 'reused': return json({ error: 'ID permintaan telah dipakai.' }, 400);
    case 'rate': return json({ error: 'Gerakan terlalu cepat. Coba lagi.' }, 429);
    case 'replay': return json({ ...saved.result, canonical: saved.state });
    case 'ok': return json(saved.result ?? { state: saved.state });
  }
}

export function createHandler({ world, rpc, token, origin }: { world: World; rpc: Rpc; token: string; origin: string }) {
  return async (request: Request): Promise<Response> => {
    try {
      const path = new URL(request.url).pathname;
      if (request.method === 'POST' && request.headers.get('origin') !== origin) throw new ResponseError(403, 'Asal permintaan ditolak.');
      const previous = await sessionHash(request);
      if (request.method === 'POST' && path.endsWith('/auth/telegram')) {
        const body = await readJson(request, 12_288) as { initData?: unknown; transport?: unknown } | null;
        if (typeof body?.initData !== 'string' || body.initData.length > 8192) throw new ResponseError(400, 'Data Telegram tidak valid.');
        const user = await verifyTelegram(body.initData, token, Math.floor(Date.now() / 1000));
        if (!user) throw new ResponseError(401, 'Data Telegram tidak sah atau sudah kedaluwarsa.');
        // Unsigned requests must not consume the shared budget for legitimate logins.
        if (!await rpc('kotaloka_auth_attempt', {})) throw new ResponseError(429, 'Terlalu banyak percobaan. Coba lagi dalam satu menit.');
        const cookie = hex(crypto.getRandomValues(new Uint8Array(32)));
        const saved = await rpc('kotaloka_exchange', {
          p_telegram_id: user.telegramId, p_replay: user.replay, p_hash: await digest(cookie),
          p_launch: await digest(body.initData), p_previous: previous,
          p_initial: initial(world), p_session_seconds: sessionSeconds, p_replay_seconds: telegramMaxAge + 60,
        }) as Saved;
        if (saved.status !== 'ok') throw new ResponseError(401, 'Data Telegram ini sudah digunakan. Buka kembali Kotaloka dari Telegram.');
        const secure = origin.startsWith('https:') ? '; Secure' : '';
        return json({ state: saved.state, ...(body.transport === 'header' ? { sessionToken: cookie } : {}) }, 200, {
          'Set-Cookie': cookieName + '=' + cookie + '; Max-Age=' + sessionSeconds + '; Path=' + cookiePath + '; HttpOnly; SameSite=Strict' + secure,
        });
      }
      const launch = request.headers.get('x-kotaloka-launch');
      if (!previous || !launch || !sessionToken.test(launch)) throw new ResponseError(401, 'Buka Kotaloka dari Telegram untuk masuk.');
      if (request.method === 'GET' && path.endsWith('/state')) {
        return acknowledgement(await rpc('kotaloka_read', { p_hash: previous, p_launch: launch }) as Saved);
      }
      if (request.method !== 'POST' || !path.endsWith('/command')) throw new ResponseError(404, 'Halaman tidak tersedia.');
      const command = parseCommand(await readJson(request, 4096));
      if (!command) throw new ResponseError(400, 'Perintah permainan tidak valid.');
      const { requestId, expectedVersion } = command;
      const tracked = command.action.type !== 'step' && command.action.type !== 'tick';
      const requestParameters = { p_request: tracked ? requestId : null, p_command: command };
      const read = await rpc('kotaloka_read', { p_hash: previous, p_launch: launch, ...requestParameters }) as Saved;
      if (read.status !== 'ok') return acknowledgement(read);
      const before = read.state!;
      if (before.version !== expectedVersion) return acknowledgement({ status: 'conflict', state: before });
      const now = read.at!;
      let action: Action;
      if (command.action.type === 'tick') {
        const elapsed = (now - read.lastTick!) / 1000;
        if (elapsed < .55) return json({ state: before });
        action = { type: 'tick', seconds: elapsed > 2.5 ? 1 : Math.min(1.5, elapsed) };
      } else {
        action = command.action;
      }
      if (action.type === 'step' && now - read.lastStep! < 100) return acknowledgement({ status: 'rate' });
      let result: Result;
      try {
        result = apply(before, action, world, requestId, now);
      } catch (error) {
        throw new ResponseError(400, (error as Error).message);
      }
      const { balance, ledger, version, ...body } = result.state;
      const saved = await rpc('kotaloka_commit', {
        p_hash: previous, p_launch: launch, p_expected: expectedVersion, ...requestParameters, p_body: body,
        p_version: version, p_balance: balance, p_entries: ledger.slice(before.ledger.length),
        p_feedback: result.feedback ?? null, p_at: now,
      }) as Saved;
      return acknowledgement(saved);
    } catch (error) {
      if (error instanceof ResponseError) return json({ error: error.message }, error.status);
      console.error('Kotaloka save request failed');
      return json({ error: 'Simpanan server tidak tersedia. Coba lagi.' }, 503);
    }
  };
}
