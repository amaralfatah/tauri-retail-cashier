# Rancangan layar Laporan

Status: tahap 1 sudah dikerjakan di branch `perbaikan/laporan-satu-layar`. Tahap 2 belum dikerjakan.

## Masalah layar lama

1. **Filter muncul sebagai dialog sebelum ada data.** Untuk mengganti tanggal, pengguna menekan Ubah Filter,
   dialognya terbuka lagi, lalu Tampilkan.
2. **Hasil hanya tampil sebagai kertas A4.** Pengguna membaca angka di layar seperti membaca kertas cetak,
   dan totalnya baru ada di halaman terakhir.
3. **Pindah rincian berarti menutup laporan.** Dari Penjualan Harian ke Penjualan Bulanan, pengguna harus kembali
   ke menu dan mengisi filter lagi.
4. **Tampilannya tidak sama dengan layar lain.** Data Barang dan Transaksi Kas sudah punya pola toolbar, baris filter,
   panel angka, tabel, dan bilah total. Laporan tidak.

### Menu header Laporan

Dulu 4 submenu dengan 28 pilihan. Karena Rincian sekarang dipilih di layar, menu header diringkas (`MENU_HEADER`,
`src/vb/shell.ts`) menjadi satu pilihan per laporan, dengan kelompok lama:

- Data Penjualan: Penjualan, Order Penjualan, Retur Penjualan, Daftar Piutang, Daftar Pelunasan Piutang
- Data Pembelian: Pembelian, Order Pembelian, Retur Pembelian, Daftar Hutang, Daftar Pelunasan Hutang
- Data Inventori: Stok Barang, Penjualan Barang, Stok Opname
- Laba Rugi (langsung, tanpa submenu)

Pilihan di menu membuka laporan di rincian terakhir yang dipilih di komputer itu (`rincianTerakhir`, localStorage);
hasil menelusuri baris tidak diingat. Kalau belum pernah, rincian pertama yang boleh dibuka.

Tabel `MDMENU` dan `menu.json` tidak berubah, jadi hak akses yang sudah tersimpan tetap berlaku. Layar Hak Akses
memakai `MENU_AKSES`: cabang Laporan disusun dengan kelompok dan laporan yang sama, dan daunnya tetap menu asli
(mis. Data Penjualan › Penjualan › Harian).

## Susunan layar

Polanya mengikuti Transaksi Kas (`src/pages/Keuangan.tsx`) dan Data Barang (`src/pages/Master.tsx`):

| Bagian | Isi |
|---|---|
| Toolbar (`VbToolbar`) | Kembali (hanya setelah menelusuri), Cetak (biru), Pratinjau Cetak / Tampilan Tabel, Filter, Muat Ulang, Ekspor (menu format), Tutup |
| Baris filter | Laporan, Rincian, Tanggal / Jatuh Tempo (dari s/d), Kasir, dan setiap filter lain yang sedang dipakai dengan tombol × |
| Panel angka (`bg-display`) | Ringkasan per laporan, mis. Jumlah Nota, Rata-rata per Nota, Total Penjualan |
| Isi | `TabelLayar`: baris dan kolom sama dengan kertas cetak, digambar sebagai tabel aplikasi. Hanya baris di dekat layar yang digambar. Pratinjau Cetak menampilkan `Kertas` yang lama |
| Bilah total | Ringkasan yang sama dalam satu baris, dan Periode di kanan |

Laporan dimuat ulang setiap laporan, rincian, tanggal, atau filter berubah. Tidak ada tombol Tampilkan.

### Laporan dan Rincian

Satu laporan = satu jenis data. "Rincian" memilih cara penyajiannya. Setiap rincian adalah satu laporan asli
(namamenu), jadi rumus, kolom, cetakan, dan hak akses tidak berubah. Daftarnya ada di `SUSUNAN`
(`src/pages/laporan/defs.ts`): 14 laporan dalam kelompok menu lama (Data Penjualan, Data Pembelian, Data Inventori, Laba Rugi).

Nama dan urutan rincian mengikuti menu Laporan lama (Detil, Harian, Bulanan, per Sales, per Barang, dan seterusnya),
supaya pengguna lama langsung mengenalinya. Sempat dicoba nama yang menggambarkan isinya ("Nota per hari",
"Total per hari"), tetapi pemilik toko mengira pilihan Harian dan Bulanan hilang (28-11-2026). Catatan isi:
"Harian" berisi daftar nota per hari, "Bulanan" berisi total tiap hari dalam sebulan, "Detil" berisi nota lengkap dengan barangnya.

Saat pindah laporan atau rincian, hanya tanggalnya yang terbawa. Filter lain dilepas, supaya laporan berikutnya
tidak diam-diam berisi sebagian data.

### Filter

- Setiap filter yang terisi tampil di baris filter dan bisa dilepas dengan tombol ×. Filter itu juga ditulis di bawah periode
  pada kertas dan file ekspor (`src/pages/laporan/saring.ts`).
- Penjualan per Barang bisa disaring menurut Pelanggan, Kasir, dan Sales. Stok Opname bisa disaring menurut Petugas dan supplier barangnya.
- Piutang, Hutang, dan pelunasannya tidak punya filter No. Transaksi dan Kasir, karena keduanya tidak menyaring apa pun di sana.
- Kode yang diketik cocok walaupun huruf besar dan kecilnya berbeda.

### Kolom dan urutan

Urutan kolom sama dengan kertas Toko Pro lama. Laporan stok urut kelompok, kategori, lalu kode barang.
Piutang, Hutang, per Supplier, dan per Sales dikelompokkan menurut kode. Yang tampil namanya; kodenya ikut ditulis kalau ada dua nama yang sama.

### Laporan yang panjang

- `TabelLayar` membagi tabel menjadi potongan 100 baris dan hanya menggambar yang di dekat layar.
- `Kertas` mengukur tinggi baris bertahap, dan hanya mengisi halaman di dekat layar. Saat mencetak, seluruh halaman diisi dulu.
- Komputer kasir menunggu jawaban laporan sampai 60 detik (`waktu_tunggu` di `src-tauri/src/jaringan/klien.rs`); perintah baca lain tetap 10 detik.

### Ekspor

Excel berisi angka dan tanggal asli (`excelLaporan`, perintah `simpan_xlsx_laporan`), jadi bisa dijumlahkan dan disaring. Kode barang tetap teks.
PDF disimpan lewat jendela cetak, karena aplikasi belum punya pembuat PDF sendiri.

### Menelusuri angka

Klik dua kali atau Enter pada baris yang bisa ditelusuri (`buka` pada baris di `Preview.tsx`):

| Dari | Ke |
|---|---|
| Penjualan/Pembelian · Bulanan (satu tanggal) | Harian, tanggal itu |
| Penjualan/Pembelian · Harian, per Sales, per Supplier (satu nota) | Detil, nota itu |
| Laba Rugi · Bulanan (satu bulan) | Laba Rugi · Harian, bulan itu |
| Laba Rugi · Harian (satu tanggal) | Laba Rugi · per Transaksi, tanggal itu |

Kembali (Alt+←) mengembalikan laporan dan filter sebelumnya. Baris hanya bisa ditelusuri kalau laporan tujuannya
boleh dibuka pengguna itu.

### Keyboard

Esc menutup layar (dialog atau menu yang terbuka ditutup lebih dulu), F5 Muat Ulang, Ctrl+P Cetak, Alt+← Kembali.

### Cetak

Cetak selalu mencetak kertas A4 (`Kertas`), bukan tabel layar. Dari tampilan tabel, layar pindah ke Pratinjau Cetak
dan tetap di sana. Dialog cetak baru dibuka setelah halaman dibagi dan logo termuat (`onSiap`, paling lama 3 detik).
Layar tidak boleh kembali ke tabel sesudah `api.cetak()`: perintah itu selesai sebelum dialog cetak ditutup
(macOS dan Windows), dan dialog mencetak apa yang tampil saat itu. Mencoba membuat kertas di luar layar juga
menghasilkan halaman kosong di macOS (28-11-2026).

Kertas laporan per nota (Penjualan/Pembelian Detil, Laba Rugi per Transaksi) mengikuti layout lama
(`analisis/ui/laporan_cetak.json`): kepala nota kiri No. Transaksi, Tanggal, Kasir; kanan Sales, Pelanggan/Supplier,
Catatan.

Format tanggal dan jumlah di semua laporan mengikuti `OutputFormat` layout lamanya (pembantu di `Preview.tsx`):

| Format | Contoh | Dipakai di |
|---|---|---|
| `tglBln` (dd Mmm yyyy) | 28 Nov 2026 | Detil, Harian (kepala tanggal), Order, Retur, Stok Opname, Laba Rugi per Transaksi dan Harian |
| `tglBlnPanjang` (dd Mmmm yyyy) | 28 November 2026 | Penjualan/Pembelian Bulanan |
| `tglPendek` (dd/mm/yy) | 28/11/26 | Penjualan per Barang, Kas |
| `tglID` (dd/mm/yyyy) | 28/11/2026 | per Sales, per Supplier, jatuh tempo Piutang/Hutang, Pelunasan |
| `jml2` (###,##0.00) | 2,00 | Jml barang, stok, margin %, Terlaris, Omset |

Uang tetap tanpa desimal. Singkatan Agustus ditulis "Agu" (belum dicek dengan cetakan lama).

### Hak akses

`AppCtx` sekarang membawa `ditolak` (menu yang dimatikan di Hak Akses). Kotak Laporan dan Rincian hanya menampilkan
pilihan yang boleh dibuka, dan kasir tetap hanya melihat laporan penjualan dan stok (`KASIR_BOLEH`).

## Yang belum dikerjakan

1. **Pemeriksaan hak akses di backend.** `laporan_data` (`src-tauri/src/report.rs`) belum memeriksa pengguna yang
   masuk, level Kasir, maupun hak akses menu; pembatasan masih hanya di tampilan. Di jaringan toko perintah ini
   dikirim dari komputer Kasir ke Pusat. Usulan: `laporan_data` menerima namamenu, lalu memeriksa sesi, `KASIR_BOLEH`
   (dipindah ke Rust), dan `require_menu`, dengan tes di `tests_akses.rs`. Ini berlaku juga untuk layar lama,
   jadi sebaiknya dikerjakan terpisah.
2. **Tabel layar yang bisa diurutkan.** `TabelLayar` masih memakai susunan kertas (kelompok, subtotal). Laporan yang
   isinya daftar biasa (Stok di bawah minimal, Terlaris) bisa dipindah ke `VbGrid` supaya kolomnya bisa diurutkan.
3. **Pilihan cepat tanggal** (Hari ini, Bulan ini, Bulan lalu). Ditunda supaya baris filter tetap sama dengan layar lain.

## File

| File | Isi |
|---|---|
| `src/pages/Laporan.tsx` | Layar Laporan |
| `src/pages/laporan/defs.ts` | `SUSUNAN`, `jenisDari`, `rincianTerakhir`/`ingatRincian` |
| `src/pages/laporan/Preview.tsx` | `TabelLayar`, `ringkasan`, tujuan telusur (`Buka`) pada baris |
| `src/vb/shell.ts` | `MENU_HEADER` (menu Laporan ringkas), `MENU_AKSES` (pohon Hak Akses), `menus` di `allowedFor` |
| `src/vb/VbGrid.tsx` | `ToolItem` mendapat `primary`, `kbd`, dan `menu` |
| `src/vb/modern.css` | Gaya `.lap-layar` |
| `src/appContext.ts`, `src/App.tsx` | `ditolak` dan `setJudul` (nama layar di status bar) |
| `src/dev/tauriMock.ts` | Data contoh laporan penjualan, pembelian, dan laba rugi untuk browser dev |
