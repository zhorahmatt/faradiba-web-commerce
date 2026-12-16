import { notFound } from "next/navigation";

import { findBranch, type Branch } from "@/lib/branches";

/** Branch from the `[toko]` segment; unknown branches are a 404. */
export async function branchFrom(params: Promise<{ toko: string }>): Promise<Branch> {
  const branch = findBranch((await params).toko);
  if (!branch) notFound();
  return branch;
}

/** First value of a search param. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
