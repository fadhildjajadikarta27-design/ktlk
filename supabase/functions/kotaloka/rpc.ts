import type { Rpc } from './handler.ts';

export function createSupabaseRpc(apiUrl: URL, serviceKey: string): Rpc {
  return async (name, parameters) => {
    const response = await fetch(new URL('/rest/v1/rpc/' + name, apiUrl), {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(parameters),
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error('PostgREST request failed with status ' + response.status);
    return response.json();
  };
}
