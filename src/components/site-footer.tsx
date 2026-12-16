import Link from "next/link";

import { BRANCHES, type Branch } from "@/lib/branches";

export function SiteFooter({ branch }: { branch: Branch }) {
  return (
    <footer className="mt-16 border-t border-line bg-cream/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-[2fr_1fr] md:px-6">
        <div className="space-y-2">
          <p className="font-serif text-lg">{branch.name}</p>
          <p className="max-w-md leading-relaxed text-ink-soft">
            Harga dan stok di website ini mengikuti kasir toko dan diperbarui berkala. Stok dicek
            ulang saat kamu membuka halaman produk.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs tracking-wide text-muted uppercase">Cabang lain</p>
          <ul className="space-y-1.5">
            {BRANCHES.filter((b) => b.code !== branch.code).map((b) => (
              <li key={b.code}>
                <Link
                  href={`/${b.code}`}
                  className="text-ink-soft underline-offset-4 hover:underline"
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="h-16 md:hidden" aria-hidden="true" />
    </footer>
  );
}
