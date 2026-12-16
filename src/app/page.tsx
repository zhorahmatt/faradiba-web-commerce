import Link from "next/link";

import { ChevronRight } from "@/components/icons";
import { Wordmark } from "@/components/wordmark";
import { BRANCHES } from "@/lib/branches";

/** Branch chooser. Returning visitors skip it (see src/proxy.ts). */
export default function ChooseBranch() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-10 pb-12">
      <Wordmark className="text-2xl" />
      <div className="mt-auto space-y-3 pt-16">
        <h1 className="font-serif text-[2rem] leading-[1.15] font-normal tracking-tight">
          Mukena dan busana muslim, langsung dari toko.
        </h1>
        <p className="leading-relaxed text-ink-soft">
          Pilih cabang untuk melihat katalognya. Harga dan stok mengikuti kasir masing-masing
          cabang.
        </p>
      </div>
      <ul className="mt-8 space-y-3">
        {BRANCHES.map((b) => (
          <li key={b.code}>
            <Link
              href={`/${b.code}`}
              className="flex items-center justify-between rounded-md border border-line bg-paper px-5 py-4 transition hover:border-sand hover:bg-cream"
            >
              <span className="flex flex-col">
                <span className="font-medium">{b.name}</span>
                <span className="text-sm text-muted">Lihat katalog</span>
              </span>
              <ChevronRight className="size-5 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
