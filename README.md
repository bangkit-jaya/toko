# Bangkit Jaya — Catatan Warung

Aplikasi pencatatan katalog, transaksi, bon pelanggan, riwayat, dan laporan warung.

## Menjalankan secara lokal

Prasyarat: [Bun](https://bun.sh/) dan Node.js.

```sh
bun install
bun run dev
```

Jalankan pemeriksaan tipe dan build produksi:

```sh
bun run lint
bun run build
```

## Deploy ke GitHub Pages

Workflow GitHub Actions di `.github/workflows/deploy.yml` membangun dan menerbitkan aplikasi saat ada push ke branch `main`.

1. Pastikan repository bernama `toko` di akun `bangkit-jaya`.
2. Pada GitHub, buka **Settings → Pages** dan pilih **GitHub Actions** sebagai sumber deployment.
3. Push perubahan ke branch `main`. Setelah workflow selesai, aplikasi tersedia di <https://bangkit-jaya.github.io/toko/>.

Build GitHub Pages memakai base path `/toko/`; build lokal tetap memakai `/`.

## Integrasi Google Sheets

Untuk memakai impor Google Sheets dari website ter-deploy, tambahkan `bangkit-jaya.github.io` ke domain yang diizinkan di Firebase Authentication dan periksa konfigurasi OAuth Google. Informasi Firebase di `firebase-applet-config.json` adalah konfigurasi sisi klien, bukan tempat menyimpan secret server.

Data katalog dan transaksi disimpan pada browser pengguna masing-masing. Data tidak otomatis tersinkron antarperangkat atau antar pengguna.

Masa gratis 7 hari dimulai saat aplikasi pertama kali dibuka pada browser/perangkat tersebut. Setelah masa itu, pemberitahuan kontak muncul saat pengguna menyimpan transaksi atau menekan Print belanjaan/Print laporan. Hitungan ini disimpan di browser, sehingga dapat dimulai ulang jika data browser dihapus atau pengguna berpindah perangkat.
