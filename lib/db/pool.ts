import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";

let pool: Pool | undefined;

export function getPool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required.");
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: process.env.VERCEL ? 1 : 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
    });

    if (process.env.VERCEL) {
      attachDatabasePool(pool);
    }
  }

  return pool;
}
