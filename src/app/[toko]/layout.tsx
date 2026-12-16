import { Suspense } from "react";

import { BottomNav } from "@/components/nav";
import { RememberBranch } from "@/components/remember-branch";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, SiteHeaderFallback } from "@/components/site-header";
import { branchFrom } from "@/lib/storefront/branch-params";

export default function BranchLayout({ children, params }: LayoutProps<"/[toko]">) {
  return (
    <>
      <Suspense fallback={<SiteHeaderFallback />}>
        <Chrome params={params} part="header" />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Suspense fallback={null}>
        <Chrome params={params} part="footer" />
      </Suspense>
    </>
  );
}

async function Chrome({
  params,
  part,
}: {
  params: Promise<{ toko: string }>;
  part: "header" | "footer";
}) {
  const branch = await branchFrom(params);
  if (part === "header") {
    return (
      <>
        <SiteHeader branch={branch} />
        <RememberBranch code={branch.code} />
      </>
    );
  }
  return (
    <>
      <SiteFooter branch={branch} />
      <BottomNav branch={branch.code} />
    </>
  );
}
