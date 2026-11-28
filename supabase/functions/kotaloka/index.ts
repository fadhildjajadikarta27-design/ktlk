import { createHandler } from './handler.ts';
import { createSupabaseRpc } from './rpc.ts';
import { world } from './world.ts';

const token = Deno.env.get('KOTALOKA_BOT_TOKEN');
const origin = Deno.env.get('KOTALOKA_ORIGIN');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const apiUrl = new URL(Deno.env.get('SUPABASE_URL') ?? 'http://invalid');
const localHosts = ['127.0.0.1', 'localhost', 'kong', 'supabase_kong_kotaloka-local'];
const appUrl = new URL(origin ?? 'http://invalid');
const validOrigin = origin === appUrl.origin &&
  (appUrl.protocol === 'https:' || (appUrl.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(appUrl.hostname)));

if (!token || !origin || !validOrigin || !serviceKey || apiUrl.protocol !== 'http:' || !localHosts.includes(apiUrl.hostname)) {
  throw new Error('Kotaloka requires local Supabase and a test bot token.');
}

Deno.serve(createHandler({ token, origin, rpc: createSupabaseRpc(apiUrl, serviceKey), world }));
