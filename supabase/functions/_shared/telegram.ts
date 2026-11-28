const encoder = new TextEncoder();
export const telegramMaxAge = 300;
export const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export async function digest(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

export async function verifyTelegram(raw: string, token: string, nowSeconds: number) {
  const fields = new URLSearchParams(raw);
  const keys = [...fields.keys()];
  if (keys.length !== new Set(keys).size) return;
  const hash = fields.get('hash');
  const timestamp = fields.get('auth_date');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash) || !timestamp || !/^\d{1,12}$/.test(timestamp)) return;
  const age = nowSeconds - Number(timestamp);
  if (age > telegramMaxAge || age < -30) return;
  fields.delete('hash');
  fields.sort();
  const check = [...fields].map(([key, value]) => key + '=' + value).join('\n');
  const scheme = { name: 'HMAC', hash: 'SHA-256' };
  const salt = await crypto.subtle.importKey('raw', encoder.encode('WebAppData'), scheme, false, ['sign']);
  const derived = await crypto.subtle.sign('HMAC', salt, encoder.encode(token));
  const key = await crypto.subtle.importKey('raw', derived, scheme, false, ['verify']);
  const supplied = Uint8Array.from(hash.match(/../g)!, (byte) => parseInt(byte, 16));
  if (!await crypto.subtle.verify('HMAC', key, supplied, encoder.encode(check))) return;
  try {
    const user: { id?: number } | null = JSON.parse(fields.get('user') ?? 'null');
    if (!user || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) return;
    return { telegramId: user.id, replay: hash };
  } catch {
    return;
  }
}
