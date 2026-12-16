/**
 * Faradiba branches as they appear in URLs (`/pusat/...`, `/adhiyaksa/...`).
 * `tenant` is the store slug in the database and in KodeOne. Kept in code (not the DB)
 * so the proxy can validate a branch without a database call.
 */
export const BRANCHES = [
  { code: "pusat", tenant: "faradiba", name: "Faradiba Pusat", short: "Pusat" },
  {
    code: "adhiyaksa",
    tenant: "faradiba-adhiyaksa",
    name: "Faradiba Adhiyaksa",
    short: "Adhiyaksa",
  },
] as const;

export type Branch = (typeof BRANCHES)[number];
export type BranchCode = Branch["code"];

/** Cookie that remembers the visitor's last branch, so `/` can send them straight there. */
export const BRANCH_COOKIE = "cabang";

export function findBranch(code: string | undefined | null): Branch | undefined {
  return BRANCHES.find((b) => b.code === code);
}
