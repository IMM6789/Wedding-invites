// Database access. Production: Postgres (Supabase) via DATABASE_URL. Local: embedded PGlite in .data/.
// Every host or guest request runs in a transaction as role app_user, so row-level security applies.
import { AsyncLocalStorage } from 'node:async_hooks';
import { readdir, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export interface Tx {
  query<T = Record<string, any>>(text: string, params?: unknown[]): Promise<T[]>;
}

export type Scope =
  | { kind: 'system' }
  | { kind: 'account'; accountId: string }
  | { kind: 'guest'; token: string };

interface Driver {
  transaction<T>(fn: (q: Tx['query']) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

async function pgliteDriver(dataDir?: string): Promise<Driver> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const pg = new PGlite(dataDir);
  await pg.waitReady;
  return {
    transaction: (fn) =>
      pg.transaction((tx) =>
        fn(async (text, params) =>
          params?.length ? ((await tx.query(text, params as any[])).rows as any[]) : (((await tx.exec(text)).at(-1)?.rows ?? []) as any[]),
        ),
      ),
    exec: async (sql) => void (await pg.exec(sql)),
    close: () => pg.close(),
  };
}

async function postgresDriver(url: string): Promise<Driver> {
  const { default: postgres } = await import('postgres');
  // prepare: false works with Supabase's transaction pooler as well as direct connections.
  const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20, onnotice: () => {} });
  return {
    transaction: (fn) =>
      sql.begin((tx) => fn((text, params) => (params?.length ? tx.unsafe(text, params as any[]) : tx.unsafe(text)) as any)) as any,
    exec: async (text) => void (await sql.unsafe(text)),
    close: () => sql.end(),
  };
}

export async function migrate(driver: Driver, dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'supabase', 'migrations')) {
  await driver.exec('create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now())');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  for (const name of files) {
    const sql = await readFile(path.join(dir, name), 'utf8');
    await driver.transaction(async (q) => {
      await q('select pg_advisory_xact_lock(724119)');
      const done = await q('select 1 from app_migrations where name = $1', [name]);
      if (done.length) return;
      await q(sql); // no params: runs as a multi-statement script
      await q('insert into app_migrations (name) values ($1)', [name]);
    });
  }
}

const inTransaction = new AsyncLocalStorage<boolean>();

export class Database {
  private constructor(private driver: Driver) {}

  static async open(opts: { url?: string; dataDir?: string; migrate?: boolean } = {}): Promise<Database> {
    const driver = opts.url ? await postgresDriver(opts.url) : await pgliteDriver(opts.dataDir);
    if (opts.migrate !== false) await migrate(driver);
    return new Database(driver);
  }

  /** Run fn in a transaction with the scope's identity set; host and guest scopes run as app_user. */
  async with<T>(scope: Scope, fn: (tx: Tx) => Promise<T>): Promise<T> {
    // A transaction opened inside another would wait forever on PGlite (one connection) and can
    // exhaust the pool on Postgres. Fail loudly instead.
    if (inTransaction.getStore()) throw new Error('Nested database transaction: read what you need before opening the next one.');
    return inTransaction.run(true, () => this.transact(scope, fn));
  }

  private transact<T>(scope: Scope, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.driver.transaction(async (q) => {
      if (scope.kind !== 'system') {
        await q("select set_config('app.account_id', $1, true), set_config('app.guest_token', $2, true)", [
          scope.kind === 'account' ? scope.accountId : '',
          scope.kind === 'guest' ? scope.token : '',
        ]);
        await q('set local role app_user');
      }
      return fn({ query: q });
    });
  }

  close() {
    return this.driver.close();
  }
}

const g = globalThis as unknown as { __weddingDb?: Promise<Database> };

/** The app's shared database (one per server process). */
export function db(): Promise<Database> {
  if (!g.__weddingDb) {
    const url = process.env.DATABASE_URL || undefined;
    if (!url && process.env.NODE_ENV === 'production' && !process.env.ALLOW_PGLITE) {
      throw new Error('DATABASE_URL is not set. Set it to your Supabase Postgres connection string.');
    }
    g.__weddingDb = Database.open({ url, dataDir: url ? undefined : path.join(/*turbopackIgnore: true*/ process.cwd(), '.data', 'pglite') }).catch((e) => {
      g.__weddingDb = undefined;
      throw e;
    });
  }
  return g.__weddingDb;
}

export async function withDb<T>(scope: Scope, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await db()).with(scope, fn);
}

export const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : v ? new Date(String(v)).toISOString() : '');
