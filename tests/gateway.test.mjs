import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/kotaloka/[[path]].js';

const origin = 'https://ktlk-b61.pages.dev';
const request = (path, init) => onRequest({ request: new Request(origin + path, init) });

test('gateway rejects unknown paths, wrong methods and cross-origin POST without forwarding', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected upstream call'); };
  try {
    assert.equal((await request('/api/kotaloka/unknown')).status, 404);
    assert.equal((await request('/api/kotaloka/command')).status, 405);
    assert.equal((await request('/api/kotaloka/command', { method: 'POST', headers: { origin: 'https://outside.example' } })).status, 403);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});

test('gateway forwards only allowlisted headers and returns a non-cacheable session cookie', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(url.endsWith('/functions/v1/kotaloka/auth/telegram'));
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.get('origin'), origin);
    assert.equal(init.headers.get('authorization'), null);
    assert.equal(init.headers.get('x-kotaloka-session'), 'fixture-session');
    assert.equal(init.redirect, 'manual');
    assert.ok(init.signal);
    assert.equal(await new Response(init.body).text(), '{"initData":"fixture"}');
    return Response.json({ state: {} }, { headers: { 'set-cookie': 'kotaloka_session=fixture; HttpOnly; Secure; SameSite=Strict', 'cache-control': 'public' } });
  };
  try {
    const response = await request('/api/kotaloka/auth/telegram', { method: 'POST', headers: { origin, 'content-type': 'application/json', authorization: 'discard-me', 'x-kotaloka-session': 'fixture-session' }, body: '{"initData":"fixture"}' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
  } finally { globalThis.fetch = original; }
});

test('gateway fails closed on upstream redirects and transport errors', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.redirect('https://outside.example');
    assert.equal((await request('/api/kotaloka/state')).status, 503);
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.equal((await request('/api/kotaloka/state')).status, 503);
  } finally { globalThis.fetch = original; }
});
