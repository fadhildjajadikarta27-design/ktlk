import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createHandler, type Rpc } from '../../supabase/functions/kotaloka/handler.ts';
import { createSupabaseRpc } from '../../supabase/functions/kotaloka/rpc.ts';
import { world } from '../../supabase/functions/kotaloka/world.ts';
import { openTestDatabase, postgresRpc } from './postgres.ts';
import { testToken } from './telegram.ts';

const port = Number(process.env.KOTALOKA_TEST_DATABASE_PORT ?? 5185);
const apiUrl = new URL('http://127.0.0.1:' + port);
const origin = process.env.KOTALOKA_TEST_ORIGIN;
if (!origin) throw new Error('KOTALOKA_TEST_ORIGIN is required.');
const key = 'embedded-postgres-test';
const db = await openTestDatabase();
const execute = postgresRpc(db);
const handler = createHandler({ world, origin, token: testToken, rpc: createSupabaseRpc(apiUrl, key) });
const functions = new Set(['kotaloka_auth_attempt', 'kotaloka_exchange', 'kotaloka_read', 'kotaloka_commit']);

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url ?? '/', apiUrl);
    if (url.pathname === '/health') { outgoing.end('Embedded Postgres ready'); return; }
    const init: RequestInit & { duplex: 'half' } = {
      method: incoming.method,
      headers: Object.entries(incoming.headers).filter(([, value]) => typeof value === 'string') as [string, string][],
      duplex: 'half',
    };
    if (incoming.method !== 'GET' && incoming.method !== 'HEAD') init.body = Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
    const request = new Request(url, init);
    let result: Response;
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const name = url.pathname.split('/').at(-1)!;
      if (request.headers.get('authorization') !== 'Bearer ' + key || !functions.has(name)) {
        result = new Response(null, { status: 403 });
      } else {
        result = Response.json(await execute(name as Parameters<Rpc>[0], await request.json()));
      }
    } else result = await handler(request);
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Embedded Postgres test request failed.');
    outgoing.writeHead(500).end();
  }
});

server.listen(port, '127.0.0.1');
