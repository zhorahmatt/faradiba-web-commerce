/** Load .env.local / .env for CLI scripts (Next.js loads them itself at runtime). */
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
