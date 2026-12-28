// Postgres access: DATABASE_URL in production, an embedded PGlite for local work and tests.
import { SCHEMA, SCHEMA_VERSION } from './schema';

export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>;
export interface Db {
    query: Query;
    tx<T>(fn: (q: Query) => Promise<T>): Promise<T>;
    close(): Promise<void>;
}

const DATE = 1082, TIMESTAMPTZ = 1184, INT8 = 20;
const iso = (v: string) => new Date(v).toISOString();

async function connectPg(url: string): Promise<Db> {
    const pg = (await import('pg')).default;
    pg.types.setTypeParser(DATE, (v) => v);
    pg.types.setTypeParser(TIMESTAMPTZ, iso);
    pg.types.setTypeParser(INT8, Number);
    const local = /@(localhost|127\.0\.0\.1)/.test(url);
    const pool = new pg.Pool({
        connectionString: url,
        max: 3,
        ssl: local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: true },
    });
    return {
        query: async (sql, params = []) => (await pool.query(sql, params)).rows,
        async tx(fn) {
            const client = await pool.connect();
            try {
                await client.query('begin');
                const out = await fn(async (sql, params = []) => (await client.query(sql, params)).rows);
                await client.query('commit');
                return out;
            } catch (error) {
                await client.query('rollback');
                throw error;
            } finally {
                client.release();
            }
        },
        close: () => pool.end(),
    };
}

export async function connectPglite(dir?: string): Promise<Db> {
    // PGlite is a development dependency; the hosted app always has DATABASE_URL.
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite({ dataDir: dir, parsers: { [DATE]: (v: string) => v, [TIMESTAMPTZ]: iso, [INT8]: Number } });
    return {
        query: async (sql, params = []) => (await db.query<Row>(sql, params)).rows,
        tx: (fn) => db.transaction((t) => fn(async (sql, params = []) => (await t.query<Row>(sql, params)).rows)) as never,
        close: () => db.close(),
    };
}

/** Creates the schema. Cheap to run on every cold start; a lock stops two instances racing. */
export async function migrate(db: Db) {
    const [found] = await db.query(`select to_regclass('taskflow.meta') is not null as ok`);
    if (found.ok) {
        const [row] = await db.query('select version from taskflow.meta where id = 1');
        if (row && row.version >= SCHEMA_VERSION) return db;
    }
    await db.tx(async (q) => {
        await q('select pg_advisory_xact_lock(84120551)');
        await q('create schema if not exists taskflow');
        for (const statement of SCHEMA) await q(statement);
        await q(
            'insert into taskflow.meta (id, version) values (1, $1) on conflict (id) do update set version = excluded.version',
            [SCHEMA_VERSION],
        );
    });
    return db;
}

export class NotConfigured extends Error {}

const cache = globalThis as unknown as { taskflowDb?: Promise<Db> };

export function getDb(): Promise<Db> {
    cache.taskflowDb ??= (async () => {
        const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
        if (url) return migrate(await connectPg(url));
        const hosted = Boolean(process.env.VERCEL);
        const local = !hosted && (process.env.NODE_ENV !== 'production' || Boolean(process.env.PGLITE_DIR));
        if (!local) throw new NotConfigured('DATABASE_URL is not set. Accounts and data need a Postgres database.');
        return migrate(await connectPglite(process.env.PGLITE_DIR));
    })().catch((error) => {
        cache.taskflowDb = undefined;
        throw error;
    });
    return cache.taskflowDb;
}

/** For tests: point the app at a database of their own. */
export function useDb(db: Db) {
    cache.taskflowDb = Promise.resolve(db);
}
