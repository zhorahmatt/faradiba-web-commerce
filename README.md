# Faradiba Web Commerce

Storefront mobile-first untuk Faradiba (Pusat & Adhiyaksa). Katalog, harga, dan stok berasal dari
Catalog API KodeOne dan disalin ke Postgres; pengunjung dilayani dari salinan itu.

Dokumen internal (rencana, hasil uji API, referensi UI) disimpan di folder `internal/` yang tidak
masuk git; minta ke tim lewat kanal privat.

## Menjalankan di lokal

Butuh Node 22+ dan Postgres 17.

```bash
cp .env.example .env.local      # isi kunci KodeOne per cabang
createdb faradiba_dev && createdb faradiba_test
npm install
npm run db:migrate && npm run db:seed
npm run dev                     # http://localhost:3000, cek http://localhost:3000/api/health
```

## Perintah

| Perintah                         | Fungsi                                                                     |
| -------------------------------- | -------------------------------------------------------------------------- |
| `npm run check`                  | Scan rahasia, lint, typecheck, format, test (sama dengan CI kecuali build) |
| `npm test`                       | Unit + integrasi; integrasi DB dilewati bila `DATABASE_URL_TEST` kosong    |
| `npm run db:generate`            | Buat migrasi baru setelah mengubah `src/db/schema.ts`                      |
| `npm run db:migrate` / `db:seed` | Terapkan migrasi / isi data dua cabang                                     |
| `npm run check:secrets`          | Gagal bila ada kunci `ko_live_…` di berkas yang dilacak git                |

## Alur kerja

- `main` selalu siap deploy. Kerjakan di branch (`feat/…`, `fix/…`, `chore/…`), buka PR, merge setelah CI hijau.
- Pesan commit mengikuti [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …).
- `npm install` memasang hook pre-commit (`.githooks/pre-commit`) yang menolak commit berisi kunci,
  token, atau nilai rahasia dari `.env.local`. CI menjalankan pemeriksaan yang sama.
- Kunci bocor ke git? Anggap sudah publik: minta KodeOne mencabut dan menerbitkan kunci baru;
  menghapus commit saja tidak cukup.

## Aturan

- Kunci KodeOne **hanya** di env server (`.env.local`, secret hosting). Jangan import `src/env.ts` atau
  `src/db` dari komponen client.
- Produk tidak pernah disatukan lintas cabang berdasarkan SKU.
- `image_url` dan `price_from` diambil dari detail produk, bukan dari daftar.
