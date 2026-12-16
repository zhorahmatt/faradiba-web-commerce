import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { getEnv } from "@/env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as { faradibaPool?: Pool; faradibaDb?: Db };

export function getDb(): Db {
  if (globalForDb.faradibaDb) return globalForDb.faradibaDb;
  const pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 10 });
  const db = drizzle({ client: pool, schema });
  globalForDb.faradibaPool = pool;
  globalForDb.faradibaDb = db;
  return db;
}

export async function closeDb(): Promise<void> {
  await globalForDb.faradibaPool?.end();
  globalForDb.faradibaPool = undefined;
  globalForDb.faradibaDb = undefined;
}

export { schema };
