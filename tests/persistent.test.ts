import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest } from '../supabase/functions/_shared/telegram';
import { createHandler } from '../supabase/functions/kotaloka/handler';
import { world } from '../supabase/functions/kotaloka/world';
import { openTestDatabase, postgresRpc } from './helpers/postgres';
import { signedLaunch, testToken } from './helpers/telegram';

const origin = 'http://127.0.0.1:5173';
const api = origin + '/api/kotaloka';
let db: Awaited<ReturnType<typeof openTestDatabase>>;
let handler: ReturnType<typeof createHandler>;
let databaseFolder: string;

beforeAll(async () => {
  databaseFolder = await mkdtemp(join(tmpdir(), 'kotaloka-pg-test-'));
  db = await openTestDatabase(databaseFolder);
  handler = createHandler({ world, token: testToken, origin, rpc: postgresRpc(db) });
}, 60000);
afterAll(async () => { await db?.close(); });

const post = (path: string, value: unknown, headers = {}) => handler(new Request(api + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
  body: JSON.stringify(value),
}));

async function signIn(initData: string) {
  const response = await post('/auth/telegram', { initData });
  const cookie = response.headers.get('set-cookie') ?? '';
  return { response, cookie, headers: { Cookie: cookie.split(';')[0], 'X-Kotaloka-Launch': await digest(initData) } };
}

const saved = (headers = {}) => handler(new Request(api + '/state', { headers }));
const command = (expectedVersion: number, action: object) => ({ requestId: crypto.randomUUID(), expectedVersion, action });

describe('Telegram sessions and Postgres saves', () => {
  it('requires a session and rejects tampered, expired, future, duplicate and replayed launch data', async () => {
    expect((await saved()).status).toBe(401);
    const launch = signedLaunch(71);
    const tampered = new URLSearchParams(launch);
    tampered.set('user', JSON.stringify({ id: 72 }));
    const now = Math.floor(Date.now() / 1000);
    const rejected = {
      tampered: tampered.toString(),
      expired: signedLaunch(71, now - 600),
      future: signedLaunch(71, now + 120),
      duplicate: launch + '&auth_date=1',
    };
    for (const [reason, raw] of Object.entries(rejected)) {
      expect((await signIn(raw)).response.status, reason).toBe(401);
    }
    const first = await signIn(launch);
    expect(first.response.status).toBe(200);
    expect(first.cookie).toMatch(/^kotaloka_session=[a-f0-9]{64}; Max-Age=1800; Path=\/api\/kotaloka; HttpOnly; SameSite=Strict$/);
    expect((await signIn(launch)).response.status).toBe(401);
    expect((await saved(first.headers)).status).toBe(200);
    expect((await post('/auth/telegram', { initData: signedLaunch(71) }, { Origin: 'https://outside.example' })).status).toBe(403);
  });

  it('does not spend the legitimate login budget on unsigned requests', async () => {
    let calls = 0;
    const guarded = createHandler({ world, token: testToken, origin, rpc: async () => { calls++; throw new Error('Unexpected RPC'); } });
    const response = await guarded(new Request(api + '/auth/telegram', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ initData: 'auth_date=0&hash=' + 'a'.repeat(64) }),
    }));
    expect(response.status).toBe(401);
    expect(calls).toBe(0);
  });

  it('supports cookie-blocking WebViews without bypassing session or launch validation', async () => {
    const launch = signedLaunch(177);
    const response = await post('/auth/telegram', { initData: launch, transport: 'header' });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { sessionToken } = await response.json();
    expect(sessionToken).toMatch(/^[a-f0-9]{64}$/);
    const headers = { 'X-Kotaloka-Session': sessionToken, 'X-Kotaloka-Launch': await digest(launch) };
    expect((await saved(headers)).status).toBe(200);
    expect((await saved({ ...headers, 'X-Kotaloka-Launch': '0'.repeat(64) })).status).toBe(401);
    expect((await saved({ ...headers, 'X-Kotaloka-Session': '0'.repeat(64) })).status).toBe(401);
    expect((await saved({ 'X-Kotaloka-Launch': headers['X-Kotaloka-Launch'] })).status).toBe(401);
    const created = await post('/command', command(0, { type: 'character', name: 'Rara Melati', gender: 'female' }), headers);
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({ state: { character: { name: 'Rara Melati' }, version: 1 } });
    expect((await post('/auth/telegram', { initData: launch, transport: 'header' })).status).toBe(401);
    const resumed = await saved(headers);
    expect(await resumed.json()).toMatchObject({ state: { character: { name: 'Rara Melati' } } });
  });

  it('scopes reads and commands to the session and its signed launch', async () => {
    const first = await signIn(signedLaunch(81));
    const second = await signIn(signedLaunch(82));
    expect((await post('/command', command(0, { type: 'step', location: { map: 'kos', x: 7, y: 6 } }), first.headers)).status).toBe(200);
    const mismatched = { ...first.headers, 'X-Kotaloka-Launch': second.headers['X-Kotaloka-Launch'] };
    expect((await saved(mismatched)).status).toBe(401);
    expect((await post('/command', command(1, { type: 'phone' }), mismatched)).status).toBe(401);
    const other = await saved(second.headers);
    expect(await other.json()).toMatchObject({ state: { location: { map: 'kos', x: 6, y: 6 }, version: 0, balance: 500000 } });
    await expect(db.transaction(async (tx) => {
      await tx.exec('set local role anon');
      await tx.query('select * from kotaloka.player_state');
    })).rejects.toThrow(/permission denied/);
    for (const role of ['anon', 'authenticated']) {
      await expect(db.transaction(async (tx) => {
        await tx.exec('set local role ' + role);
        await tx.query('select public.kotaloka_read($1, $2)', [await digest(first.headers.Cookie.split('=')[1]), first.headers['X-Kotaloka-Launch']]);
      })).rejects.toThrow(/permission denied/);
    }
    await db.query("update kotaloka.player_sessions set expires_at = clock_timestamp() - interval '1 second' where hash = $1",
      [await digest(first.headers.Cookie.split('=')[1])]);
    expect((await saved(first.headers)).status).toBe(401);
  });

  it('returns canonical conflicts, commits KC once and retains state after database restart', async () => {
    const first = await signIn(signedLaunch(91));
    await db.query(`
      update kotaloka.player_state set body = body || $1::jsonb
      where player_id = (select id from kotaloka.profiles where telegram_id = 91)
    `, [JSON.stringify({ location: { map: 'warung', x: 8, y: 4 }, satiety: 30 })]);
    const buy = command(0, { type: 'interact', object: 'warung-food', action: 'buy', delta: 999999 });
    const replies = await Promise.all([
      post('/command', buy, first.headers),
      post('/command', buy, first.headers),
    ]);
    for (const response of replies) {
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        state: { version: 1, balance: 485000, satiety: 65, shift: null, restUntil: null },
      });
    }
    expect((await post('/command', { ...buy, action: { type: 'phone' } }, first.headers)).status).toBe(400);
    const stale = await post('/command', command(0, { type: 'phone' }), first.headers);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ state: { version: 1, balance: 485000 } });
    expect((await post('/command', command(1, { type: 'grant', balance: 1000000 }), first.headers)).status).toBe(400);
    await db.close();
    db = await openTestDatabase(databaseFolder);
    handler = createHandler({ world, token: testToken, origin, rpc: postgresRpc(db) });
    const again = await signIn(signedLaunch(91));
    const { state } = await again.response.json();
    expect(state).toMatchObject({ location: { map: 'warung', x: 8, y: 4 }, version: 1, balance: 485000 });
    expect(state.ledger.map(({ delta }: { delta: number }) => delta)).toEqual([500000, -15000]);
  });

  it('bounds game time using the database clock and still validates movement', async () => {
    const { headers } = await signIn(signedLaunch(101));
    const badMove = await post('/command', command(0, { type: 'step', location: { map: 'kos', x: 9, y: 8 } }), headers);
    expect(badMove.status).toBe(400);
    await db.query('update kotaloka.player_state set last_tick_ms = 0 where player_id = (select id from kotaloka.profiles where telegram_id = 101)');
    const tick = await post('/command', command(0, { type: 'tick', seconds: 5000 }), headers);
    expect(await tick.json()).toMatchObject({ state: { version: 1, active: 1, energy: 100, satiety: 100 } });
    const fast = await post('/command', command(1, { type: 'tick', seconds: 5000 }), headers);
    expect(await fast.json()).toMatchObject({ state: { version: 1, active: 1 } });
  });
});
