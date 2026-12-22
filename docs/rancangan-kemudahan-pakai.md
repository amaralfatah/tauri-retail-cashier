# Rancangan kemudahan pakai

Status: sudah dikerjakan (22-12-2026), belum dirilis. Yang belum dicoba ada di "Belum diuji".

## Latar

Tampilan KasirJet sudah modern, tetapi beberapa kebiasaan Toko Pro lama masih merugikan pengguna: isian hilang tanpa peringatan,
barang baru harus didaftarkan dulu di layar lain, nota salah hanya bisa dihapus lewat Alat Bantu, dan data toko tidak punya cadangan
kecuali seseorang mencentang pilihannya. Yang terasa jadul bukan lagi bentuknya, melainkan akibat dari satu tombol yang salah ditekan.

## Batasan utama

Layar kasir dan sejenisnya sudah dipakai orang yang sama selama 8 tahun. Kecepatan mereka berasal dari hafalan, jadi:

- Tidak ada kontrol yang pindah, shortcut yang berganti, atau arti Enter yang berubah.
- Bantuan baru hanya muncul saat dibutuhkan, tidak mengambil fokus dari kotak scan, dan bisa diabaikan.
- Layar tetap dibuka kosong. Isian lama tidak pernah kembali sendiri, supaya barang satu pelanggan tidak tercampur dengan pelanggan lain.
- Tombol Batal tetap langsung mengosongkan layar tanpa bertanya.

## Yang berubah

| Kejadian | Dulu | Sekarang |
|---|---|---|
| Pindah layar, listrik padam, atau ganti pengguna di tengah isian | Isian hilang | Kartu "Ada … yang belum selesai" dengan tombol Lanjutkan dan Buang |
| Batal tertekan tanpa sengaja | Isian hilang | Kartu "… baru saja dikosongkan" dengan tombol Urungkan (Ctrl+Z) |
| Barang yang di-scan belum terdaftar (Pembelian, Order Pembelian, Stok Awal, Stok Opname) | Tutup nota, buka Data Barang, isi formulir panjang, ulangi nota | Tombol "Daftarkan barang ini": isi nama dan harga, barang langsung masuk tabel |
| Nota salah | Alat Bantu, Hapus Transaksi, tanpa catatan | Manager membuka notanya di Laporan, klik Batalkan Nota, isi alasan. Jejaknya ada di laporan Nota Dibatalkan |
| Menutup aplikasi | Cadangan dibuat hanya kalau dicentang, dan hanya lewat menu Keluar | Cadangan selalu dibuat kecuali dimatikan, juga lewat tombol X |
| Pesan "Data sudah disimpan" | Harus ditutup | Menutup sendiri setelah 2 detik. Enter dan Esc tetap menutupnya |

Layar penjualan hanya mendapat kartu draf dan Urungkan. Pesan kode tidak ditemukan di sana tetap sama, dengan satu tombol Tutup.

## Keputusan

- **Draf disimpan di `localStorage`, per komputer dan per pengguna.** Komputer Kasir tidak membuka database, dan isian yang belum disimpan
  tidak perlu diketahui komputer lain. Umurnya 7 hari, paling banyak 3 draf lama per layar.
- **Draf diperiksa dulu sebelum dilanjutkan.** Kalau isinya ternyata sudah tersimpan sebagai nota, KasirJet memberi tahu dan tidak
  membuat nota kedua. Harga dan stok barang diambil ulang, kecuali harga yang diketik sendiri. Stok buku di opname dipertahankan,
  karena hitungan di rak dibandingkan dengan stok pada saat itu.
- **Cadangan otomatis menyala untuk semua instalasi** yang belum pernah menyimpan pilihan ini. Yang pernah mematikannya di KasirJet tetap mati.
- **Pembatalan nota memakai aturan Hapus Transaksi yang sudah ada.** Nota yang pernah diretur atau piutang/hutangnya sudah dibayar ditolak.
  Catatannya ditulis dalam satu transaksi database dengan penghapusannya. Cadangan dibuat lebih dulu, dan 10 yang terakhir disimpan.
- **Kelompok, kategori, dan supplier "Umum" dibuat saat dibutuhkan**, bukan diisi di database baru. Toko yang sudah punya data tidak mendapat baris tambahan.

## Bug lama yang ikut dibetulkan

- Setelah menjawab "Ya, batalkan" saat menutup layar kasir, barangnya masih ada ketika layar dibuka lagi.
- Kembali ke layar kasir dari layar lain tidak menaruh kursor di kotak scan, kecuali toko memakai kotak scan terpisah.
- Kotak pesan tidak mengembalikan kursor ke kotak semula setelah ditutup.

## Belum diuji

Pengujian dilakukan lewat tes otomatis dan di browser dengan data contoh. Yang masih perlu dicoba di jendela aplikasi sebenarnya:

- Cadangan otomatis saat menekan tombol X, di Windows dan macOS.
- Draf setelah aplikasi dimatikan paksa. WebView menulis `localStorage` ke disk beberapa detik setelah berubah, jadi isian terakhir bisa tidak ikut.

## Di luar rancangan ini

- Promo, Pelunasan, dan Pengaturan tidak memakai draf. Isiannya pendek, dan melanjutkan pelunasan lama berisiko salah jumlah.
- SQL Editor dan Alat Bantu tetap seperti semula. Keputusannya menunggu pemilik toko (lihat `rancangan-susunan-menu.md`).
- Cadangan otomatis yang gagal dibuat saat keluar belum memberi tahu pengguna.
