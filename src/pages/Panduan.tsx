import { ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { bacaVersi, bukaPembaruan, cekPembaruan, usePembaruan } from "../lib/pembaruan";

/** Isi panduan. Semua tombol dan kunci di sini diambil dari layar yang sudah ada di program. */
type Blok =
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { tabel: string[][]; kepala: [string, string] };

interface Bagian { id: string; judul: string; isi: Blok[] }

const BAGIAN: Bagian[] = [
  {
    id: "masuk", judul: "Masuk, kata sandi, dan level pengguna",
    isi: [
      { p: "Ketik nama user dan kata sandi Anda di layar Login. Tekan Enter atau klik Login." },
      { p: "Kalau akun Anda masih memakai kata sandi sementara, program meminta Anda membuat kata sandi baru dulu. Tanyakan kata sandi sementaranya ke pemilik toko." },
      { p: "Untuk mengganti kata sandi kapan saja, buka Pengaturan, Pengaturan Program, buka tab Keamanan, lalu klik Profil Pengguna." },
      { p: "Kalau Anda lupa kata sandi Manager, klik Lupa kata sandi? di layar Login di komputer Pusat. Kirim kode yang tampil ke pengembang KasirJet lewat WA, lalu ketik kode balasannya dan buat kata sandi baru." },
      { p: "Kalau toko Anda belum punya akun Manager, misalnya setelah pindah dari Toko Pro lama, cara yang sama menjadikan akun Admin sebagai Manager." },
      { p: "Klik Ganti Pengguna di bilah atas kalau orang lain ingin masuk tanpa menutup KasirJet. Klik Keluar untuk menutup KasirJet saat sudah selesai bekerja." },
      { p: "Level pengguna menentukan menu yang bisa Anda buka." },
      {
        kepala: ["Level", "Yang bisa dibuka"],
        tabel: [
          ["Manager", "Semua menu. Level ini milik pemilik toko dan tidak pernah dibatasi."],
          ["Admin", "Menu yang diizinkan pemilik toko di Pengaturan Pengguna."],
          ["Kasir", "Transaksi Penjualan, laporan penjualan dan stok, Pengaturan, dan panduan ini."],
        ],
      },
      { p: "Kalau sebuah menu tidak muncul, berarti akun Anda belum diberi izin. Minta pemilik toko membukanya." },
    ],
  },
  {
    id: "layar", judul: "Layar utama dan pemberitahuan",
    isi: [
      { p: "Menu ada di bilah atas, masing-masing dengan ikon: Home, Ganti Pengguna, Penjualan, Pembelian, Barang, Laporan, Keuangan, Pengaturan, Bantuan, dan Keluar. Klik Home untuk kembali ke layar utama." },
      { p: "Setiap layar punya tombol Tutup di kanan bawah, dengan petunjuk Esc di sebelahnya. Klik Tutup atau tekan Esc untuk menutup layar. Di layar kasir, kalau masih ada barang di tabel, program bertanya dulu karena transaksinya ikut dibatalkan." },
      { p: "Nama layar yang sedang terbuka tampil di kiri bilah status di bagian bawah, disusul nama pengguna, level, dan jam." },
      { p: "Tombol dan kolom yang punya tombol pintas menuliskannya langsung di tombol atau labelnya, misalnya F4 atau Alt+1. Anda tidak perlu menghafal daftarnya." },
      { p: "Tombol bulan atau matahari di bilah atas (tertulis Gelap atau Terang kalau jendela cukup lebar) mengganti tampilan program antara mode terang dan mode gelap. Pilihan Tema di Pengaturan Program, tab Komputer Ini, juga bisa Ikut Sistem." },
      { p: "Pertanyaan yang menghapus atau membatalkan sesuatu memilih Tidak lebih dulu, jadi Enter yang tidak sengaja tidak menghapus apa pun. Anda bisa menjawab dengan huruf Y untuk Ya atau T untuk Tidak." },
      { p: "Pemilik toko bisa memilih layar utama berupa Dashboard. Pilihannya ada di Pengaturan Program, tab Komputer Ini, kolom Layar pertama setelah masuk. Pilihan ini hanya berlaku di komputer yang Anda pakai." },
      { p: "Dashboard menampilkan penjualan dan laba hari ini beserta rata-rata per hari selama 1 bulan terakhir, grafik penjualan dan laba, lima pelanggan dengan belanja terbesar, serta daftar piutang pelanggan. Klik Muat Ulang untuk memuat data terbaru." },
      { p: "Setelah Anda masuk, program memeriksa piutang yang sudah jatuh tempo. Kalau ada, pemberitahuan kecil muncul dari kanan bawah. Klik pemberitahuan itu untuk membuka Pelunasan Piutang, atau klik tanda × di pojoknya untuk menutupnya. Program memeriksa satu kali setelah Anda masuk, dan lagi setiap Anda mengklik Notifikasi di Ringkasan Toko. Pemberitahuan ini hanya muncul untuk pengguna yang boleh membuka Pelunasan Piutang." },
    ],
  },
  {
    id: "kasir", judul: "Penjualan di kasir",
    isi: [
      { p: "Buka Penjualan, lalu Transaksi Penjualan. Kursor sudah ada di kolom Scan Barcode." },
      { p: "Scan barcode barang, atau ketik kode barangnya, lalu tekan Enter. Barang masuk ke tabel. Scan barang yang sama lagi untuk menambah jumlahnya, dengan satuan yang sudah Anda pilih." },
      { p: "Untuk langsung mengisi jumlah, ketik jumlah, tanda bintang, lalu kode. Contohnya 3*A001 memasukkan 3 barang dengan kode A001." },
      { p: "Jumlah boleh pecahan, misalnya 1,5 atau 1,25. Titik yang diikuti tiga angka dibaca ribuan, jadi 1.250 berarti seribu dua ratus lima puluh." },
      { p: "Kalau kolom scan kosong lalu Anda tekan Enter, daftar barang terbuka untuk dicari." },
      { p: "Klik baris di tabel untuk mengubah jumlah atau harga. Pilih barang lalu tekan Delete untuk menghapusnya dari tabel. Untuk mengosongkan isi satu sel saja, tekan Backspace." },
      { p: "Untuk mengganti satuan, misalnya ke HRW atau BND10, klik kolom Satuan di baris barangnya lalu tekan F10 atau Enter, dan pilih satuannya. Harganya ikut satuan itu. Kalau barangnya salah, klik kolom Kode lalu tekan F10 untuk menggantinya." },
      { p: "Pilih kasir, pelanggan, sales, dan isi catatan kalau perlu. Klik ikon kaca pembesar di samping kolomnya untuk membuka daftar." },
      { p: "Tombol keyboard di layar ini:" },
      {
        kepala: ["Tombol", "Fungsi"],
        tabel: [
          ["F1", "Kembali ke kolom Scan Barcode"],
          ["F3", "Ambil Order: memakai order penjualan yang sudah dibuat"],
          ["F4", "Bayar"],
          ["F6", "Batal: mengosongkan semua barang di tabel. Kalau tertekan tanpa sengaja, tekan Ctrl+Z"],
          ["F7", "Tunda: simpan transaksi dulu, bayar nanti"],
          ["F8", "Buka Tundaan: lanjutkan transaksi yang ditunda"],
          ["F9", "Cek Poin pelanggan (kalau poin member aktif)"],
          ["F10", "Cari barang di daftar. Di kolom Satuan: pilih satuan. Di kolom Kode: ganti barang di baris itu"],
          ["Delete", "Hapus barang yang dipilih di tabel"],
          ["Esc", "Tutup layar"],
          ["Alt + T", "Pindah ke kolom scan atau tabel"],
          ["Alt + 1", "Ke kolom Tanggal"],
          ["Alt + 2", "Pilih kasir (hanya untuk level selain Kasir)"],
          ["Alt + 3", "Pilih pelanggan"],
          ["Alt + 4", "Pilih sales"],
          ["Alt + 5", "Ke kolom Catatan"],
        ],
      },
      { p: "Barang yang belum dibayar disimpan di komputer ini. Kalau listrik padam atau Anda ganti pengguna, buka lagi layar ini dengan akun yang sama, lalu klik Lanjutkan di bagian bawah tabel. Klik Buang kalau tidak dipakai lagi. Isian pembelian, order, retur, stok awal, dan stok opname juga disimpan seperti ini, selama 7 hari." },
      { p: "Tekan Bayar (F4) kalau semua barang sudah masuk. Jendela Pembayaran terbuka dan menampilkan total belanja." },
      { ul: [
        "Pilih cara bayar: Tunai (Alt+1), QRIS (Alt+2), atau Debit/Kartu (Alt+3). Untuk QRIS dan Debit, isi nomor referensi dari struk EDC atau QRIS.",
        "Isi uang yang diterima (Alt+B). Tombol Uang pas (Alt+U) dan pecahan uang di bawahnya mengisi jumlahnya sekali klik. Kembaliannya dihitung otomatis.",
        "Klik Diskon, biaya lain, uang muka, dan non tunai (Alt+L) untuk mengisi diskon, biaya lain, uang muka, atau pembayaran non tunai campuran.",
        "Kalau uang yang diterima kurang dari total, pilih dulu pelanggannya di layar transaksi. Kekurangannya dicatat sebagai piutang, dan Anda mengatur tanggal jatuh temponya di jendela yang sama. Kalau pelanggan belum membayar sama sekali, klik Simpan (Alt+S).",
        "Alt+P menyalakan atau mematikan Lihat struk dulu.",
      ] },
      { p: "Klik Simpan atau tekan Enter. Setelah penjualan tersimpan, KasirJet bertanya apakah struknya dicetak. Tekan Enter atau Y untuk mencetak, dan T kalau tidak perlu. Jawab dulu sebelum Anda scan barang untuk pelanggan berikutnya. Kalau Lihat struk dulu dicentang, struknya tampil sebelum penjualan disimpan. Klik Simpan dan Cetak, atau Simpan Saja kalau struknya tidak perlu dicetak. Klik Kembali kalau pembayarannya masih perlu diperbaiki. Anda juga bisa membuat struk langsung tercetak: matikan Tanya dulu sebelum mencetak struk di Pengaturan Program, tab Komputer Ini. Esc menutup jendela Pembayaran tanpa menyimpan." },
      { p: "Klik Cetak Ulang kalau struk transaksi terakhir perlu dicetak lagi. Tombol Surat Jalan dan SPK Gudang mencetak dokumen untuk gudang." },
      { p: "Kalau pengaturan Izinkan stok minus saat penjualan mati, Anda tidak bisa menjual lebih dari stok. Jumlah yang terlalu banyak dikembalikan ke stok yang ada, dan barang yang stoknya habis tidak muncul saat dicari." },
    ],
  },
  {
    id: "pending", judul: "Transaksi ditunda dan order penjualan",
    isi: [
      { p: "Kalau pembeli belum jadi membayar, klik Tunda (F7). Barang di tabel disimpan dulu, dan layar kasir kosong untuk pembeli berikutnya." },
      { p: "Klik Buka Tundaan (F8) untuk memanggil transaksi yang ditunda, lalu pilih salah satunya. Barang kembali ke tabel dan Anda bisa melanjutkan dengan Bayar." },
      { p: "Order Penjualan dipakai untuk pesanan yang diambil nanti. Buka Penjualan, lalu Order Penjualan. Isi barangnya seperti di kasir, lalu tekan F4. Uang muka (DP) bisa diisi. Stok barang belum berkurang pada saat order disimpan." },
      { p: "Saat pembeli datang mengambil pesanannya, buka Transaksi Penjualan dan tekan F3 (Ambil Order). Pilih ordernya, lalu bayar seperti biasa. Order yang sudah diambil tidak bisa diambil dua kali." },
    ],
  },
  {
    id: "beli", judul: "Pembelian",
    isi: [
      { p: "Buka Pembelian, lalu Transaksi Pembelian. Cara mengisinya sama seperti penjualan: scan atau ketik kode barang, isi jumlahnya, lalu tekan Enter untuk barang berikutnya. Untuk mengubah harga beli atau harga jual, tekan Tab atau panah kanan dari kolom Jml. Anda juga boleh langsung scan barang berikutnya saat kursor masih di kolom Jml." },
      { p: "Pilih supplier lewat ikon kaca pembesar di samping kolom Supplier (Alt+3)." },
      { ul: [
        "F1: Batal.",
        "F3: Ambil Order Pembelian yang sudah dibuat.",
        "F4: Bayar.",
        "F6: Cari barang yang stoknya sudah di bawah stok minimal. Cocok untuk daftar belanja.",
        "F10: Cari barang.",
      ] },
      { p: "Klik Edit Barang kalau data barang yang dipilih perlu diperbaiki, misalnya harga jual." },
      { p: "Kalau barang yang Anda scan belum terdaftar, klik Daftarkan barang ini. Isi nama dan harganya, lalu klik Simpan. Barangnya langsung masuk ke tabel. Tombol yang sama ada di Stok Awal dan Stok Opname. Akun Kasir tidak melihat tombol ini." },
      { p: "Di jendela Pembayaran, isi Jml. Bayar. Kalau yang Anda bayar kurang dari total, sisanya dicatat sebagai hutang ke supplier. Atur Jatuh Tempo di jendela itu." },
      { p: "Dua pengaturan memengaruhi pembelian: Update harga beli saat pembelian, dan Update harga jual dari margin saat pembelian. Keduanya ada di Pengaturan Program, tab Pembelian dan Kas." },
      { p: "Order Pembelian ada di menu yang sama. Isinya sama seperti pembelian, tetapi stok belum bertambah sampai barangnya diambil lewat Ambil Order [F3]." },
    ],
  },
  {
    id: "retur", judul: "Retur",
    isi: [
      { p: "Retur Penjualan dipakai kalau pembeli mengembalikan barang. Buka Penjualan, lalu Retur Penjualan. Tekan F3 (Cari Transaksi) dan pilih nota penjualannya. Isi jumlah barang yang dikembalikan, lalu tekan F4 untuk menyimpan. Kalau barangnya dijual per kemasan dan yang kembali hanya sebagian, ganti dulu isi kolom Satuan, misalnya dari DUS ke BTL." },
      { p: "Retur Pembelian per Transaksi dipakai kalau Anda mengembalikan barang ke supplier dan nota pembeliannya masih ada. Caranya sama seperti retur penjualan." },
      { p: "Retur Pembelian per Barang dipakai kalau nota pembeliannya tidak ada. Scan barangnya atau tekan F10 untuk mencari, isi jumlahnya, lalu tekan F4. Supplier boleh dikosongkan; returnya tercatat sebagai Tunai." },
      { p: "Jumlah retur penjualan tidak boleh lebih besar dari jumlah di nota. Retur dicatat atas nama Kasir yang tertulis di atas tabel. F1 membatalkan isian." },
    ],
  },
  {
    id: "pelunasan", judul: "Pelunasan piutang dan hutang",
    isi: [
      { p: "Pelunasan Piutang dipakai kalau pelanggan membayar tagihannya. Buka Penjualan, lalu Pelunasan Piutang. Pilih pelanggannya. Di kolom Mode Pembayaran, pilih Lunasi Transaksi yang Dicentang lalu centang tagihan yang dibayar, atau pilih Bayar Sebagian lalu isi Jml. Pelunasan di tiap tagihan. Tekan F4 untuk menyimpan." },
      { p: "Kolom Kekurangan/Sisa menunjukkan berapa yang masih harus dibayar setelah pelunasan ini. Tagihan yang sudah lunas tidak muncul lagi di daftar piutang." },
      { p: "Pelunasan Hutang ada di menu Pembelian dan caranya sama, untuk hutang ke supplier." },
      { p: "Daftar piutang dan hutang yang belum lunas juga ada di menu Laporan." },
    ],
  },
  {
    id: "stok", judul: "Stok awal, stok opname, dan cetak label",
    isi: [
      { p: "Stok Awal dipakai sekali saat toko mulai memakai program. Buka Barang, lalu Stok Awal. Scan barangnya atau tekan F10 untuk mencari, isi jumlahnya, lalu tekan F4." },
      { p: "Stok Opname dipakai untuk mencocokkan stok di program dengan hitungan di rak. Buka Barang, lalu Stok Opname. Scan barangnya atau tekan F10 untuk mencari, isi stok yang Anda hitung, lalu tekan Enter untuk barang berikutnya. Klik Filter untuk memilih barang berdasarkan kelompok atau kategori. Tekan F4 untuk menyimpan, dan stok barang di program berubah sesuai hitungan Anda. Tekan F1 untuk membatalkan." },
      { p: "Cetak Barcode dan Cetak Price Tag dipakai untuk mencetak label barang. Tambahkan barang, isi jumlah label yang dicetak, lalu klik Cetak." },
      { p: "Katalog Barang dipakai untuk melihat data, harga, dan stok barang. Ketik di kolom Cari, lalu pilih barangnya." },
    ],
  },
  {
    id: "master", judul: "Data barang, pelanggan, dan supplier",
    isi: [
      { p: "Data Barang, Data Kelompok, Data Kategori, dan Data Satuan ada di menu Barang. Data Pelanggan ada di menu Penjualan, Data Supplier di menu Pembelian, lalu Data Karyawan dan Data Jenis Non Tunai di menu Pengaturan." },
      { p: "Di setiap daftar, bilah tombolnya sama: Baru, Ubah, Hapus, Filter, Muat Ulang, Ekspor, Cetak, dan Tutup. Di Data Barang ada tambahan Impor Foto." },
      { p: "Untuk mengubah banyak barang sekaligus, klik Ekspor di Data Barang, ubah isinya di Excel, lalu buka Alat Bantu Program di menu Pengaturan. Di tab Import Data, pilih Update Data Barang. Harga beli, margin, harga jual, stok minimum, dan stok maksimum bisa diubah dengan cara ini. Sel yang kosong tidak mengubah data Anda. Untuk mengubah stok, pakai Update Stok Barang. Kalau belum punya filenya, klik Simpan Contoh File di jendela impor. File Template Data.xls dari Toko Pro lama juga bisa dipakai." },
      { ul: [
        "Baru membuka isian kosong. Isi, lalu klik Simpan.",
        "Ubah membuka data yang Anda pilih di daftar.",
        "Filter menyaring daftar. Untuk menampilkan semuanya lagi, klik Filter, lalu Reset Filter dan Tampilkan. Muat Ulang mengambil data terbaru.",
        "Ekspor menyimpan daftar ke file. Cetak mencetak daftarnya.",
      ] },
      { p: "Untuk melihat asal angka stok, pilih barang di Data Barang lalu klik Riwayat Stok. Di sana tampil penjualan, pembelian, retur, stok opname, dan stok awal barang itu. Kolom Sisa dihitung dari stok awal, jadi baris terakhirnya sama dengan Stok Akhir. Baris Tanpa nota berasal dari data Toko Pro lama yang notanya sudah tidak ada, dan tetap ikut dihitung. Kalau KasirJet memberi tahu angkanya berbeda, sebagian nota barang itu tidak tercatat di kode ini, misalnya karena kodenya pernah diganti di Toko Pro lama. Yang dipakai kasir adalah Stok Akhir. Kalau jumlah di rak berbeda, betulkan lewat Stok Opname." },
      { p: "Barang bisa memakai beberapa satuan dengan harga masing-masing (Harga Multi Satuan) dan harga khusus tiap level pelanggan (Harga Level). Satu satuan boleh berisi 1 barang saja, misalnya HRW untuk harga warung. Fitur ini aktif kalau dinyalakan di Pengaturan Program, tab Penjualan." },
      { p: "Data yang sudah dipakai di transaksi tidak bisa dihapus. Program memberi tahu Anda, dan Anda bisa menonaktifkan datanya saja." },
      { p: "Akun Kasir tidak bisa membuka daftar ini." },
    ],
  },
  {
    id: "promo", judul: "Promo dan poin pelanggan",
    isi: [
      { p: "Menu Barang punya dua jenis promo: Promo Penjualan (harga diskon) dan Promo Bonus Produk. Keduanya baru berlaku kalau Aktifkan promo penjualan menyala di Pengaturan Program, tab Penjualan." },
      { ul: [
        "F4 menyimpan, F5 memuat ulang daftar, F6 menghapus baris yang dipilih, Esc menutup.",
        "Tanggal berlaku ditulis dengan format DD/MM/YYYY. Tanggal berakhir tidak boleh sebelum tanggal mulai.",
        "Akun Kasir tidak bisa mengubah atau menghapus promo.",
      ] },
      { p: "Poin pelanggan aktif kalau Aktifkan poin member menyala di Pengaturan Program, tab Penjualan. Di sana Anda mengisi Minimal transaksi poin dan Jumlah poin didapat. Pelanggan terdaftar mendapat poin kalau total belanjanya mencapai Minimal transaksi poin. Kalau Berlaku kelipatan menyala, poinnya dikalikan sesuai kelipatan belanja itu." },
      { p: "Pelanggan bisa menukar poin di layar Transaksi Penukaran Poin. Isi kode pelanggan, isi jumlah poin yang ditukar, lalu klik Simpan. Klik Koreksi untuk memperbaiki jumlah poin pelanggan." },
    ],
  },
  {
    id: "laporan", judul: "Laporan",
    isi: [
      { p: "Buka menu Laporan, pilih kelompoknya (Data Penjualan, Data Pembelian, atau Data Inventori), lalu pilih laporan. Laba Rugi langsung ada di menu Laporan. Laporannya langsung tampil untuk hari ini, dengan rincian yang terakhir Anda pakai." },
      { p: "Di bawah tombol ada kotak Laporan, Rincian, Tanggal, dan Kasir. Ganti isinya, dan laporan langsung berubah tanpa perlu menutupnya. Pilih Rincian untuk mengganti cara penyajian, misalnya Detil, Harian, atau Bulanan untuk laporan Penjualan. Klik Filter untuk membatasi pelanggan, sales, cara bayar, atau barang." },
      { p: "Klik dua kali pada baris tanggal atau nota untuk melihat rinciannya. Klik Kembali (Alt+←) untuk ke laporan sebelumnya." },
      { p: "Kalau ada nota yang salah, Manager bisa membatalkannya. Buka notanya di laporan Penjualan atau Pembelian dengan klik dua kali pada nomornya, klik Batalkan Nota, lalu isi alasannya. Stok, kas, dan piutang atau hutangnya kembali seperti sebelum nota itu dibuat. Nota yang sudah diretur, atau yang piutang atau hutangnya sudah pernah dibayar, tidak bisa dibatalkan." },
      { p: "Laporan Nota Dibatalkan menunjukkan siapa yang membatalkan nota, kapan, dan alasannya." },
      { p: "Klik Cetak (Ctrl+P) untuk mencetak. Layar pindah ke kertas cetak dan tetap di sana; klik Tampilan Tabel untuk kembali ke tabel. Klik Pratinjau Cetak untuk melihat hasilnya dulu. Kertas yang dipakai adalah A4. Laporan stok lengkap dicetak mendatar. Kolom judul tabel diulang di setiap halaman, dan nomor halaman ada di bawah." },
      { p: "Kasir hanya bisa membuka laporan penjualan dan stok." },
    ],
  },
  {
    id: "kas", judul: "Kas",
    isi: [
      { p: "Buka Keuangan untuk melihat Transaksi Kas. Di sini Anda mencatat uang masuk dan uang keluar di luar penjualan dan pembelian, misalnya biaya listrik." },
      { ul: [
        "Klik Baru, lalu isi tanggal, jenis (Masuk atau Keluar), kategori, jumlah, dan keterangan. Klik Simpan.",
        "Pilih data kas lalu klik Hapus. Program bertanya dulu sebelum menghapus. Muat Ulang mengambil data terbaru tanpa mengubah filter Anda. Filter, Ekspor, dan Cetak bekerja seperti di Data Barang.",
      ] },
      { p: "Kalau Catat penjualan, pembelian, retur, dan pelunasan ke Transaksi Kas menyala di Pengaturan Program, tab Pembelian dan Kas, transaksi itu juga masuk ke kas. Laporan Laba Rugi Kas membaca data ini." },
    ],
  },
  {
    id: "atur", judul: "Pengaturan program",
    isi: [
      { p: "Buka Pengaturan, lalu Pengaturan Program. Ada lima tab." },
      { ul: [
        "Toko: nama usaha, alamat, kontak, logo, dan tulisan di atas serta di bawah struk. Isinya muncul di struk dan laporan.",
        "Penjualan: izin Kasir mengubah harga dan mengisi diskon, boleh tidaknya menjual barang yang stoknya habis, promo, harga level, multi satuan, piutang pelanggan, dan poin member.",
        "Pembelian dan Kas: update harga beli dan harga jual saat pembelian, pencatatan transaksi ke Transaksi Kas, dan tombol Jenis Non Tunai untuk mengatur jenis pembayaran non tunai.",
        "Keamanan: pilihan meminta nama pengguna dan kata sandi setiap KasirJet dibuka, dan tombol Profil Pengguna untuk mengganti kata sandi Anda. Kalau login dimatikan, siapa pun yang membuka KasirJet masuk sebagai Manager.",
        "Komputer Ini: printer struk, laci kasir, angka di struk, tempat scan barcode, layar pertama setelah masuk, ukuran tampilan, dan tema.",
      ] },
      { p: "Klik Simpan setelah selesai. Kalau Anda menutup layar ini sebelum menyimpan, KasirJet bertanya dulu. Pengaturan di tab Komputer Ini, juga logo, hanya berlaku di komputer yang Anda pakai. Pengaturan di tab lain berlaku untuk semua komputer yang memakai data yang sama." },
      { p: "Pilihan yang jarang diubah, seperti kode buka laci, ada di bagian Lanjutan. Ubah kode itu hanya kalau laci kasir tidak terbuka saat Anda klik Tes Buka Laci." },
      { p: "Akun Kasir bisa membuka pengaturan, tetapi hanya bisa mengubah logo dan pengaturan di tab Komputer Ini." },
    ],
  },
  {
    id: "pengguna", judul: "Pengguna dan hak akses",
    isi: [
      { p: "Buka Pengaturan, lalu Pengaturan Pengguna. Daftar pengguna ada di sebelah kiri, isian di sebelah kanan." },
      { ol: [
        "Pilih pengguna di daftar, atau klik Baru untuk menambah pengguna.",
        "Isi Nama Pengguna, Level, dan pilih karyawannya lewat tombol Pilih Karyawan. Kata sandi boleh dikosongkan untuk akun baru. Pengguna itu masuk dengan kata sandi sementara admin, lalu membuat kata sandinya sendiri.",
        "Di bagian Hak Akses, centang menu yang boleh dibuka pengguna itu. Centang Buka semua item menu untuk membuka semua cabangnya. Klik tanda panah di depan nama menu untuk membuka atau menutup satu cabang.",
        "Klik Simpan.",
      ] },
      { p: "Level ada tiga: Manager, Admin, dan Kasir. Akun Supervisor dan Direktur dari Toko Pro lama menjadi Admin. Kalau toko Anda belum punya Manager yang aktif, akun Direktur menjadi Manager, supaya tetap ada yang bisa memakai Restore Data dan Alat Bantu Program. Hanya Manager yang bisa memberi, mengubah, atau menghapus akun Manager. Menu Manager juga mengikuti centangnya, kecuali menu Pengaturan yang selalu bisa dibuka Manager." },
      { p: "Pengguna baru mendapat centang menu sesuai levelnya. Anda bisa mengubahnya sebelum menyimpan. Untuk akun Kasir, menu yang memang tidak bisa dibuka kasir tampil abu-abu dan tidak bisa dicentang." },
      { p: "Setelah pindah dari Toko Pro lama, pengguna masuk dengan nama dan kata sandi yang sama seperti dulu. Kalau ada kata sandi yang tidak terbaca, KasirJet menyebut nama penggunanya di akhir pemindahan." },
    ],
  },
  {
    id: "lokasi", judul: "Tempat data toko disimpan",
    isi: [
      { p: "Bilah bawah menampilkan Lokasi Data: nama komputer dan alamat file data toko Anda. Foto barang disimpan di folder yang sama." },
      { p: "Kalau komputer Anda punya drive lain di dalamnya, misalnya D, simpan data toko di sana. Data di drive D tidak ikut terhapus saat Windows di drive C dipasang ulang. Untuk memindahkannya (oleh Manager):" },
      { ol: [
        "Selesaikan transaksi yang sedang berjalan di semua komputer.",
        "Buka Pengaturan, lalu Pengaturan Database.",
        "Klik tombol ... di sebelah Lokasi File Data, lalu pilih drive atau foldernya. KasirJet membuat folder KasirJet di sana.",
        "Klik Ya, lalu tunggu sampai selesai. KasirJet memeriksa salinannya dulu sebelum memakai data di tempat baru.",
      ] },
      { p: "Pilih drive di dalam komputer. Flash disk, hard disk luar, folder jaringan, dan folder yang disalin ke internet (misalnya OneDrive) tidak bisa dipakai untuk data toko, tetapi flash disk dan hard disk luar boleh dipakai untuk backup." },
      { p: "Setelah Windows dipasang ulang, pasang KasirJet lagi. Saat pertama dibuka, KasirJet mencari data toko di drive lain dan menawarkannya. Klik Pakai data ini, lalu masuk dengan nama pengguna yang sama. Periksa lagi pengaturan printer, karena pengaturan itu disimpan di Windows." },
      { p: "Kalau drive tempat data tidak terbaca, KasirJet memberi tahu Anda dan tidak membuat data baru yang kosong. Pasang lagi drivenya lalu klik Coba lagi, pilih folder data yang lain, atau pulihkan file backup." },
    ],
  },
  {
    id: "backup", judul: "Backup dan restore data",
    isi: [
      { p: "Backup membuat salinan semua data toko. Lakukan backup secara rutin, dan simpan salinannya di flash disk atau komputer lain." },
      { ol: [
        "Buka Pengaturan, lalu Alat Bantu Program.",
        "Pilih tab Backup Data.",
        "Cek folder tujuannya, lalu klik Backup.",
      ] },
      { p: "KasirJet juga membuat salinan sendiri setiap kali Anda menutupnya atau berganti pengguna. Yang disimpan 10 salinan terakhir, ditambah satu salinan per hari untuk 30 hari terakhir. Untuk mematikannya, buka tab Backup Data yang sama, lalu hapus centang Backup otomatis setiap kali KasirJet ditutup atau penggunanya berganti." },
      { p: "Tetap lakukan backup walau data toko ada di drive D, karena drive itu juga bisa rusak. Simpan backup di drive yang berbeda dari data toko. Kalau folder backup tidak bisa dibuka, KasirJet menyimpan backup otomatis di folder bawaannya dan memberi tahu Admin atau Manager yang masuk berikutnya." },
      { p: "Restore mengembalikan data dari salinan. Buka Alat Bantu Program, pilih tab Restore Data, pilih file backup, lalu klik Restore. Data Anda saat ini diganti dengan isi file itu, jadi program membuat salinan dari data sekarang lebih dulu." },
      { p: "Tab Hapus Data, SQL Editor, dan Hapus Transaksi di Alat Bantu Program tertulis merah dan ada di ujung kanan, karena ketiganya mengubah atau menghapus data secara langsung. Tab Perbaiki Stok dan Harga dan tab Import Data juga mengubah data. Pakai hanya kalau Anda paham akibatnya, dan lakukan backup dulu. Import Data Excel di tab Import Data juga sebaiknya didahului backup." },
    ],
  },
  {
    id: "pusat", judul: "Komputer Pusat dan komputer kasir",
    isi: [
      { p: "Kalau toko Anda punya lebih dari satu komputer kasir, satu komputer menjadi Pusat dan menyimpan semua data toko. Komputer kasir lain tersambung ke Pusat, jadi stok, harga, dan nomor transaksi selalu sama di semua komputer. Kalau toko Anda hanya punya satu komputer, Anda tidak perlu mengubah apa pun." },
      { p: "Menjadikan komputer sebagai Pusat (oleh Manager):" },
      { ol: [
        "Di komputer yang akan menjadi Pusat, buka Pengaturan, Alat Bantu Program, lalu tab Komputer Pusat.",
        "Klik Ubah cara pakai, pilih Jadikan komputer ini Pusat, lalu klik Terapkan.",
        "Windows meminta izin supaya komputer kasir bisa tersambung. Pilih Ya. Kalau Anda memilih Tidak, tab Komputer Pusat menampilkan tombol Beri izin. Klik tombol itu, lalu pilih Ya.",
      ] },
      { p: "Pilihan yang sama muncul saat KasirJet pertama kali dibuka di komputer baru. Kalau komputer itu masih memakai Toko Pro lama, KasirJet mengambil datanya sendiri dan menjadikan komputer itu Pusat." },
      { p: "Pilih komputer meja yang tetap di toko untuk menjadi Pusat. Biarkan komputer itu menyala dan KasirJet tetap terbuka selama toko buka." },
      { p: "Menyambungkan komputer kasir:" },
      { ol: [
        "Pastikan Pusat menyala dan KasirJet terbuka di sana. Di komputer kasir, pilih Sambungkan ke Pusat. KasirJet mencari komputer Pusat di jaringan toko Anda, lalu menampilkannya.",
        "Pilih komputer Pusat toko Anda, lalu klik Sambungkan. Komputer kasir menampilkan 4 angka.",
        "Di Pusat, masuk sebagai Manager. Pemberitahuan bahwa komputer kasir ingin tersambung muncul di atas layar. Pastikan 4 angkanya sama, lalu klik Izinkan. Kalau Anda tidak mengenal komputernya, klik Tolak.",
      ] },
      { p: "Kalau Pusat tidak muncul di daftar, klik Ketik nama komputer Pusat, lalu ketik nama yang tampil di tab Komputer Pusat. Kalau nama itu tidak ditemukan, ketik alamatnya (misalnya 192.168.10.1) di kolom yang sama. Kalau Manager tidak bisa menekan Izinkan nanti, klik Buat kode sambung di Pusat, lalu ketik 6 angkanya di komputer kasir. Kode ini berlaku 10 menit dan hanya bisa dipakai sekali." },
      { p: "Daftar komputer kasir yang tersambung ada di tab Komputer Pusat di Pusat. Klik Putuskan untuk mencabut sambungan satu komputer kasir. Komputer itu perlu izin Manager lagi untuk tersambung." },
      { p: "Kalau Pusat dibuat dari Toko Pro lama, komputer kasir yang baru dibuka tersambung sendiri tanpa izin Anda. Masa ini berakhir pukul 23.59, setelah 10 komputer tersambung, atau saat Manager menekan Selesai menyambungkan di tab Komputer Pusat. Komputer itu diberi tanda Tanpa izin di daftar. Kalau ada yang bukan komputer toko Anda, klik Putuskan. Satu alamat hanya bisa punya satu komputer yang tersambung dengan cara ini." },
      { p: "Kalau pilihan Minta nama pengguna dan kata sandi setiap KasirJet dibuka dimatikan di Pengaturan Program, tab Keamanan, setiap komputer yang tersambung ke Pusat langsung masuk sebagai Manager tanpa kata sandi. Karena itu, putuskan komputer yang tidak dikenal, dan jangan matikan login di toko yang jaringannya dipakai orang lain." },
      { p: "Backup, Restore, Import, Perbaiki, dan SQL Editor hanya bisa dibuka di komputer Pusat. Auto backup juga hanya berjalan di Pusat. Versi KasirJet di komputer kasir harus sama dengan versi di Pusat. Kalau berbeda, perbarui dulu komputer yang lebih lama." },
      { p: "Kabel dan Wi-Fi:" },
      { ul: [
        "Komputer bisa disambung dengan kabel RJ45 langsung tanpa router, lewat switch, lewat router, atau lewat Wi-Fi. Anda tidak perlu memilih jenis jaringannya di KasirJet.",
        "Pada kabel langsung tanpa router, Windows memberi alamat yang diawali 169.254. Alamat ini dibuat Windows sendiri dan bisa berubah setelah komputer dinyalakan ulang. Komputer kasir mencari Pusat lagi sendiri. Kalau setelah beberapa menit belum tersambung, cari lagi Pusatnya dari ikon status di bilah atas. Untuk alamat yang tidak berubah, minta teknisi memasang alamat IP tetap.",
        "Wi-Fi tamu, dan pengaturan router yang melarang sesama perangkat saling berhubungan (sering bernama isolasi klien atau AP isolation), memblokir sambungan antarkomputer. Pakai Wi-Fi utama toko, atau kabel.",
        "Izin Windows hanya membuka satu jalur (port 47210) untuk KasirJet, dan hanya untuk komputer di jaringan yang sama. Setiap komputer kasir tetap perlu disambungkan lebih dulu, dan pengguna perlu login.",
        "Kalau Pusat berupa laptop yang dibawa ke tempat lain, jangan biarkan KasirJet terbuka di Wi-Fi umum.",
        "Di Mac, macOS menampilkan pertanyaan apakah KasirJet boleh menerima koneksi masuk. Pilih Izinkan.",
      ] },
      { p: "Kalau Pusat mati:" },
      { ul: [
        "Komputer kasir menampilkan Terputus di bilah atas. Isian transaksi Anda tidak hilang, tetapi transaksi belum tersimpan.",
        "Nyalakan Pusat dan buka KasirJet di sana. Komputer kasir tersambung lagi sendiri dalam beberapa detik, dan Anda tidak perlu masuk lagi.",
        "Kalau muncul jendela Coba Lagi, klik Coba Lagi setelah Pusat menyala. KasirJet memeriksa dulu apakah transaksinya sudah tersimpan. Kalau Anda menutup jendela itu, lihat dulu daftar transaksi sebelum menyimpan lagi.",
        "Selama Pusat mati, komputer kasir tidak bisa menyimpan transaksi baru. KasirJet tidak menyimpan transaksi sementara di komputer kasir. Kalau Pusat harus dimatikan, tutup KasirJet di komputer kasir lebih dulu. KasirJet menanyakan dulu sebelum menutup Pusat yang masih punya komputer kasir tersambung.",
      ] },
      { p: "Kalau komputer kasir tidak bisa login, misalnya setelah KasirJet di Pusat dipasang ulang:" },
      { ol: [
        "Di Pusat, buka KasirJet dan masuk sebagai Manager. Pastikan komputer itu sudah dijadikan Pusat, dan izin Windows sudah diberikan di tab Komputer Pusat.",
        "Di layar login komputer kasir, klik Sambungkan ulang ke Pusat. Tombol ini muncul saat komputer kasir tidak bisa memakai Pusat.",
        "Pilih komputer Pusat toko Anda, lalu klik Sambungkan. Di Pusat, pastikan 4 angkanya sama, lalu klik Izinkan.",
      ] },
      { p: "Kalau toko Anda tidak memakai Pusat itu lagi, klik Atur ulang komputer ini di jendela yang sama. KasirJet terbuka lagi seperti baru dipasang, dan Anda bisa memilih lagi cara memakainya. Data di Pusat tidak terhapus. Kalau versi KasirJet di komputer kasir lebih lama dari Pusat, layar login menampilkan tombol Perbarui KasirJet. Anda tidak perlu login untuk menekannya." },
      { p: "Kalau tab Komputer Pusat menampilkan pesan bahwa jalur dipakai program lain, tutup program itu, lalu buka lagi KasirJet. Kalau KasirJet dipindah ke folder lain atau dipasang ulang, izin Windows yang lama tidak berlaku lagi. Klik Beri izin sekali lagi. Kalau muncul tombol Perbarui izin, klik tombol itu supaya Pusat juga muncul di komputer kasir yang disambung kabel langsung. Izin ikut terhapus saat KasirJet dihapus dari komputer." },
    ],
  },
  {
    id: "versi", judul: "Versi baru aplikasi",
    isi: [
      { p: "Kalau komputer tersambung ke internet, program memeriksa versi baru sendiri beberapa detik setelah dibuka. Kalau ada, ikon panah ke bawah muncul di bilah atas dan pemberitahuan muncul di layar utama." },
      { p: "Klik Perbarui Sekarang untuk memasangnya. Hanya akun Manager yang bisa memperbarui, kecuali di komputer kasir: di sana semua akun boleh, karena versinya mengikuti Pusat. Selesaikan dulu transaksi yang sedang berjalan, karena program akan tertutup sebentar lalu terbuka lagi sendiri." },
      { p: "Komputer kasir mengambil versi baru dari komputer Pusat, jadi tidak perlu tersambung ke internet. Perbarui komputer Pusat dulu, lalu biarkan KasirJet terbuka di sana dan internetnya menyala beberapa menit." },
      { p: "Data toko Anda aman. Program menyimpan salinannya otomatis sebelum memperbarui." },
      { p: "Untuk memeriksa sendiri kapan saja, klik Cek Update di bagian atas panduan ini." },
    ],
  },
];

function Isi({ b }: { b: Blok }): ReactNode {
  if ("p" in b) return <p className="my-2 max-w-3xl leading-relaxed text-foreground/90">{b.p}</p>;
  if ("ul" in b) return <ul className="my-2 max-w-3xl list-disc space-y-1 pl-5 text-foreground/90">{b.ul.map((x, i) => <li key={i}>{x}</li>)}</ul>;
  if ("ol" in b) return <ol className="my-2 max-w-3xl list-decimal space-y-1 pl-5 text-foreground/90">{b.ol.map((x, i) => <li key={i}>{x}</li>)}</ol>;
  return (
    <div className="my-2.5 max-w-3xl overflow-hidden rounded-md border border-garis-kepala bg-card">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-garis-kepala bg-muted text-left font-semibold text-foreground">
            <th className="px-3 py-1.5">{b.kepala[0]}</th>
            <th className="px-3 py-1.5">{b.kepala[1]}</th>
          </tr>
        </thead>
        <tbody>
          {b.tabel.map((r, i) => (
            <tr key={i} className="border-b border-garis last:border-b-0">
              <td className="px-3 py-1.5 align-top font-semibold whitespace-nowrap text-foreground">{r[0]}</td>
              <td className="px-3 py-1.5 align-top text-foreground/90">{r[1]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Versi aplikasi dan tombol cek versi baru. */
function VersiAplikasi() {
  const { versi, baru, mengecek } = usePembaruan();
  const [pesan, setPesan] = useState("");
  useEffect(() => { void bacaVersi(); }, []);
  const cek = async () => {
    setPesan("");
    const h = await cekPembaruan();
    if (h === "ada") bukaPembaruan();
    else if (h === "terbaru") setPesan(`Aplikasi Anda sudah versi terbaru${versi ? ` (${versi})` : ""}.`);
    else setPesan("Belum bisa memeriksa versi baru. Periksa koneksi internet Anda, lalu coba lagi.");
  };
  return (
    <div className="mt-4 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted px-4 py-3" data-slot="versi-aplikasi">
      <div>
        <div className="text-xs font-semibold text-foreground">KasirJet{versi ? ` versi ${versi}` : ""}</div>
        <div className="mt-0.5 text-xs text-muted-foreground" aria-live="polite">
          {baru ? `Versi baru ${baru.versi} tersedia.` : pesan || "Anda bisa memeriksa apakah ada versi yang lebih baru."}
        </div>
      </div>
      <Button type="button" variant={baru ? "default" : "outline"} size="default" className="h-8 px-3.5 text-xs font-medium" disabled={mengecek}
        onClick={() => (baru ? bukaPembaruan() : void cek())}>
        {baru ? "Perbarui Sekarang" : mengecek ? "Memeriksa…" : "Cek Update"}
      </Button>
    </div>
  );
}

/** Panduan Penggunaan: daftar isi di kiri, uraian di kanan. */
export function Panduan() {
  const [aktif, setAktif] = useState(BAGIAN[0].id);
  const area = useRef<HTMLDivElement>(null);
  const buka = (id: string) => {
    setAktif(id);
    area.current?.querySelector(`#pnd-${id}`)?.scrollIntoView({ block: "start" });
  };
  return (
    <div className="pnd flex h-full gap-3 bg-muted/40 px-tepi pt-tepi-atas pb-3 font-sans text-xs text-foreground">
      <nav className="pnd-isi flex w-64 flex-none flex-col overflow-hidden rounded-md border border-border bg-card" aria-label="Daftar isi">
        <div className="pnd-isi-judul border-b border-border bg-muted/70 px-3 py-2 text-xs font-semibold text-foreground">Daftar Isi</div>
        <ul className="m-0 list-none divide-y divide-border/50 overflow-auto p-1">
          {BAGIAN.map((b, i) => (
            <li key={b.id}>
              <button
                type="button"
                data-slot="pnd-nav-item"
                className={`block w-full rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors ${
                  aktif === b.id
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-foreground hover:bg-muted"
                }`}
                onClick={() => buka(b.id)}
              >
                {i + 1}. {b.judul}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="pnd-area min-w-0 flex-1 overflow-auto rounded-md border border-border bg-card px-6 pt-5 pb-12 text-sm leading-relaxed" ref={area}>
        <h1 className="font-heading text-xl font-extrabold text-foreground">Panduan Penggunaan</h1>
        <p className="pnd-awal mt-1 text-xs text-muted-foreground">Panduan ini untuk pemilik toko dan kasir. Klik judul di daftar isi untuk membuka bagian yang Anda perlukan.</p>
        <VersiAplikasi />
        {BAGIAN.map((b, i) => (
          <section key={b.id} id={`pnd-${b.id}`}>
            <h2 className="mt-8! mb-3! max-w-3xl border-b border-border pb-2 font-heading text-base font-bold text-foreground">{i + 1}. {b.judul}</h2>
            {b.isi.map((x, k) => <Isi key={k} b={x} />)}
          </section>
        ))}
      </div>
    </div>
  );
}
