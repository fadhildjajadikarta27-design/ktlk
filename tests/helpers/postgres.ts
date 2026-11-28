import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { Rpc } from '../../supabase/functions/kotaloka/handler.ts';

export async function openTestDatabase(directory = 'memory://') {
  const db = await PGlite.create(directory);
  const { rows } = await db.query<{ ready: boolean }>("select to_regnamespace('kotaloka') is not null as ready");
  if (!rows[0].ready) {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    const sql = await readFile(new URL('../../supabase/migrations/20261128065037_telegram_sessions_and_saves.sql', import.meta.url), 'utf8');
    await db.exec(sql);
  }
  return db;
}

export function postgresRpc(db: PGlite): Rpc {
  return (name, parameters) => db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    const args = Object.entries(parameters);
    const named = args.map(([key], index) => key + ' => $' + (index + 1)).join(', ');
    const { rows } = await tx.query<{ value: unknown }>(
      'select public.' + name + '(' + named + ') as value',
      args.map(([, value]) => value !== null && typeof value === 'object' ? JSON.stringify(value) : value),
    );
    return rows[0].value;
  });
}
