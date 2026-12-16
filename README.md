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
npm run sync -- --rpm 100       # sinkron pertama: ±730 detail produk, ±8 menit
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
| `npm run sync`                   | Sinkron katalog semua cabang (`--store faradiba`, `--full`, `--rpm 100`)   |
| `npm run store:whatsapp`         | Atur nomor WhatsApp cabang (`--cabang pusat --nomor 0812…`, `--hapus`)     |

## Sinkron katalog

Tiap cabang disinkron dari Catalog API KodeOne: semua halaman `/products`, lalu detail untuk produk
baru, berubah, atau bervarian (stok per warna hanya ada di detail). Produk yang hilang dari daftar
disembunyikan, kecuali bila lebih dari separuh katalog hilang sekaligus: sinkron gagal dan mengirim
alert agar gangguan API tidak mengosongkan website.

Jadwalkan tiap 15 menit dengan memanggil endpoint ini (atau `npm run sync` dari cron server):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/sync
curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/status   # sinkron terakhir per cabang
```

Sinkron pertama jauh lebih lama (semua detail); jalankan lewat `npm run sync`, bukan endpoint.
Riwayat tersimpan di tabel `sync_runs`. Kunci dicabut (401), kunci membuka toko lain, atau sinkron
gagal mengirim alert ke log dan ke `ALERT_WEBHOOK_URL` bila diisi.

## Storefront

Halaman toko ada per cabang: `/pusat/...` dan `/adhiyaksa/...`, jadi tautan yang dibagikan selalu
membuka cabang yang benar. `/` menampilkan pilihan cabang dan berikutnya langsung membuka cabang
terakhir (cookie `cabang`; `/?pilih` menampilkan pilihan lagi).

| Halaman        | Alamat                                         |
| -------------- | ---------------------------------------------- |
| Beranda cabang | `/pusat`                                       |
| Semua produk   | `/pusat/produk?urut=termurah&tersedia=1&hal=2` |
| Kategori       | `/pusat/kategori`, `/pusat/kategori/mukena`    |
| Pencarian      | `/pusat/cari?q=mukena putih`                   |
| Detail produk  | `/pusat/produk/<slug>`                         |
| Keranjang      | `/pusat/keranjang`                             |

- Produk tampil bila aktif dan `available_online`; yang habis tetap tampil dengan label "Habis" di urutan bawah.
- Data katalog di-cache per cabang (segar 5 menit) dan disegarkan begitu sinkron cron selesai.
- Halaman produk mengecek stok ke KodeOne bila data stok lebih tua dari 1 menit, maksimal 20 cek per
  menit per cabang, timeout 3 detik; bila gagal, stok dari database yang dipakai.
- Pencarian memakai `pg_trgm`, jadi salah ketik ringan tetap ketemu; setiap kata harus cocok dengan
  nama, kode, atau warna.
- Foto produk dioptimasi lewat `next/image` untuk host dari `KODEONE_BASE_URL`. Isi `SITE_URL` untuk
  canonical, Open Graph, dan sitemap.

## Keranjang dan pesanan

- Keranjang disimpan di perangkat (localStorage), terpisah per cabang, maksimal 30 baris dan 99 per
  baris. Saat keranjang dibuka, harga dan stok disamakan dengan database.
- Saat pesan, server mengecek stok ke KodeOne untuk tiap produk, lalu menghitung ulang harga dari
  database; harga dari perangkat tidak dipakai. Bila ada yang berubah (habis, stok kurang, harga
  berubah, produk tidak dijual), pesanan belum dibuat dan keranjang disesuaikan untuk dicek lagi.
- Bila cocok, ringkasan pesanan disimpan (`orders`, `order_items`: kode `FD-MMDD-XXXX`, barang,
  harga, cara terima) lalu pembeli diarahkan ke WhatsApp cabang dengan pesan yang sudah terformat.
  Nama, nomor HP, dan alamat pembeli hanya ada di pesan WhatsApp, tidak disimpan di database.
- Pemesanan untuk cabang dibuka begitu nomornya diatur dengan `npm run store:whatsapp`; sebelum itu
  halaman keranjang menampilkan keterangan belum dibuka.
- Batas 5 pesanan per 10 menit per alamat IP (per instance server).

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
