/** Insert the two Faradiba branches. Safe to run again. Keys stay in env, never in the DB. */
import "./load-env";

import { sql } from "drizzle-orm";

import { closeDb, getDb, schema } from "@/db";

const STORES = [
  { slug: "faradiba", name: "Faradiba Pusat", apiKeyEnv: "KODEONE_KEY_PUSAT" },
  { slug: "faradiba-adhiyaksa", name: "Faradiba Adhiyaksa", apiKeyEnv: "KODEONE_KEY_ADHIYAKSA" },
] as const;

async function main() {
  const db = getDb();
  await db
    .insert(schema.stores)
    .values([...STORES])
    .onConflictDoUpdate({
      target: schema.stores.slug,
      set: { name: sql`excluded.name`, apiKeyEnv: sql`excluded.api_key_env` },
    });
  const rows = await db
    .select({ slug: schema.stores.slug, name: schema.stores.name })
    .from(schema.stores);
  console.table(rows);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
