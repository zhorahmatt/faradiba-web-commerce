import { NextResponse, type NextRequest } from "next/server";

import { BRANCH_COOKIE, findBranch } from "@/lib/branches";

/**
 * "/" opens the branch the visitor used last. "/?pilih" always shows the branch chooser.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.searchParams.has("pilih")) return NextResponse.next();
  const branch = findBranch(request.cookies.get(BRANCH_COOKIE)?.value);
  if (!branch) return NextResponse.next();
  return NextResponse.redirect(new URL(`/${branch.code}`, request.url), 307);
}

export const config = { matcher: "/" };
