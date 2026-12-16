"use client";

import { useEffect } from "react";

import { BRANCH_COOKIE } from "@/lib/branches";

/** Remembers the branch being browsed so the next visit to "/" opens it directly. */
export function RememberBranch({ code }: { code: string }) {
  useEffect(() => {
    document.cookie = `${BRANCH_COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [code]);
  return null;
}
