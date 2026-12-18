// Hilfen für Tests der Datenbankregeln gegen ein lokales Postgres.
// Start lokal: `pg_ctlcluster 16 main start`, Zugang über TEST_DATABASE_URL.
import { Client } from 'pg';
import fs from 'node:fs';
import path from 'node:path';

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/postgres';
const DB = 'lpg_test';

function urlFuer(db: string): string {
  const u = new URL(ADMIN_URL);
  u.pathname = '/' + db;
  return u.href;
}

/** Legt die Testdatenbank neu an und spielt Shim und alle Migrationen ein. */
export async function frischeDatenbank(): Promise<Client> {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB} with (force)`);
  await admin.query(`create database ${DB}`);
  await admin.end();
  const db = new Client({ connectionString: urlFuer(DB) });
  await db.connect();
  await db.query(fs.readFileSync(path.join(__dirname, 'shim.sql'), 'utf8'));
  const dir = path.join(__dirname, '../../supabase/migrations');
  for (const f of fs.readdirSync(dir).sort()) await db.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  return db;
}

export async function neuerNutzer(db: Client, email: string): Promise<string> {
  const r = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
  return r.rows[0].id;
}

/** Führt fn als angemeldeter Nutzer aus, so wie Supabase es für Anfragen aus dem Browser tut. */
export async function als<T>(db: Client, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.query('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    await db.query('set local role authenticated');
    const out = await fn();
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

/** Weitere Verbindung zur Testdatenbank, für gleichzeitige Anfragen. */
export async function weitereVerbindung(): Promise<Client> {
  const c = new Client({ connectionString: urlFuer(DB) });
  await c.connect();
  return c;
}
