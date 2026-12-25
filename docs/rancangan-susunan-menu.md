# Rancangan susunan menu, pengaturan, dan riwayat stok

Status: ketiga tahap sudah dikerjakan (29-11-2026). Catatan pengerjaan ada di akhir tiap tahap. Yang belum dikerjakan ada di
"Di luar rancangan ini" dan "Pertanyaan untuk pemilik toko".

## Latar

Tampilan KasirJet sudah modern, tetapi cara menyusun menu dan pengaturannya masih mengikuti Toko Pro lama:
menu dikelompokkan menurut jenis data (Master Data lawan Transaksi), pengaturan memakai istilah teknis, dan
tidak ada cara melihat asal-usul angka stok satu barang. Layar kasir tidak termasuk masalah ini.

## Yang tidak berubah

- Shortcut, urutan Enter, dan alur layar kasir.
- Posisi dan ukuran kontrol di layar yang dibangun `VbForm`. Rancangan ini hanya mengubah menu, layar Pengaturan
  (dibuat tangan, bukan `VbForm`), dan menambah satu dialog baru.
- Nama pilihan menu yang sudah ada (Data Barang, Stok Opname, dan seterusnya). Yang berpindah hanya letaknya.
- Tabel `mdmenu`, `menu.json`, `tseting`, dan kunci pengaturan per komputer (`tokopro.*`). Hak akses yang tersimpan tetap berlaku.

## Tahap 1: Layar Pengaturan Program

### Masalah

1. **Pengaturan toko dan pengaturan komputer ini tercampur.** Sebagian disimpan di database dan berlaku untuk semua komputer
   (`tseting`, hanya Manager yang bisa mengubah). Sebagian lagi disimpan per komputer (`localStorage`, siapa pun bisa mengubah).
   Keduanya tampil berdampingan tanpa penanda. Contoh di tab Transaksi: "Tampilkan semua data saat membuka Master Data"
   (per komputer) berada di antara "Izinkan Stok Minus" dan "Izinkan Kasir mengisi Diskon" (berlaku untuk toko).
   Di mode Komputer Pusat, bedanya makin penting: pengaturan toko disimpan di Pusat (`save_settings` termasuk golongan Data)
   dan berlaku di semua komputer, sedangkan printer diatur di tiap komputer.
2. **Tab dikelompokkan menurut asal form VB, bukan menurut topik.** Tab Transaksi dibuka dengan 14 kotak centang dalam satu daftar,
   dari login sampai kursor setelah scan. Header dan footer struk (pengaturan toko) ada di tab Peralatan bersama printer (per komputer).
3. **Istilah teknis dan istilah lama.** Contoh: `###,##0.00`, Kode Drawer `27,112,0,64,240`, Jenis Printer
   Direct/Custom/Direct-Custom, Mode Scan Grid/TextBox, "Home Background".
4. **Satu pilihan berbahaya tidak terlihat berbahaya.** "Aktifkan User Login saat masuk" yang dimatikan membuat KasirJet
   langsung masuk sebagai Administrator level Manager tanpa kata sandi (`masuk_bawaan`, `src-tauri/src/auth.rs`).
   Kotak ini terselip di antara pengaturan harga.
5. **Ada pilihan yang tidak berpengaruh apa pun.** File Background disimpan (`tokopro.background`), tetapi tidak dipakai
   di layar mana pun. Di aplikasi lama, file ini menjadi gambar latar jendela utama.

### Susunan baru

Lima tab. Tab yang hanya berlaku untuk komputer ini diberi keterangan di bawah judulnya:
"Pengaturan di tab ini hanya berlaku untuk komputer ini."

| Tab | Isi | Disimpan di |
|---|---|---|
| Toko | Nama usaha sampai website, logo, header dan footer struk | Database (`tseting`), logo per komputer |
| Penjualan | Izin kasir mengubah harga dan diskon, stok minus, promo, harga level, multi satuan, batas kredit, tempo piutang, poin member | Database |
| Pembelian dan Kas | Update harga beli, update harga jual dari margin, hubungkan transaksi dengan kas, jenis non tunai (tombol) | Database |
| Keamanan | Minta login saat dibuka (dengan peringatan), profil pengguna (tombol) | Database |
| Komputer Ini | Printer struk, laci kasir, format angka struk, tempat scan barcode, kursor setelah scan, isi otomatis jumlah bayar, tampilkan semua data, foto barang, layar pertama, ukuran tampilan, tema | `localStorage` |

Bagian yang jarang diubah (Kode Drawer, Port Drawer) masuk ke kelompok "Lanjutan" yang tertutup di tab Komputer Ini.
Untuk Kasir, isian yang disimpan di database tampil tetapi tidak bisa diubah (seperti sekarang, `bisaUbah`).

### Teks baru

| Sekarang | Usulan |
|---|---|
| Aktifkan User Login saat masuk | Minta nama pengguna dan kata sandi setiap KasirJet dibuka. Keterangan saat dimatikan: "Siapa pun yang membuka KasirJet akan masuk sebagai Manager." |
| Hubungkan Semua Transaksi dengan Kas | Catat setiap penjualan dan pembelian ke Transaksi Kas |
| Izinkan Stok Minus saat Penjualan | Boleh menjual barang yang stoknya sudah habis |
| Konfirmasi saat Batas Kredit terlampaui | Tanya dulu kalau piutang pelanggan melewati batas kredit |
| Isi otomatis Jml. Bayar = Total Transaksi | Isi jumlah bayar dengan total belanja |
| Tampilkan semua data saat membuka Master Data | Tampilkan semua barang, pelanggan, dan supplier begitu layarnya dibuka |
| Arahkan kursor ke kolom Jumlah setelah scan | Pindah ke kolom Jml setelah barang di-scan |
| Mode Scan Barcode: Grid / TextBox | Tempat scan barcode: Di tabel / Kotak di atas tabel |
| Pilihan Home Screen: Home Background / Dashboard Transaksi | Layar pertama setelah masuk: Home / Dashboard |
| Format Qty: `###,##0.00` | Angka jumlah di struk: `1.235` / `1.234,5` / `1.234,50` (pilihan berupa contoh, nilai tersimpan tetap pola lama) |
| Format Harga: `###,##0` | Angka harga di struk: `4.500` / `4.500,00` |
| Jenis Printer: Direct / Custom / Direct-Custom | Cara mencetak struk: Langsung ke printer struk / Lewat jendela cetak Windows / Langsung, tanpa pratinjau struk |
| Kode Drawer | Kode buka laci (ubah hanya kalau laci tidak terbuka) |
| File Background | Dihapus dari layar. Nilai yang tersimpan dibiarkan. |

Sebelum mengganti label Jenis Printer, cek arti ketiga nilainya di kode dekompilasi (`../analisis/dekompilasi/kode/*.c`,
cari `JnsPrinter`). Yang terlihat di kode baru: `Custom` membuka jendela cetak Windows (`pakaiCetakLangsung`,
`src/components/Struk.tsx`), dan `Direct-Custom` mematikan pratinjau struk di dialog Bayar (`Transaksi.tsx`, `previewMati`).

Panduan (`src/pages/Panduan.tsx`, bab Pengaturan) dan README ikut diperbarui.

### File

`src/pages/Pengaturan.tsx`, `src/pages/localSettings.ts` (label pilihan saja), `src/pages/Panduan.tsx`.

### Catatan pengerjaan Tahap 1 (28-11-2026)

Sudah dikerjakan. Yang berbeda dari usulan di atas, setelah dicek ke kode:

- **Jenis Printer.** Di `FrmTransJualBayar` lama: Direct mengirim teks struk langsung ke printer (kertas A4/A5 lewat laporan),
  Custom membuka laporan struk di jendela pratinjau, dan Direct-Custom mencetak laporan struk tanpa pratinjau sekaligus mematikan
  Preview Struk. Di KasirJet, Custom membuka jendela cetak Windows dan Direct-Custom mencetak seperti Direct sambil mematikan
  "Lihat struk dulu". Label: "Langsung ke printer struk", "Lewat jendela cetak Windows", "Langsung, tanpa lihat struk dulu"
  (memakai istilah di jendela Pembayaran, bukan "pratinjau").
- **Hubungkan kas** juga mencatat retur dan pelunasan (`insert_kas_transaksi` di `retur.rs`, `aktiftranskas` di `pelunasan.rs`).
  Label: "Catat penjualan, pembelian, retur, dan pelunasan ke Transaksi Kas".
- **Tampilkan semua data** hanya berlaku untuk Data Barang dan Cari Barang (`tampilkanSemuaBarang` di `Master.tsx` dan `CariBarang.tsx`),
  bukan pelanggan dan supplier. Label: "Tampilkan semua barang begitu Data Barang atau Cari Barang dibuka", dengan keterangan
  bahwa Cari Barang juga menyaring sambil mengetik.
- **Foto barang** dihapus dari layar, sama seperti File Background: `aktifFoto` dan `lokasiFoto` tidak dibaca di kode mana pun,
  karena foto disimpan di folder aplikasi sendiri. Nilai tersimpannya dibiarkan.
- **Minta login**: selain keterangan merah saat mati, mematikannya meminta konfirmasi ("Ya, matikan").
- Teks yang tidak ada di tabel: Header/Footer Struk menjadi "Atas struk, baris 1" dan seterusnya (bagian "Tulisan di struk");
  Jenis Port menjadi "Sambungan printer"; Nama / Port Printer menjadi "Nama printer"; Port Drawer menjadi "Sambungan laci";
  "Tampilkan konfirmasi sebelum mencetak struk" menjadi "Tanya dulu sebelum mencetak struk"; "Aktifkan Cash Drawer (Laci Kasir)"
  menjadi "Buka laci kasir setiap penjualan disimpan". Kotak Contoh/Hasil format angka dihapus karena pilihannya sudah berupa contoh.
- Semua label di layar memakai huruf kapital hanya di awal (kecuali nama menu dan tombol seperti Transaksi Kas, Data Barang,
  Profil Pengguna). "Izinkan Kasir mengubah Harga Jual/mengisi Diskon" menjadi "Kasir boleh mengubah harga jual" dan
  "Kasir boleh mengisi diskon", sejajar dengan "Boleh menjual barang yang stoknya sudah habis". "Min. Transaksi Poin" dan
  "Jml. Poin Didapat" menjadi "Minimal transaksi poin" dan "Jumlah poin didapat".
- Untuk Kasir, tab yang disimpan di database menampilkan "Hanya Manager yang bisa mengubah pengaturan di tab ini."
- Panduan, pesan error (`auth.rs`, `peralatan.rs`), dan komentar kode sudah memakai nama tab dan label baru.

## Tahap 2: Menu header

### Masalah

Tombol Master Data berisi delapan hal yang tidak berhubungan: barang beserta kelompok, kategori, dan satuannya, lalu jenis non tunai,
supplier, pelanggan, dan karyawan. Pemilik toko yang ingin menambah pelanggan harus tahu bahwa pelanggan adalah "master data".
Home sudah dikelompokkan menurut pekerjaan (Transaksi & Kasir, Inventori & Pembelian, Keuangan & Laporan), jadi
sekarang ada dua peta yang berbeda.

### Susunan baru

Tombol Master Data dihapus. Isinya dipindah ke tempat pekerjaannya:

| Tombol | Isi (garis = pemisah) |
|---|---|
| Penjualan | Transaksi Penjualan, Order Penjualan, Retur Penjualan, Pelunasan Piutang — **Data Pelanggan** |
| Pembelian | Transaksi Pembelian, Order Pembelian, Retur Pembelian per Transaksi, Retur Pembelian per Barang, Pelunasan Hutang — **Data Supplier** |
| Barang (dulu Inventori) | **Data Barang, Data Kelompok, Data Kategori, Data Satuan** — Stok Awal, Stok Opname — Promo Penjualan, Promo Bonus Produk — Cetak Barcode, Cetak Price Tag, Katalog Barang |
| Laporan | Tetap |
| Keuangan | Tetap |
| Pengaturan | Pengaturan Program, **Data Jenis Non Tunai, Data Karyawan**, Pengaturan Pengguna — Pengaturan Database, Alat Bantu Program |
| Bantuan | Tetap |

Delapan pilihan Master Data semuanya tetap ada, dengan nama yang sama. Bilah header berkurang satu tombol, jadi
versi ringkas (`@min-[1300px]/nav:`) lebih jarang terpakai.

### Cara mengerjakan

Polanya sama dengan menu Laporan (`susunLaporan`, `src/vb/shell.ts`):

1. Buat fungsi yang memindahkan daun menurut `namamenu` ke induk barunya, untuk `MENU_HEADER` dan `MENU_AKSES`.
   Daun tetap objek menu asli (`idmenu` sama), jadi `allowedFor`, `require_menu`, dan `mdusermenu` tidak berubah.
2. Induk lama `mnMasterData` tetap ada di `mdmenu` dan `menu.json`, hanya tidak tampil. `tests_akses.rs` memeriksa
   nilai akses induk ini, jadi tes itu tetap berlaku.
3. `TOOLBAR`: hapus tombol `master`, ganti caption `inv` menjadi "Barang".
4. `App.tsx` (`activeKey`, pemetaan halaman ke tombol aktif): sekarang `master`, `satuan`, `kelompok`, `kategori`,
   dan `nontunai` semuanya ke tombol `master`. Ubah menjadi: `master` dengan tab pelanggan ke Penjualan, tab supplier ke
   Pembelian, tab karyawan ke Pengaturan, tab barang serta `satuan`/`kelompok`/`kategori` ke Barang, dan `nontunai` ke Pengaturan.
5. Home: ganti judul kelompok "Inventori & Pembelian" supaya sama dengan nama tombol.
6. Perbarui Panduan, README (tabel Menu), dan CLAUDE.md bila menyebut Master Data.

### Risiko

Pengguna lama mencari Data Barang di Master Data. Nama pilihannya tetap sama, jadi cukup satu kalimat di catatan rilis
dan di Panduan: "Data Barang sekarang ada di menu Barang, Data Pelanggan di Penjualan, Data Supplier di Pembelian."

### Catatan pengerjaan Tahap 2 (28-11-2026)

Sudah dikerjakan sesuai usulan, dengan tombol "Barang" dan Data Karyawan di Pengaturan (pertanyaan 1 dan 2 belum dijawab
pemilik toko). Susunannya ada di satu tempat, `SUSUNAN_MENU` (`src/vb/shell.ts`):

- Garis pemisah dihitung dari kelompok di `SUSUNAN_MENU` dan dari pilihan yang tampil (`pisahMenu`), jadi kelompok tetap terpisah
  walau pilihan pertamanya dimatikan di Hak Akses. Garis lama (sebelum Retur, sebelum Pelunasan Hutang) tetap ada.
- Tombol aktif di header dihitung dari susunan menu (`tombolAktif`), bukan daftar halaman yang ditulis tangan. Halaman `master`
  dicocokkan dengan tab-nya. Memindah satu pilihan di `SUSUNAN_MENU` cukup; tombol aktif ikut sendiri.
- Layar Hak Akses memakai susunan dan nama tombol yang sama dengan header. Yang disimpan tetap daun menu asli.
- Judul kelompok Home memakai nama tombol (`captionTombol`).

## Tahap 3: Riwayat stok per barang

### Masalah

Data Barang menampilkan Stok Awal, Stok Masuk, Stok Keluar, Stok Opname, dan Stok Akhir, tetapi tidak ada cara melihat
transaksi mana yang membentuk angka itu. Kalau stok di layar berbeda dengan di rak, pemilik toko tidak bisa menelusurinya.
Laporan Daftar Barang Detil hanya menampilkan angka akhir per barang, bukan riwayatnya.

### Usulan

Dialog **Riwayat Stok**, dibuka dari tombol di toolbar Data Barang untuk baris yang terpilih.

| Bagian | Isi |
|---|---|
| Kepala | Kode, nama, satuan dasar, stok akhir sekarang |
| Filter | Tanggal dari s/d (bawaan: 3 bulan terakhir) |
| Tabel | Tanggal, No. Transaksi, Jenis (Penjualan, Pembelian, Retur Penjualan, Retur Pembelian, Stok Opname, Stok Awal), Pelanggan/Supplier, Masuk, Keluar, Sisa |
| Bilah total | Total masuk, total keluar, stok akhir |

Enter atau klik dua kali pada baris membuka nota itu (pola telusur Laporan).

### Data

Tidak perlu tabel baru. Semua perubahan stok sudah tercatat di `transaksidetil` (kolom `jml` dalam satuan dasar),
dengan aturan dari trigger `transaksidetil_insert`:

| Kode | Arti | Pengaruh ke stok |
|---|---|---|
| TJ, RB | Penjualan, Retur Pembelian | Keluar |
| TB, RJ | Pembelian, Retur Penjualan | Masuk |
| OP | Stok Opname | Selisih (bisa plus atau minus) |
| SA | Stok Awal | Mengganti angka stok awal, bukan menambah |
| SO, PO | Order | Tidak memengaruhi stok, tidak ditampilkan |

Kolom Sisa dihitung dari `mdbarang.stokawal` ditambah semua mutasi sampai baris itu, supaya baris terakhir selalu sama
dengan Stok Akhir di Data Barang. Stok awal yang diisi di form barang baru tidak punya transaksi; ia tampil sebagai baris
pertama "Stok awal". Baris SA tampil sebagai keterangan ("Stok awal diubah menjadi 120") tanpa angka masuk atau keluar.
Barang berjenis Jasa tidak punya riwayat.

Kalau jumlah mutasi tidak sama dengan `stokmasuk`/`stokkeluar`/`stokopname` di `mdbarang`, dialog menampilkan pesan:
"Angka stok barang ini tidak cocok dengan riwayatnya. Manager bisa membetulkannya di Alat Bantu Program, Perbaiki Stok dan Harga,
Hitung Ulang Stok Akhir Barang." Tombol itu (`hitung_ulang_stok`, `src-tauri/src/alat.rs`) menghitung ulang ketiga kolom
dari `transaksidetil` dengan aturan yang sama, jadi sesudahnya riwayat dan Data Barang pasti cocok.
Hapus Transaksi di Alat Bantu sudah mengembalikan stok (`kembalikan_stok`), jadi tidak menimbulkan selisih.

### Backend

- Perintah baru `riwayat_stok(kodebarang, tgl_dari, tgl_sampai)` di `src-tauri/src/inventori.rs`, dengan `require_menu("mnMDDataBarang")`.
- Daftarkan di `golongan.rs` sebagai Data (dikirim ke Pusat). Ini perintah baca, jadi tidak masuk `perintah_simpan`.
- Tes di `inventori.rs`: penjualan, pembelian, retur, opname, dan stok awal menghasilkan Sisa terakhir sama dengan `stokakhir`.
- Tiru di `src/dev/tauriMock.ts` supaya dialognya bisa dilihat di browser dev.

### Yang perlu diperhatikan

- **Baris barang tanpa nota.** Data dari Toko Pro lama bisa punya baris `transaksidetil` yang notanya tidak ada
  (lihat komentar di `tests_banding_lama.rs`). Query harus berangkat dari `transaksidetil` dengan `LEFT JOIN transaksi`,
  dan baris tanpa nota tetap dihitung di Sisa. Tampilkan sebagai "Tanpa nota" di atas baris lain (tanpa tanggal),
  dan jangan sembunyikan oleh filter tanggal, supaya Sisa tetap cocok.
- **Filter tanggal.** Sisa di baris pertama yang tampil = stok awal + semua mutasi sebelum tanggal mulai. Jangan menghitung
  Sisa hanya dari baris yang tampil.
- **Hapus Data di Alat Bantu** tidak mengubah stok akhir. Jumlah dari nota yang dihapus dipindah ke stok awal (`pindah_mutasi_ke_stok_awal`), jadi tidak menimbulkan selisih.

### Catatan pengerjaan Tahap 3 (28-11-2026)

Sudah dikerjakan (`riwayat` di `src-tauri/src/inventori.rs`, `src/pages/RiwayatStok.tsx`). Yang berbeda dari usulan:

- Mutasi sebelum tanggal mulai tampil sebagai satu baris "Sebelum (tanggal)", bukan disembunyikan, supaya bilah total tetap
  seimbang: stok awal + masuk - keluar = Sisa di baris terakhir.
- Baris SA memakai stok awal yang tersimpan sekarang sebagai titik mulai, seperti rumus stok akhir. Karena itu Sisa sebelum
  baris SA terakhir bukan stok pada saat itu; baris "Stok awal" diberi keterangan "Angka stok awal saat ini".
- Kalau tanggal akhir sebelum hari ini, bilah total menulis "Sisa per (tanggal)", bukan "Stok akhir".
- **Belum dikerjakan:** Enter atau klik dua kali untuk membuka nota dari baris riwayat.

## Tahap 4: Menu Pengaturan lebih mudah ditebak (dikerjakan 24-12-2026)

- Pilihan di menu Pengaturan punya keterangan kecil di bawah namanya (`KETERANGAN_MENU`, `src/vb/shell.ts`). Nama menunya tetap.
- Pengaturan Program, Pengaturan Pengguna, dan Pengaturan Database bertanya dulu sebelum perubahan yang belum disimpan hilang: saat ditutup, saat pindah
  menu, saat Ganti Pengguna, dan saat KasirJet ditutup. Layarnya memakai `useBelumDisimpan` (`src/lib/belumDisimpan.ts`), yang bertanya `App.tsx`.
  Pengaturan Pengguna juga bertanya saat memilih pengguna lain atau menekan Baru, karena isian di kanan ikut berganti.
- Pilihan backup otomatis pindah dari Pengaturan Database ke Alat Bantu Program, tab Backup Data, dan langsung tersimpan.
  Folder backup di tab itu juga langsung tersimpan. Kunci penyimpanannya tetap `tokopro.autoBackup` dan `tokopro.folderBackup`.
- Tombol "Perbaiki Data" di tab Backup Data menjadi "Perbaiki File Data", dan tab "Perbaiki Data" menjadi "Perbaiki Stok dan Harga".

## Di luar rancangan ini, untuk dibicarakan

- **SQL Editor di Alat Bantu.** Tab ini menjalankan perintah database apa pun dan tampil bagi setiap Manager. Usulan: sembunyikan
  di balik pilihan "Tampilkan alat untuk teknisi". Perlu keputusan pemilik toko, karena aplikasi lama menampilkannya.
- **Kolom stok di Data Barang.** Setelah Riwayat Stok ada, kolom Stok Awal/Masuk/Keluar/Opname bisa disembunyikan secara bawaan.
  Jangan dikerjakan tanpa persetujuan pemilik toko: kolom ini sama dengan layar lama.
- **Retur Pembelian per Transaksi dan per Barang** bisa disatukan menjadi satu layar dengan pilihan di awal. Bedanya cukup jelas
  bagi pengguna lama, jadi tidak mendesak.

## Pertanyaan untuk pemilik toko

1. Tombol "Inventori" diganti "Barang": setuju, atau tetap "Inventori"?
2. Data Karyawan di Pengaturan, atau di Penjualan (karena dipakai untuk sales)?
3. SQL Editor disembunyikan atau tetap tampil?
