import type { Metadata } from "next";
import { Suspense } from "react";

import { CartView } from "@/components/cart/cart-view";
import { Container } from "@/components/section";
import { branchFrom } from "@/lib/storefront/branch-params";
import { getStore } from "@/lib/storefront/data";

export const metadata: Metadata = {
  title: "Keranjang",
  robots: { index: false, follow: false },
};

export default function CartPage({ params }: PageProps<"/[toko]/keranjang">) {
  return (
    <Container width="max-w-3xl" className="pt-6 pb-10">
      <h1 className="mb-6 font-serif text-3xl font-normal tracking-tight">Keranjang</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-cream" />}>
        <Cart params={params} />
      </Suspense>
    </Container>
  );
}

async function Cart({ params }: { params: Promise<{ toko: string }> }) {
  const branch = await branchFrom(params);
  const store = await getStore(branch.tenant);
  return (
    <CartView
      branch={branch.code}
      branchName={branch.name}
      canOrder={Boolean(store?.whatsappNumber)}
    />
  );
}
