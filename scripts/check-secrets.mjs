#!/usr/bin/env node
/**
 * Fails when a credential would end up in git.
 *
 *   node scripts/check-secrets.mjs           scan tracked + untracked (not ignored) files
 *   node scripts/check-secrets.mjs --staged  scan only what is staged (used by the pre-commit hook)
 *
 * Two checks:
 *  1. Known secret shapes (KodeOne keys, GitHub/AWS/Stripe/private keys, DB URLs with passwords).
 *  2. The literal values of secret-looking variables in the local .env files, whatever their shape.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const staged = process.argv.includes("--staged");

const PATTERNS = [
  { name: "KodeOne API key", re: /ko_(live|test)_[A-Za-z0-9]{20,}/ },
  { name: "GitHub token", re: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    name: "Stripe/Midtrans/Xendit secret",
    re: /\b(sk_live_[A-Za-z0-9]{16,}|Mid-server-[A-Za-z0-9_-]{16,}|xnd_production_[A-Za-z0-9]{20,})\b/,
  },
  { name: "Private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  // The repo is public: keep the vendor's endpoint in env only.
  { name: "KodeOne endpoint (simpan di env)", re: /kodekalabs\.com/i },
  {
    name: "Database URL with password",
    re: /postgres(ql)?:\/\/[^:\s/]+:(?!postgres@)[^@\s]{6,}@(?!localhost|127\.0\.0\.1)/,
  },
];

const SECRET_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASS|DATABASE_URL)/i;
const BINARY = /\.(png|jpe?g|webp|ico|gif|pdf|woff2?|ttf|otf|zip)$/i;

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** Secret values from local env files; only long values, to avoid matching ordinary words. */
function localSecretValues() {
  const values = new Map();
  for (const file of [".env", ".env.local", ".env.development.local", ".env.production.local"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#\s]+)"?/);
      if (!m || !SECRET_NAME.test(m[1]) || m[2].length < 12) continue;
      // A DATABASE_URL without a password is not a secret.
      if (/DATABASE_URL/i.test(m[1]) && !/:\/\/[^:/]+:[^@]+@/.test(m[2])) continue;
      values.set(m[2], `${m[1]} dari ${file}`);
    }
  }
  return values;
}

const files = (
  staged
    ? git(["diff", "--cached", "--name-only", "--diff-filter=ACMR"])
    : git(["ls-files", "--cached", "--others", "--exclude-standard"])
)
  .split("\n")
  .filter(Boolean)
  .filter((f) => !BINARY.test(f));

const envFiles = files.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example"));
const literals = localSecretValues();
const hits = envFiles.map((f) => `${f} — berkas env tidak boleh di-commit`);

for (const file of files) {
  let text;
  try {
    text = staged ? git(["show", `:${file}`]) : readFileSync(file, "utf8");
  } catch {
    continue;
  }
  text.split("\n").forEach((line, i) => {
    for (const { name, re } of PATTERNS) if (re.test(line)) hits.push(`${file}:${i + 1} — ${name}`);
    for (const [value, label] of literals)
      if (line.includes(value)) hits.push(`${file}:${i + 1} — nilai ${label}`);
  });
}

if (hits.length) {
  console.error("Rahasia ditemukan, commit dibatalkan:\n" + [...new Set(hits)].join("\n"));
  process.exit(1);
}
console.log(
  `Tidak ada rahasia di ${files.length} berkas${staged ? " yang di-stage" : ""} ` +
    `(${literals.size} nilai env lokal ikut dicek).`,
);
