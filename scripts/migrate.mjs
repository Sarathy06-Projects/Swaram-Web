import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL_UNPOOLED;
if (!connectionString) {
  throw new Error("DATABASE_URL_UNPOOLED is required to run migrations.");
}

const pool = new Pool({ connectionString, max: 1 });

try {
  const migration = await readFile(
    new URL("../db/migrations/001_transcription.sql", import.meta.url),
    "utf8",
  );
  await pool.query(migration);
  console.log("Applied transcription and extension pairing migration.");
} finally {
  await pool.end();
}
