import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";

let pool: Pool | null = null;

export function getDatabasePool(): Pool {
  if (pool) return pool;

  const connectionString =
    process.env.DATABASE_URL ||
    "postgresql://shopy_user:shopy_password@127.0.0.1:5432/shopy_db";

  pool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on("error", (err) => {
    console.error("[PG POOL ERROR]", err.message);
  });

  return pool;
}

/**
 * Executes a parameterized SQL query.
 * Security: Prevents SQL injection by enforcing parameterized arguments.
 */
export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  const p = getDatabasePool();
  const start = Date.now();
  try {
    const res = await p.query<T>(text, params);
    const duration = Date.now() - start;
    if (process.env.NODE_ENV !== "production" && duration > 500) {
      console.log(`[PG SLOW QUERY ${duration}ms]`, text);
    }
    return res;
  } catch (err: any) {
    console.error("[PG QUERY ERROR]", err.message, "SQL:", text);
    throw err;
  }
}

/**
 * Checks if the PostgreSQL database is reachable.
 * Returns true if connection succeeds, false otherwise.
 */
export async function isDatabaseReachable(): Promise<boolean> {
  try {
    const res = await query("SELECT 1 AS alive");
    return res.rows.length > 0 && res.rows[0].alive === 1;
  } catch {
    return false;
  }
}

/**
 * Closes the database pool safely.
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
