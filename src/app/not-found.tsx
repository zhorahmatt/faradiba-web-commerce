import Link from "next/link";

import { Wordmark } from "@/components/wordmark";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
      <Wordmark className="text-2xl" />
      <h1 className="font-serif text-2xl font-normal">Halaman tidak ditemukan</h1>
      <p className="leading-relaxed text-ink-soft">
        Produknya mungkin sudah tidak dijual, atau alamatnya salah ketik.
      </p>
      <Link href="/?pilih" className="text-sm font-medium text-accent underline underline-offset-4">
        Kembali ke katalog
      </Link>
    </main>
  );
}
