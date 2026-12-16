/**
 * Fresh, migrated test database (DATABASE_URL_TEST). Drops and recreates the public schema,
 * so it must never point at a database with real data. Test files run one at a time
 * (vitest `fileParallelism: false`) because they share this database.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

import type { Db } from "@/db";
import * as schema from "@/db/schema";

export const testDbUrl = process.env.DATABASE_URL_TEST;

export async function freshTestDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  if (!testDbUrl) throw new Error("DATABASE_URL_TEST belum diisi");
  if (testDbUrl === process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL_TEST tidak boleh sama dengan DATABASE_URL");
  }
  const pool = new Pool({ connectionString: testDbUrl });
  await pool.query(
    "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;",
  );
  const db = drizzle({ client: pool, schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db, close: () => pool.end() };
}
