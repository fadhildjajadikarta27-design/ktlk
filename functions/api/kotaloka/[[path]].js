// Keep session cookies and Telegram launch data on the same browser origin.
const routes = new Map([
  ['/api/kotaloka/auth/telegram', 'POST'],
  ['/api/kotaloka/state', 'GET'],
  ['/api/kotaloka/command', 'POST'],
]);

export async function onRequest({ request }) {
  const path = new URL(request.url).pathname;
  const method = routes.get(path);
  const reply = (error, status) => Response.json({ error }, {
    status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
  if (!method) return reply('Halaman tidak tersedia.', 404);
  if (request.method !== method) return reply('Metode tidak tersedia.', 405);
  if (method === 'POST' && request.headers.get('origin') !== new URL(request.url).origin) {
    return reply('Asal permintaan ditolak.', 403);
  }
  const upstream = 'https://yfkebfmmnduwjnpqzsxr.supabase.co/functions/v1/kotaloka';
  const headers = new Headers();
  for (const name of ['content-type', 'cookie', 'origin', 'x-kotaloka-launch', 'x-kotaloka-session']) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  try {
    const response = await fetch(upstream + path.slice('/api/kotaloka'.length), {
      method, headers, body: method === 'POST' ? request.body : undefined,
      redirect: 'manual', signal: AbortSignal.timeout(4000),
    });
    if (response.status >= 300 && response.status < 400) return reply('Simpanan server tidak tersedia.', 503);
    const output = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    const contentType = response.headers.get('content-type');
    if (contentType) output.set('content-type', contentType);
    const cookie = response.headers.get('set-cookie');
    if (cookie) output.set('set-cookie', cookie);
    return new Response(response.body, { status: response.status, headers: output });
  } catch {
    return reply('Simpanan server tidak tersedia. Coba lagi.', 503);
  }
}
