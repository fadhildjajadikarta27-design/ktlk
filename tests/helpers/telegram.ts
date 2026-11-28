import { createHmac, randomUUID } from 'node:crypto';

export const testToken = 'kotaloka-local-test-fixture';

export function signedLaunch(id: number, authDate = Math.floor(Date.now() / 1000)) {
  const fields = new URLSearchParams({
    query_id: randomUUID(),
    user: JSON.stringify({ id, first_name: 'Melati' }),
    auth_date: String(authDate),
  });
  fields.sort();
  const signingKey = createHmac('sha256', 'WebAppData').update(testToken).digest();
  const payload = [...fields].map(([key, value]) => key + '=' + value).join('\n');
  fields.set('hash', createHmac('sha256', signingKey).update(payload).digest('hex'));
  return fields.toString();
}
