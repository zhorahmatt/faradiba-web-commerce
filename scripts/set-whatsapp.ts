/**
 * Sets the WhatsApp number orders are sent to, per branch.
 *   npm run store:whatsapp -- --cabang pusat --nomor 0812xxxxxxx
 *   npm run store:whatsapp -- --cabang pusat --hapus
 * Pages pick it up within 5 minutes (catalog cache).
 */
import "./load-env";

import { parseArgs } from "node:util";

import { eq } from "drizzle-orm";

import { closeDb, getDb, schema } from "@/db";
import { findBranch } from "@/lib/branches";
import { normalizePhone } from "@/lib/orders/checkout";

async function main() {
  const { values } = parseArgs({
    options: {
      cabang: { type: "string" },
      nomor: { type: "string" },
      hapus: { type: "boolean", default: false },
    },
  });
  const branch = findBranch(values.cabang);
  if (!branch) throw new Error("Isi --cabang pusat atau --cabang adhiyaksa");
  const number = values.hapus ? null : normalizePhone(values.nomor ?? "");
  if (!values.hapus && !number) throw new Error("Nomor tidak valid, contoh --nomor 0812xxxxxxx");

  const updated = await getDb()
    .update(schema.stores)
    .set({ whatsappNumber: number })
    .where(eq(schema.stores.slug, branch.tenant))
    .returning({ name: schema.stores.name, whatsappNumber: schema.stores.whatsappNumber });
  if (updated.length === 0)
    throw new Error(`Cabang ${branch.name} belum ada di database (npm run db:seed)`);
  console.table(updated);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(closeDb);
