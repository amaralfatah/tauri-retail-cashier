# KasirJet untuk PC (Tauri 2 + Rust + React)

Aplikasi kasir dan stok toko. Ini versi baru dari aplikasi VB6 milik pemilik proyek sendiri (lihat README.md),
jadi tata letak layar lama boleh dipakai. Nama aplikasinya sekarang KasirJet (lihat `docs/rancangan-branding.md`).

## Perintah

- `npm run tauri dev`: jalankan aplikasi lengkap (Rust + tampilan). Port Vite 1420.
- `npx tsc --noEmit -p .`: cek tipe. Wajib bersih sebelum selesai.
- `npm run build`: build tampilan. Wajib berhasil sebelum selesai.
- `cargo test` di `src-tauri/`: tes backend, termasuk tes E2E siklus toko (`src-tauri/src/tests_e2e.rs`).
- `npm run tes:draf`, `tes:kolom`, `tes:simpan`, `tes:menu`, `tes:pengaturan`, `tes:jam`, `tes:harga`, `tes:reset`, `tes:struk`, `tes:retur`, `tes:laporan`, `tes:scan`, `tes:angka`, `tes:bayar`, `tes:kosong`, `tes:daftar`, `tes:label`: tes kecil tampilan di `tools/`.
  Modul yang memakai alias `@/` atau berakhiran `.tsx` dimuat lewat `tools/muat.mjs`.
- Lihat tampilan tanpa Tauri: buka `http://localhost:1420` di browser biasa saat `npm run dev` atau `tauri dev` berjalan.
  `src/dev/tauriMock.ts` meniru backend dengan data contoh, hanya saat pengembangan dan hanya di luar jendela Tauri.
  Perintah yang belum ditiru mengembalikan `null` dan tercatat di console sebagai `[tauriMock]`. Tambahkan ke switch-nya kalau perlu.
- Bar judul gabungan macOS (seperti Excel; `src/lib/bilahJendela.ts`, `titleBarStyle: "Overlay"`) hanya tampil di jendela Tauri macOS.
  Lihat di browser dev lewat `?simulasiBilahMac=1`. Jendela minimal 720px supaya muat setengah layar; cek layar baru di lebar itu.

## Tampilan: sudah pindah penuh ke shadcn (`modern`)

Semua layar dibangun dari form VB6 asli (`src/vb/forms.json`) oleh `VbForm`. Posisi dan ukuran setiap kontrol
berasal dari koordinat VB (twips), dan **tidak boleh diubah**. Kontrol digambar menggunakan komponen shadcn
dengan token tema dari `src/index.css`.

Bawaan konteks di `src/vb/skin.tsx` adalah `"modern"`. Seluruh `VbForm`, `VbWindow`, `VbModal`, `VbGrid`, `VbToolbar`,
`useMsgBox`, `Modal`, `Alert`, dan semua halaman serta dialog aplikasi memakai komponen shadcn dan mendukung mode terang/gelap.

Layar kasir penjualan dan dialog Pembayaran (`BayarDialog`) sengaja menyusun ulang tata letak untuk alur scan, bayar,
lalu kembalian; kontrak `data-f` (mis. `tJmlBayar`, `tDP`, `cmbJenis`) tetap dipakai untuk fokus dan urutan Enter.
Perilakunya tetap mengikuti aplikasi lama: kursor awal di Diskon %, Enter pindah sesuai TabIndex form VB, dan di penjualan
Enter di Jml Bayar baru menyimpan kalau uangnya sudah cukup.
"Lihat struk dulu" menampilkan struk **sebelum** notanya tersimpan (`pratinjau_penjualan` menghitungnya lalu membatalkan transaksinya); yang menyimpan adalah tombol di jendela struk itu.

### Peta file

| File | Isi |
|---|---|
| `src/index.css` | Tailwind, token tema (warna, radius, `--font-app`), mode gelap, aturan dasar desktop |
| `src/components/ui/*` | Komponen shadcn (preset `b1ZzrZbr6`, gaya base-mira, Base UI, ikon Lucide) |
| `src/components/app/providers.tsx` | TooltipProvider dan Toaster, dipasang di `main.tsx` |
| `src/lib/theme.ts` | Tema terang/gelap/sistem (pengganti `next-themes`) |
| `src/vb/skin.tsx` | Konteks skin: `VbSkinProvider`, `useModern()` |
| `src/vb/modern.tsx` | Perender kontrol VB versi shadcn (`renderModern`) dan terjemahan warna VB (`permukaan`) |
| `src/vb/modern.css` | Gaya modern untuk bagian yang digambar halaman sendiri: `.tj-grid`, `.vbg`, `.tp-face`, `.cari-data` |
| `src/vb/VbForm.tsx` | `VbForm`, `VbWindow`, `useTinggiJudul()`. Memilih `renderModern` atau `renderDefault` sesuai skin |
| `src/vb/VbGrid.tsx` | `VbGrid`, `VbModal`, `useMsgBox`, `ModalFrame` (sudah sadar skin) |
| `src/components/Modal.tsx` | `Modal` dan `Alert` (sudah sadar skin) |
| `src/components/KerangkaDialog.tsx` | Kerangka, judul, isi, dan kaki semua dialog |
| `src/components/IkonMenu.tsx` | Ikon menu, pintasan Home, dan status (satu keluarga) |
| `src/components/EntryGrid.tsx` | Tabel isian seperti Excel, dipakai semua layar yang mengisi barang |

### Resep memindahkan satu layar ke skin modern

Contoh lengkap: `src/pages/Transaksi.tsx` (cari `TransaksiForm`, `TransaksiIsi`, `BayarDialog`).

1. Pisahkan komponen layar jadi pembungkus dan isi. Pembungkus memasang provider; semua hook (termasuk `useMsgBox`)
   ada di komponen isi, supaya hook itu membaca skin yang benar:
   ```tsx
   export function NamaLayar(props: P) {
     return <VbSkinProvider value="modern"><NamaLayarIsi {...props} /></VbSkinProvider>;
   }
   function NamaLayarIsi(props: P) { const modern = useModern(); /* ... */ }
   ```
2. Buka layarnya di browser (lihat bagian Perintah) dan bandingkan dengan tampilan lama. Kontrol VB biasa sudah otomatis berubah.
3. Atur penekanan lewat bind, bukan lewat CSS:
   - Tombol aksi utama: `cSimpan: { onClick, variant: "default" }`. Batal dan Hapus: `variant: "destructive"`. Tombol lain dibiarkan (bawaan `outline`).
   - Panel atau label yang warnanya perlu khusus: `namaKontrol: { className: "bg-foreground text-background" }`.
   - Kalau objek bind tidak bertipe `Record<string, Bind>`, tulis `variant: "default" as const`.
4. Ganti elemen buatan tangan di halaman:
   - `<button className="btn ...">` → `<Button>` atau `<Button variant="outline">` dari `@/components/ui/button`.
   - `<input>` buatan sendiri → `<Input>` dari `@/components/ui/input`.
   - Warna VB yang ditulis di kode halaman (`style={{ color: vbColor(...) }}`) jangan dipakai saat `modern`.
5. Dialog yang menghitung tinggi jendela sendiri: pakai `formSize(form).height + useTinggiJudul()`, jangan angka 22.
   Latar dialog modern: tambahkan `bg-black/40!` pada `.modal-backdrop`.
6. Tabel atau daftar yang digambar halaman sendiri: tambah gayanya di `src/vb/modern.css` di bawah `.vb-modern`,
   hanya dengan variabel tema.
7. Cek: `npx tsc --noEmit -p .`, `npm run build`, lalu coba alur kerjanya di browser dengan keyboard
   (Enter pindah kolom, F-key, Esc menutup dialog teratas). Cek juga mode gelap lewat tombol tema
   (ikon bulan/matahari) di header. Jangan hanya menambah kelas `dark` di console: `src/lib/theme.ts` juga mengatur
   `color-scheme`, dan tanpa itu tombol tampil putih serta menu header sulit dibaca.

### Arah desain: modern tapi tegas

Pemilik toko membandingkan langsung dengan layar VB lama, dan gaya shadcn bawaan yang pucat terasa lebih buruk untuk kasir.
Arahnya **mesin kasir**: bingkai biru, panel angka biru tua, papan tombol putih, dan kuning label harga di rak. Warnanya tidak harus meniru layar lama.
Yang sudah dinilai jelek oleh pemilik toko (25-12-2026), jadi jangan diulang: abu-abu murni, biru muda pucat, ikon berwarna-warni, ikon header dan Home yang berbeda gaya,
banyak teks, jarak tepi yang tipis, garis tabel yang pudar, susunan yang tidak simetris, dan tampilan yang terasa buatan AI.

- Kontras tinggi. Label form dan kepala tabel berwarna teks utama (hitam), bukan `text-muted-foreground`.
  Abu-abu hanya untuk teks yang memang sekunder (keterangan di panel gelap, status bar).
- **Warna** (`src/index.css`). Header, Home, dan layar sebelum masuk memakai satu biru merek yang utuh, dan tempat bekerjanya putih.
  - `bg-bingkai text-bingkai-foreground`: header dan alas Home. `bg-bingkai-aktif`: ubin menu yang aktif (putih di mode terang, biru terang di mode gelap).
  - `bg-display text-display-foreground`: panel uang (panel angka Home, total belanja, total laporan). Biru paling tua, teks putih, dan polos supaya angkanya paling menonjol.
  - `bg-batang`: batang hari yang sudah lewat di grafik Home, minimal 4,5:1 terhadap `bg-display`. Hari ini putih.
  - `bg-warning text-warning-foreground`: kuning label harga, hanya untuk hal yang perlu diurus (stok menipis, piutang jatuh tempo). Ikonnya di latar terang memakai `text-warning-ikon`, karena `text-warning` terlalu muda di atas putih.
  - `bg-background`, `bg-card`, `bg-bilah`: tempat bekerja, bilah tombol bawah, dan status bar. Putih.
  - `bg-muted`: kepala tabel, nomor baris, dan kotak yang hanya bisa dibaca. `bg-accent`: saat ditunjuk.
  - `bg-success text-success-foreground`: judul bonus dan kembalian.
- Biru tombol (`--primary`, tulisan putih di atasnya minimal 4,5:1) hanya untuk tombol aksi utama, tautan, baris terpilih, garis tab, dan cincin fokus.
  Merah hanya untuk membatalkan, menghapus, dan kesalahan, dan tidak dipakai sebagai teks di atas biru.
- **Satu keluarga ikon** (permintaan pemilik toko, 25-12-2026). Header, pintasan Home, dan status memakai `<IkonMenu>` (`src/components/IkonMenu.tsx`): bentuk pejal satu warna dari Fluent UI System Icons
  (MIT, `src/assets/ikon-menu/LISENSI.txt`). Satu gambar berarti satu hal: truk selalu Pembelian, kotak selalu Barang, grafik batang selalu Laporan, segitiga selalu peringatan.
  Warnanya ikut tulisan, atau `text-ikon-menu` di atas putih. Bentuk baru ditambahkan ke `BENTUK`; jangan memakai gambar berwarna atau ikon garis di tempat itu.
  Lucide hanya untuk tanda kecil di dalam kontrol atau di samping teks (panah, silang, kaca pembesar, centang, putaran tunggu).
- **Harus dipahami pengguna lanjut usia** (permintaan pemilik toko, 25-12-2026: "modern dan tetap dipahami boomer"). Untuk layar dan dialog baru:
  - Tombol harus tampak bisa ditekan. Bawaan `outline` berbentuk tuts: isi `bg-secondary`, garis `border-tombol-tepi`, dan tepi bawah `--tombol-bawah` yang hilang saat ditekan. Tombol utama juga berbentuk tuts (`--tombol-utama-tepi`).
    Kotak putih bergaris (`border-isian`) berarti isi di sini, tuts biru muda berarti tekan. Jangan membuat tombol yang hanya berupa teks polos, kecuali tautan.
  - Tombol yang membatalkan atau menghapus isian memakai `variant="destructive"`, yaitu tuts merah muda dengan tulisan merah.
  - Ikon selalu didampingi namanya. Yang boleh tanpa nama hanya kaca pembesar di dalam kotak isian, tanda silang penutup dialog, dan alat di header saat jendelanya sempit.
  - Baris yang bisa diklik punya alas sendiri, supaya tidak dikira keterangan.
  - Grafik punya judul yang menyebut isinya dan rentang waktunya, hari ini diberi nama "Hari ini", dan angkanya muncul besar saat batangnya ditunjuk.
- **Huruf**: `font-heading` (Archivo) untuk judul dan nama menu; kelas `angka` (Archivo yang dirapatkan dan tebal, seperti label harga) untuk uang dan jumlah yang ditonjolkan; selain itu Inter.
  Tulis `leading-none` setelah `text-*` pada elemen `angka`, karena `text-*` membawa tinggi baris sendiri.
- **Skala huruf diatur di satu tempat**, `@theme` di `src/index.css`, dan sengaja lebih besar dari bawaan Tailwind karena sebagian pengguna lanjut usia:
  `text-2xs` 12px (hanya label pintasan dan label panel angka), `text-xs` 14px (label, tombol, menu, keterangan), `text-sm` 16px (isi tabel transaksi, pesan),
  `--text-tabel` 15px (tabel daftar dan laporan; 14px di jendela di bawah 900px). Jangan menulis `text-[11px]` dan sejenisnya, dan jangan ada teks di bawah 12px.
  Huruf membesar di dalam kotak yang sama: label kepala layar transaksi memakai `leading-4` supaya kotak isian di bawahnya tidak bergeser.
  Hasil cetak (struk, label, laporan) punya ukuran sendiri dan tidak ikut skala ini.
- **Sudut**: 4px (`rounded-md`) untuk tombol, kotak isian, dan panel. 8px (`rounded-xl`) hanya untuk yang melayang: dialog, menu, notifikasi, kartu Login, dan kartu draf. Yang menempel ke tepi jendela tetap siku.
- **Jarak dan kesimetrisan**:
  - Tepi kiri dan kanan setiap layar memakai `px-tepi` (24px; 20px di jendela di bawah 1200px; 16px di 900px ke bawah), jadi isi layar segaris dengan header dan status bar. Jarak dari atas `pt-tepi-atas`.
  - Jarak antar tombol 8px. Tombol dan kotak isian setinggi 32px (36px di Login).
  - Semua dialog memakai kerangka dari `src/components/KerangkaDialog.tsx`: tepi 20px di semua sisi, tombol di kanan bawah, tombol utama paling kanan.
- **Garis tabel** memakai `border-garis` (antar sel) dan `border-garis-kepala` (bingkai tabel dan bawah kepala). `border-border` terlalu pudar untuk tabel di layar HD.
  Isi sel segaris dengan judul kolomnya (8px dari garis, 4px di jendela 900px ke bawah). Angka dan judulnya rata kanan, selain itu rata kiri. Kepala tabel lebih tegas dari isinya (tebal, hitam).
  Bilah gulir tabel memakai kelas `tp-scroll tp-tabel`. Tabel isian terisi baris sampai ke bingkai bawah (`--tinggi-baris`, dihitung `EntryGrid`).
- Permukaan datar. Bayangan hanya untuk yang melayang (menu, dialog, gelembung, notifikasi). Kelompok isi dipisah dengan garis dan jarak, bukan deretan kartu membulat; contohnya Ringkasan Toko (`Dashboard.tsx`) yang disusun seperti laporan.
  Tidak ada label huruf besar semua, gradasi hiasan, kotak tembus pandang, atau gerakan yang berulang terus. Teks tampilan tidak memakai `·` atau `—` sebagai pemisah.
- Bentuk khas KasirJet adalah batang miring dari ikon aplikasi (`<Batang>` di `src/components/Merek.tsx`). Dipakai di alas layar sebelum masuk dan di panel Home yang belum punya grafik saja.
- Layar sebelum pengguna masuk (Splash, Login, lupa kata sandi, pilihan awal) memakai `<LatarMerek>` dari `src/components/Merek.tsx`: batang miring di atas `bg-bingkai`.
  Pesan yang tampil di luar kartu harus diberi alas `bg-card`, karena warna `Alert` dibuat untuk latar terang. Peringatan di atas isi layar juga harus beralas rapat, karena di Home ia berada di atas biru.
- **Pemberitahuan**: toast 96px dari bawah, dan kartu piutang jatuh tempo (`Notifikasi`, letaknya menurut prop `tempat`) di atas bilah tombol, supaya Tutup, Simpan, dan Bayar tidak tertutup.
  Kartu piutang ada di bawah dialog (`z-40`), dan tidak muncul sendiri di Home (kecuali untuk Kasir) dan di Pelunasan Piutang, karena isinya sudah terlihat di sana.
- **Tombol menu di header: ikon 28px dengan nama di bawahnya** (`renderToolBtn` di `App.tsx`), supaya menu dikenali tanpa dibaca dulu; pengguna Toko Pro lama terbiasa dengan ikon besar.
  Semua tombol ada di baris menu, di Windows maupun macOS. Bar judul macOS hanya berisi nama toko dan nama layar.
  Menu aktif berupa ubin `bg-bingkai-aktif`, jadi terlihat jelas tanpa membaca. Nama menu utama, Ganti Pengguna, dan Keluar tampil di semua lebar.
  Nama alat di kanan (status Pusat, versi baru, tema) tampil mulai lebar 1000px, jadi masih ada di layar 1366 dengan ukuran tampilan 125%.
  Tinggi baris menu 64px, 52px kalau tinggi jendela 640px atau kurang. Di bawah 1000px semuanya dirapatkan supaya Keluar tetap terlihat.
  Setelah mengubah header, periksa lebar 720, 837, 1093, dan 1366 bersama ikon status Pusat dan versi baru: tidak boleh ada tombol yang keluar dari jendela.
  Tombol header memakai `onMouseDown` preventDefault supaya klik tidak mengambil fokus dari kolom scan kasir.
- **Home bertumpu pada angka, grafik, dan gambar, bukan teks** (permintaan pemilik toko, 25-12-2026). Kiri: panel angka biru tua berisi penjualan hari ini dan grafik 15 hari, dengan tiga hal yang perlu diperhatikan di kakinya
  (angkanya beralas kuning kalau ada isinya). Kanan: papan putih berisi Buka Kasir Penjualan dan delapan pintasan bergambar (tiga untuk Kasir). Keduanya sama tinggi.
  Jangan menambah keterangan di bawah nama pintasan. Home harus muat tanpa digulir mulai dari jendela 720x600 dan 1093x560.
  Skala sumbu grafik Home dan Ringkasan Toko dihitung di `src/lib/sumbu.ts`.
- **Syarat aksesibilitas (WCAG 2.2 AA), berlaku untuk layar dan dialog baru:**
  - Garis kotak isian, pilihan, dan centang memakai `border-isian` (minimal 3:1). `border-input`, `border-border`, dan `border-foreground/20` terlalu pucat untuk kotak yang bisa diisi.
  - Setiap kotak isian punya nama: `<Label htmlFor>` atau `aria-label` yang sama dengan label terlihatnya. Di layar transaksi pakai `aria-label`, karena layar jual dan beli terpasang bersamaan sehingga `id` tetap bisa ganda. Kotak angka: `label` di `NumInput`, `NAMA_ANGKA` untuk `VNum`.
  - Sasaran klik minimal 24x24px, termasuk area labelnya.
  - Satu tombol biru per layar atau dialog. Tombol pilihan yang sedang aktif (mis. Cara bayar) tidak dihitung.
  - Tab tidak boleh terjebak: `VbGrid` melepas Tab di kolom paling ujung. Dialog memakai `Modal` atau `ModalFrame`, yang mengatur fokus lewat `src/lib/fokusDialog.ts`
    (kursor masuk saat dibuka, Tab berputar di dalam, kembali ke tempat semula saat ditutup). Dialog dengan kerangka sendiri memanggil `putarTab`.
  - Judul kolom tabel isian tidak terpotong di jendela sempit (`src/lib/lebarKolom.ts`).
- Fokus keyboard selalu terlihat: `--ring` berwarna biru tema, dan kotak yang hanya bisa dibaca tetap menampilkan cincin fokus.
  Teks kecil (mis. label pintas F4 di tombol) tetap minimal 4,5:1 terhadap latarnya.

### Aturan

- **Ukuran tampilan hanya lewat satu pengaturan global** (Pengaturan → Komputer Ini → Ukuran tampilan, per komputer:
  100/115/125%), diterapkan dengan zoom webview Tauri di `src/lib/ukuranTampilan.ts`. Jangan membuat pengaturan
  ukuran huruf per layar. Karena lebar efektif bisa turun sampai ±1093px, pakai tinggi relatif (`h-full`, `max-h-full`)
  alih-alih `vh` untuk kerangka, dan header memakai container query `/nav` untuk versi ringkasnya.

- **Jangan ubah posisi atau ukuran kontrol.** Kalau teks tidak muat, perkecil isinya (padding, ukuran label pintas), bukan kotaknya.
- **Kontrak DOM `VbForm` wajib tetap.** Banyak kode halaman mencari `[data-vb="nama"] input`, `input[data-act]`,
  `[data-f="..."]`. Kotak isian modern harus tetap berisi `<input>`, `<textarea>`, atau `<select>` asli.
  `onChange` bind dipanggil dengan `(nilai string, event)`; CheckBox/OptionButton mengirim `"1"`/`"0"`.
- **Warna hanya dari token tema.** Di TSX pakai kelas Tailwind (`bg-primary`, `text-muted-foreground`, `bg-success/12`).
  Di CSS pakai `var(--primary)`, `var(--border)`, dan seterusnya. Jangan menulis `#hex` atau `rgb()`.
  Catatan: token di `@theme inline` (mis. `--color-primary`) tidak ada sebagai variabel CSS. Pakai nama di `:root` (`--primary`).
- **Campuran warna di CSS pakai `color-mix(in oklab, ...)`, jangan `in oklch`.** Putih ditulis `oklch(1 0 0)`
  (sudut warna 0° = merah), jadi mencampur biru dengan putih di oklch menghasilkan merah muda.
- Semua tabel isian meniru Excel, dengan penanda sel aktif yang sama (`ACT_CELL` dan `KEPALA_AKTIF_BARIS` di `Transaksi.tsx`, `.tj-grid` di `modern.css` untuk layar lain; ubah keduanya bersama): garis sel tegas dan kolom No sebagai kepala baris.
  Sel aktif = `input[data-act]`; kalau tidak ada, kotak isian baris kosong untuk barang baru. Hanya sel aktif yang ditandai:
  bingkai 2px di `td::before` (1px keluar, menutupi garis grid) dan pegangan kotak di `td::after`. Seperti Excel, barisnya
  tidak diwarnai; hanya kepala kolom dan nomor baris sel aktif yang latarnya satu tingkat lebih gelap (teksnya tidak diwarnai aksen, permintaan pemilik toko),
  dan garis 1px di sisi yang menempel ke sel aktif ikut berwarna `--ring`. Jangan tambah garis aksen terpisah: kepala kolom `sticky` menutupi 1px atas bingkai, jadi garis tambahan selalu tampak terpisah; dengan garis 1px biru, bingkai tampil satu dan sama tebal di keempat sisi (permintaan pemilik toko, 27-11-2026). Satu sel aktif saja: sel kosong tanpa kotak isian tidak ikut ditandai.
  Kotak isian lain tampil tanpa bingkai.
- **Perilaku sel seperti Excel ada di `EntryGrid`** (dipakai semua tabel isian: transaksi, retur, opname, stok awal, promo, cetak label),
  jadi jangan menulisnya ulang per layar. Masuk ke sel = seluruh isi terpilih dan panah kiri/kanan pindah sel. Mengetik, Backspace/Delete,
  F2, atau klik pada sel yang sudah aktif masuk mode edit (`data-edit="1"`, cek dengan `sedangDiedit`); baru di mode itu panah menggeser kursor teks.
  Di layar transaksi (prop `onHapusBaris`), Delete pada sel yang belum diedit menghapus barangnya, seperti Toko Pro lama.
- **Kursor setelah barang masuk**, seperti Toko Pro lama: di pembelian, order, retur per barang, opname, dan stok awal pindah ke kolom jumlah, dan Enter di sana kembali ke kolom kode.
  Di penjualan tetap di kolom kode, kecuali pengaturan "Arahkan kursor ke kolom jumlah" menyala. Karena scan berikutnya bisa mendarat di kolom jumlah, layar baru yang memakai pola ini
  wajib mengisi `onScanDiSel` di `EntryGrid` dan memberi `jumlah` di `NumInput`-nya, supaya barcode tidak menjadi jumlah (`penangkapScan` di `src/lib/scanner.ts`).
- **Kolom tabel transaksi mengikuti aplikasi lama.** F10 melihat kolomnya (Satuan: daftar satuan; Kode yang terisi: ganti barang itu; lainnya: Cari Barang).
  Scan ulang di penjualan menambah jumlah di baris yang sama dengan satuan baris itu (`barisSama`).
- **Elemen HTML bawaan yang Anda buat di skin modern wajib punya `data-slot`** (komponen shadcn sudah punya).
  `App.css` lama masih punya aturan global `input`, `select`, `label`, `kbd`, `button` yang hanya berlaku untuk elemen tanpa `data-slot`.
- CSS lama (`App.css`, `vb.css`, `transaksi.css`, `master.css`) tidak memakai `@layer`, jadi selalu menang atas kelas Tailwind
  pada elemen yang memakai kelas lama. Untuk menimpanya pakai `!` di akhir kelas (`bg-background!`) atau selektor `.vb-modern` di `modern.css`.
- Huruf: lihat Arah desain. Huruf VB monospace (Courier dan sejenisnya) tetap monospace, karena teks seperti struk
  diratakan dengan spasi. Angka di tabel pakai `tabular-nums` (`font-variant-numeric: tabular-nums`).
- Jangan menjalankan `npx shadcn add ... --overwrite` untuk komponen yang sudah ada tanpa cek diff.
  Dua file hasil CLI sudah diubah: `ui/sonner.tsx` (memakai `@/lib/theme`, bukan `next-themes`) dan `ui/scroll-area.tsx` (import React yang tidak terpakai dihapus).
- Jangan menghapus cabang `classic` sebelum semua layar pindah.

### Setelah semua layar pindah

1. Ganti bawaan konteks di `src/vb/skin.tsx` ke `"modern"`, lalu hapus `VbSkinProvider` per layar.
2. Hapus `renderDefault`, cabang classic di `VbWindow`, `ModalFrame`, `Modal`, `Alert`, dan `useMsgBox`.
3. Hapus CSS lama yang tidak terpakai (`vb.css`, sebagian `App.css`, `master.css`, `transaksi.css`), dan pindahkan isi `modern.css` yang masih perlu.

### Konsistensi antar layar (untuk pengguna lama VB)

- **Shortcut lama tidak diubah** (memori otot kasir). Contoh: Batal = F6 di layar jual, F1 di order/pembelian/retur/opname.
  Setiap tombol yang punya shortcut menampilkan chip-nya (`"Bayar [F4]"` lewat bind, atau `<Kbd>` di halaman sendiri).
- **Bilah tombol bawah**: kiri Batal/Hapus (`destructive`) lalu aksi sekunder; kanan `Tutup` + chip `Esc`, lalu aksi utama biru
  paling kanan. Tombol tutup selalu bernama "Tutup" dan Esc benar-benar menutup (`useTopEscape`).
- **Konfirmasi yang menghapus atau membatalkan**: `msg.confirm(teks, ya, judul, tidak, bahaya)`, dengan `bahaya` = `true` atau label
  ("Ya, batalkan"). Tombol Ya jadi merah, fokus awal di Tidak, dan huruf Y/T menjawab seperti MsgBox lama.
  Pengecualian: Batal di layar transaksi (tombol Batal dan F6/F1) langsung mengosongkan tanpa bertanya, seperti aplikasi lama.
- **Perilaku layar transaksi mengikuti aplikasi lama.** Sebelum mengubah alur kasir, cek kode dekompilasi di
  `../analisis/dekompilasi/kode/*.c` dan form di `../analisis/ui/frm/*.frm` (TabIndex, KeyPress, Form_KeyDown), jangan menebak.
- **Kotak isian**: yang bisa diisi berlatar putih (`bg-card`), yang hanya bisa dibaca biru muda (`bg-muted`, `readOnly`). Jangan beri `bg-muted` pada kotak yang bisa diisi.
- **`VbGrid`** menyesuaikan lebar kolom dengan isinya. Yang mengalah hanya kolom teks lebar, jadi kode, nomor, tanggal, dan uang tidak terpotong.
- **Menu header disusun menurut pekerjaan** di `SUSUNAN_MENU` (`src/vb/shell.ts`): pilihan Master Data lama tersebar ke Penjualan, Pembelian, Barang, dan Pengaturan.
  Pindahkan pilihan di sana, jangan di `menu.json` atau `mdmenu`, karena `idmenu` dan induk aslinya dipakai hak akses yang tersimpan. Tombol aktif di header ikut sendiri (`tombolAktif`).
- **Nama layar** tampil di kiri status bar (`child.caption`), pengganti `[Nama Layar]` di judul jendela VB.
- **Layar kasir sudah dihafal 8 tahun.** Perbaikan di layar penjualan, pembelian, retur, opname, dan stok awal hanya berupa tambahan yang
  muncul saat dibutuhkan. Jangan memindah kontrol, mengganti shortcut, atau mengubah arti Enter. Alasannya ada di `docs/rancangan-kemudahan-pakai.md`.
- **Kabar berhasil** pakai `msg.kabar(teks)`, yang menutup sendiri. `msg.alert` untuk pesan yang harus dibaca; argumen ketiganya (`{ label, onClick }`)
  menambah satu tombol di kiri Tutup, dan Enter tetap Tutup. `useMsgBox` mengembalikan fokus ke kotak semula, jadi layar tidak perlu mengaturnya sendiri.
- **Draf isian** (`src/components/DrafIsian.tsx`, `src/lib/draf.ts`): layar isian baru memakai `useDraf` dan `<KartuDraf>` di dalam pembungkus tabel yang `relative`.
  Layar tetap dibuka kosong; isian lama hanya kembali kalau pengguna memintanya. Panggil `draf.catatBatal()` sebelum mengosongkan layar.
  Draf disimpan di `localStorage` per komputer dan per pengguna, karena komputer Kasir tidak membuka database. `pulihkan` wajib memeriksa
  `drafSudahTersimpan` supaya nota yang sudah tersimpan tidak dibuat dua kali.
- **Angka yang diketik pengguna** dibaca lewat `bacaAngka` dan ditulis ulang di kotaknya lewat `teksAngka` (`src/format.ts`). `num` hanya untuk kotak yang memasang titik ribuannya sendiri.
- **Barang belum terdaftar**: pakai `useBarangCepat` (`src/components/BarangCepat.tsx`). Jangan dipasang di layar jual.
- **Batalkan Nota** (`alat::batalkan_nota`, tombolnya di `Laporan.tsx`) selalu mencatat ke `applog` dengan awalan `LOG_BATAL`.
  Laporan Nota Dibatalkan membaca awalan itu, jadi jangan mengubahnya.
- **Arti kolom harga di `transaksidetil`** sama dengan Toko Pro lama, jadi nota lama dan baru dihitung dengan rumus yang sama: `hrgterjual` = harga yang dibayar per satuan jual,
  `disknilai` = harga normal dikurangi `hrgterjual` (minus kalau kasir menaikkan harga), `hrgjual` = harga normal dibagi isi. Baris pindahan berisi `konversi = 0`.
- **Uang muka order** disimpan di `bayarlain2` dan `jmlbayar` hanya berisi tunainya, seperti Toko Pro lama. `TransInput.jmlbayar` dari layar masih berisi keduanya, dengan `uangmuka` sebagai bagiannya.
- **Setelah perintah simpan berhasil, jangan menampilkan kesalahan dari pembacaan ulangnya.** Layar harus tetap dikosongkan dan menyebut bahwa notanya sudah tersimpan, supaya kasir tidak menyimpannya dua kali.
- **Retur kemasan** boleh dalam satuan dasar (`dasar: true` di `ReturLine`). Kemasan yang kembali utuh dicatat sebagai kemasan. Rumus di `retur.rs` dan `src/lib/hitungRetur.ts` harus sama.
- **Menghapus pelunasan** tidak mengubah kas di tanggal lama, tetapi menulis baris koreksi hari ini.
- **Hak akses** berlaku untuk semua level: centang yang mati menutup menunya, juga untuk Manager. `MENU_TETAP` (sama di `auth.rs` dan `shell.ts`) selalu terbuka untuk Manager supaya toko tidak terkunci dari pengaturannya.
  Layar atau laporan baru wajib punya entri di `menu.json`, supaya centangnya tersimpan; data lama melengkapinya sendiri (`isi_menu`).
- **Dialog ubah data** membaca ulang datanya saat dibuka (`useDasar`) dan hanya mengirim isian yang berubah beserta nilai asalnya (`ubahan`, `MasterEdit.tsx`), supaya perubahan dari komputer lain tidak tertimpa.
- **Kolom Export Data Barang** (`KOLOM_EXPORT` di `Master.tsx`) sama dengan `Template Data.xls` aplikasi lama dan harus tetap bisa diimpor lagi. Judul lain yang diterima ada di `judul_lain` (`impor.rs`).
- **Barcode label** (`barcode128.ts`): tebal garisnya kelipatan 0,125 mm (satu titik printer label 203 dpi), jadi jangan ditarik selebar label. Di v0.6 barcode 13 angka tidak terbaca karena itu. Barcode pabrik 13 angka digambar sebagai EAN-13, selain itu Code 128.
- **Stok akhir** = `stokawal + stokmasuk - stokkeluar + stokopname`. Jangan menghitungnya dari nota: nota pindahan tidak lengkap, karena sebagian kode barang pernah diganti atau dihapus.
- **Satuan dengan harga sendiri** (`unitsOf` dan `hargaJual` di `src/format.ts`). Toko membuat satuan dengan nama bebas untuk harga warung, mis. HRW, BND10, BND20. Isinya bisa 1 barang atau lebih.
  Seperti aplikasi lama, harga satuan yang dipilih kasir selalu dipakai walaupun isinya 1. Isi 0 atau kosong dihitung 1 (di aplikasi lama penjualannya tidak mengurangi stok).
  Jangan menyaring satuan berdasarkan `konversi`, dan jangan menebak isinya dari namanya.
- Setting per komputer dari VB tetap dihormati, mis. `tampilkanSemuaBarang` (Data Barang dan Cari Barang langsung terisi saat dibuka).

## Mengubah susunan database

Versi susunan disimpan di `PRAGMA user_version`; daftar langkahnya ada di `src-tauri/src/migrasi.rs` (`MIGRASI`).
Versi N berarti database sudah menjalani langkah 1 sampai N. `schema.sql` selalu berisi susunan terbaru yang lengkap.

Untuk mengubah tabel, kolom, indeks, atau trigger:

1. Ubah `schema.sql` supaya instalasi baru langsung mendapat susunan terbaru.
2. Tambahkan langkah baru di akhir `MIGRASI` dengan nomor berikutnya (SQL, atau fungsi Rust untuk yang rumit). Pakai pembantu yang aman diulang, mis. `tambah_kolom`.
3. Jangan pernah mengubah atau menghapus langkah yang sudah dirilis. Salah di langkah lama dibetulkan lewat langkah baru.
4. Langkah harus jalan di atas data toko yang sudah ada (isi tabel tidak boleh hilang) dan aman kalau terpanggil dua kali. Trigger yang berubah harus `DROP TRIGGER IF EXISTS` lalu dibuat ulang, karena `CREATE ... IF NOT EXISTS` tidak menimpa yang lama.
5. Tambahkan tes di `src-tauri/src/tests_migrasi.rs`: database di versi sebelumnya berisi data naik ke versi baru, datanya utuh.

Cara database dari berbagai asal sampai ke versi terbaru:

| Asal | Perlakuan |
|---|---|
| Instalasi baru (file belum punya tabel) | `schema.sql` dijalankan, versi langsung diset ke terbaru. Langkah tidak dijalankan, karena `schema.sql` sudah terbaru. |
| Database toko yang ada (versi 0 sebelum fitur ini, atau lebih rendah dari terbaru) | Cadangan `sebelum-update-*.db` dibuat di folder backup bila ada datanya. Langkah yang belum jalan dijalankan berurutan, tiap langkah satu transaksi bersama kenaikan versi. Setelah itu `schema.sql` dijalankan sebagai pelengkap (hanya `IF NOT EXISTS`). |
| Restore backup lama | `pulihkan` memanggil `db::open`, jadi diperlakukan sebagai database yang ada. |
| Restore backup yang lebih baru dari aplikasi | Ditolak di `cek_file_backup`, sebelum file diganti. |
| Impor dari aplikasi lama (`pindah_lama.rs`) | Dibangun dari `schema.sql` lalu langsung ditandai versi terbaru (`migrasi::tandai_terbaru`), jadi tidak ada langkah yang jalan. |
| Database dengan versi lebih tinggi dari aplikasi | `db::open` menolak dengan pesan "Data ini dibuat oleh KasirJet versi yang lebih baru". |

Karena `schema.sql` dijalankan setelah langkah pada database yang ada, indeks atau trigger di `schema.sql` boleh memakai kolom baru.
Langkah 1 adalah titik awal: ia hanya menyusul `migrasi_pending` (pending lama dipindah ke transaksi).

## Lokasi data toko

Database dan `foto/` boleh disimpan di drive selain drive Windows (mis. `D:\KasirJet`), seperti kebiasaan pengguna Toko Pro lama, supaya tidak ikut hilang saat Windows dipasang ulang.
Semuanya ada di `src-tauri/src/lokasi.rs`; folder yang dipilih dicatat di `lokasi-data.json` di folder data aplikasi.

- Pakai `Konteks::folder_data` atau `lokasi::folder_toko` untuk data toko, dan `folder_aplikasi` hanya untuk `pusat.json`, `gambar/`, dan cadangan bawaan. Jangan menyusun alamat `tokopro.db` sendiri.
- `db::open` membuat file bila belum ada, jadi jangan memanggilnya untuk folder yang tercatat tetapi hilang. `periksa_awal` mengembalikan `Awal::Hilang`, dan `src/pages/DataHilang.tsx` yang menanganinya. Toko kosong tidak boleh terbuka diam-diam.
- Data lama baru dilepas setelah salinannya diperiksa (`cocokkan`), lalu disimpan sebagai `sebelum-pindah-lokasi-*.db`.
- Cadangan bawaan selalu di folder data aplikasi, jadi berbeda drive dengan data yang sudah dipindah.
- Hanya drive di dalam komputer yang diterima (`drive::di_dalam_komputer`): SQLite WAL bisa rusak di flash disk, folder jaringan, dan folder OneDrive.
- Backup otomatis yang gagal dicatat di `src/api/cadangan.ts` dan diberitahukan ke Admin atau Manager yang masuk berikutnya.
- Lihat tampilannya di browser dev lewat `?simulasiData=` (`c`, `ada` bersama `simulasiPusat=awal`, `hilang`, `hilang-temu`).

## Teks untuk pengguna

Teks yang dilihat kasir dan pemilik toko memakai sapaan "Anda", kalimat aktif, dan kata sehari-hari di toko
(barang, pelanggan, bayar, struk), bukan istilah teknis. Pesan error menyebut apa yang terjadi dan apa yang bisa dilakukan.
Nama aplikasi ditulis "KasirJet", jangan disingkat "Kasir" karena kata itu sudah berarti komputer kasir; aplikasi VB6 disebut "Toko Pro lama". Istilah baku: "Supplier" (bukan Pemasok), "Pengguna" untuk akun (layar Login tetap "Nama User"). Level pengguna hanya Kasir, Admin, dan Manager; Supervisor dan Direktur dari Toko Pro lama menjadi Admin, kecuali Direktur di toko yang belum punya Manager aktif: ia menjadi Manager (`auth::samakan_level`). Label kolom kepala transaksi
mengikuti caption form VB-nya (Kasir/Petugas). Uang ditulis `Rp 4.500` (tanpa titik setelah Rp, tanpa ",-").

## Komputer Pusat (jaringan toko)

Mode Tunggal (bawaan), Pusat, dan Kasir, diatur di `pusat.json`. Rancangan, keputusan, dan catatan "Sudah dikerjakan (Tahap N)" ada di
`docs/rancangan-komputer-pusat.md`; baca di sana sebelum mengubah bagian ini. Panduan pengguna ada di `src/pages/Panduan.tsx` (bab "Komputer Pusat dan komputer kasir") dan README.

| File | Isi |
|---|---|
| `src-tauri/src/jaringan/` | `kendali.rs` (mode, server, status), `server.rs` (axum: `/halo`, `/sambung`, `/minta`, `/jalankan`), `klien.rs` (komputer Kasir), `temu.rs` (mencari Pusat di jaringan), `permintaan.rs` (izin Manager; rancangan 5.6), `golongan.rs`, `perangkat.rs`, `batas.rs`, `firewall.rs` |
| `src-tauri/src/jaringan/firewall.rs` | Dua aturan firewall Windows (TCP dan UDP) bernama "KasirJet Pusat" lewat `netsh` dengan UAC. Di luar Windows tidak melakukan apa-apa |
| `src-tauri/windows/hooks.nsh` | Hook NSIS (`NSIS_HOOK_POSTUNINSTALL`) yang menghapus aturan firewall saat uninstall |
| `src-tauri/src/pindah_otomatis.rs` | Pindah otomatis dari Toko Pro lama saat dibuka pertama kali |
| `src/pages/KomputerPusat.tsx`, `PilihanAwal.tsx`, `src/components/StatusPusat.tsx`, `PilihPusat.tsx`, `PermintaanKasir.tsx` | Layar Komputer Pusat, layar pilihan awal, ikon status, daftar Pusat di kasir, tombol Izinkan di Pusat |
| `src/api/pusat.ts`, `src/lib/panggil.ts`, `src/lib/statusPusat.ts` | Pembungkus perintah, peralihan lokal/jaringan, status |

Aturan:

- **Setiap perintah yang dipanggil tampilan masuk satu golongan** di `golongan.rs`: Lokal (dikerjakan di komputer ini), Data (dikirim ke Pusat), Khusus Pusat
  (ditolak di Kasir), atau Campuran. Perintah baru yang tidak didaftarkan ditolak di Kasir, dan tes `tests_dispatch.rs`/`tests_tahap6.rs` gagal.
  Perintah Data yang menerima alamat file atau folder harus ditinjau (lihat Tahap 6 di dokumen rancangan).
- Perintah simpan memakai `idPermintaan` (daftar `perintah_simpan` di Rust dan `SIMPAN_SAMA`/`SIMPAN_AWALAN` di `src/lib/perintahSimpan.ts` harus sama; `npm run tes:simpan` memeriksanya). Semua perintah yang bukan simpan dianggap baca (`perintah_baca`).
  ID dibuat baru setiap panggilan dan hanya dipakai ulang oleh dialog Coba Lagi; jangan mengingat ID berdasarkan isi perintah.
- Tanggal di tampilan: `today()` dan `sekarang()` memakai selisih jam **dinding** Pusat (`terapkanJamPusat`, `src/format.ts`), bukan selisih epoch. Tes: `npm run tes:jam`.
- Server Pusat memeriksa token dari header sebelum membaca badan, mereservasi percobaan login (`Pembatas::coba`) per perangkat dan per IP, dan membatasi masa terima otomatis (10 perangkat, satu per IP). Di tes, header `x-uji-ip` meniru alamat pengirim.
- Komputer kasir yang tidak bisa login punya jalan keluar di layar Login (`src/components/SambungUlang.tsx`, rancangan 5.7). Jangan menaruh perbaikan sambungan hanya di layar yang butuh login.
- File versi baru untuk komputer kasir disediakan Pusat (`jaringan/pembaruan.rs`), dan GitHub hanya cadangan. Kasir wajib memasangnya lewat `restore_update` dan `install` supaya tanda tangannya diperiksa.
- Kasir tidak membuka database. Jangan memakai `Db` untuk data toko dari perintah Lokal di komputer Kasir.
- Kode Windows memakai `#[cfg(windows)]`. Di macOS tidak bisa dijalankan, tetapi bisa dicek: `rustup target add x86_64-pc-windows-msvc`, lalu
  `cargo check --target x86_64-pc-windows-msvc` (di macOS gagal di C dependensi `ring`; CI Windows di `.github/workflows/release.yml` yang menguji penuh).
- Lihat tampilan Pusat/Kasir di browser dev lewat `?simulasiPusat=` (daftar nilainya di komentar `src/dev/tauriMock.ts`); kalau port 1420 sedang dipakai, jalankan `npx vite --port 1430`.
- Teks untuk pengguna ikut aturan "Teks untuk pengguna" di atas: tidak ada keterangan jenis jaringan di layar (penjelasan alamat `169.254.x.x` hanya di panduan).

## Pembaruan otomatis

Plugin updater Tauri (`src/lib/pembaruan.ts`, dialog `src/components/PembaruanDialog.tsx`). Cek diam-diam 8 detik setelah dibuka,
hanya di aplikasi terpasang (bukan `tauri dev`); gagal hanya dicatat di console. Indikator di header, pemberitahuan di Home, tombol Cek Update di Panduan.
Hanya Manager yang bisa memasang. Di browser dev, buka `http://localhost:1420/?simulasiUpdate=1` (atau `=gagal`) untuk melihat tampilannya.
Kunci penanda tangan ada di `~/.tauri/` (di luar repo); cara setup secret dan rilis ada di README, bagian Rilis. Jangan ganti `pubkey` tanpa memahami akibatnya: instalasi lama tidak bisa menerima pembaruan lagi.
