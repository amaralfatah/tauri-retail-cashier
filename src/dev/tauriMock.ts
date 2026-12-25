/**
 * Peniru backend Tauri untuk melihat dan menguji tampilan di browser biasa (http://localhost:1420) tanpa `tauri dev`.
 * Hanya dimuat oleh src/main.tsx saat mode pengembangan DAN aplikasi tidak berjalan di jendela Tauri.
 */
import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import menuData from "../vb/menu.json";

type Row = Record<string, any>;

/** `?simulasiManager=ADMIN` atau `=tidak-ada` mengatur akun di dialog Lupa Kata Sandi (akun Manager bernama itu, atau toko tanpa Manager).
 * `?simulasiLevel=Kasir` (atau Admin) masuk dengan level itu. `?tolak=mnMDDataPelanggan,...` mematikan menu itu di Hak Akses pengguna yang masuk. */
const param = new URLSearchParams(window.location.search);
const user = { iduser: "admin", kodekaryawan: "K001", namakaryawan: "Administrator", level: param.get("simulasiLevel") ?? "Manager", must_change: false };
const users: Row[] = [
  { iduser: "admin", kodekaryawan: "K001", namakaryawan: "Administrator", level: "Manager", aktif: 1, belum_ada_password: 0 },
  { iduser: "rina", kodekaryawan: "K002", namakaryawan: "Rina Kasir", level: "Kasir", aktif: 1, belum_ada_password: 0 },
];
const userMenus = new Map<string, string[]>([["admin", (param.get("tolak") ?? "").split(",").filter(Boolean)]]);
type Menu = { id: string; nama: string; children: Menu[] };
const daunMenu = (n: Menu): Menu[] => (n.children.length ? n.children.flatMap(daunMenu) : [n]);
const SEMUA_MENU = (menuData as Menu[]).flatMap(daunMenu);
/** Hak akses yang disimpan di layar Pengguna: iduser ke idmenu yang boleh. Menu yang tidak dicentang ikut ditolak di `my_menus`. */
const userAkses = new Map<string, Set<string>>();

const settings: Row = {
  namausaha: "Toko Contoh", bidangusaha: "Minimarket & Sembako", pemilik: "Budi Santoso",
  alamat: "Jl. Contoh No. 1", kota: "Bandung", provinsi: "Jawa Barat", kodepos: "40111",
  tlp: "022-4201234", email: "info@tokocontoh.id", website: "www.tokocontoh.id",
  header1: "Belanja Hemat Setiap Hari", header2: "Harga Jujur, Kualitas Terjamin",
  footer1: "Terima kasih atas kunjungan Anda", footer2: "Barang yang sudah dibeli tidak dapat ditukar",
  aktiflogin: 0, aktifpromo: 1, aktiflevel: 1, aktifsatuan: 1, aktifpoin: 1, aktiftranspoin: 1,
  mintranspoin: 50000, jmlpointrans: 1, berlakukelipatanpoin: 1,
  izinharga: 1, izinstokmin: 1, izindiskon: 1, aktiftranskas: 1, updateharga: 3, konfirmasikredit: 1, tempopiutang: 30,
};

const satuan: Row[] = [
  { kodesatuan: "PCS", namasatuan: "Pieces" },
  { kodesatuan: "BTL", namasatuan: "Botol" },
  { kodesatuan: "PAK", namasatuan: "Pak" },
  { kodesatuan: "SAK", namasatuan: "Sak / Karung" },
  { kodesatuan: "DUS", namasatuan: "Dus / Karton" },
  { kodesatuan: "LSN", namasatuan: "Lusin" },
  { kodesatuan: "HRW", namasatuan: "Harga Warung" },
  { kodesatuan: "BND10", namasatuan: "BND10" },
  { kodesatuan: "BND20", namasatuan: "BND20" },
];

const kelompok: Row[] = [
  { kodekelompok: "01", namakelompok: "Sembako" },
  { kodekelompok: "02", namakelompok: "Minuman" },
  { kodekelompok: "03", namakelompok: "Kebutuhan Rumah" },
];

const kategori: Row[] = [
  { kodekategori: "001", kodekelompok: "01", namakategori: "Beras & Gula" },
  { kodekategori: "002", kodekelompok: "01", namakategori: "Minyak & Bumbu" },
  { kodekategori: "003", kodekelompok: "02", namakategori: "Teh & Kopi" },
  { kodekategori: "004", kodekelompok: "03", namakategori: "Sabun & Deterjen" },
];

const barang: Row[] = [
  { bid: 1, kodebarang: "B001", barcode: "8991001", namabarang: "Beras Pandan Wangi 5 kg", kodekelompok: "01", namakelompok: "Sembako", kodekategori: "001", namakategori: "Beras & Gula", kodepemasok: "S001", namapemasok: "CV Sumber Rejeki", kodesatuan: "SAK", hrgjual: 78000, hrgbeli: 70000, marginpersen: 11.43, marginnilai: 8000, stokawal: 30, stokmasuk: 15, stokkeluar: 5, stokopname: 0, stokakhir: 40, stokmin: 5, stokmax: 100, rak: "A-1", jenis: "Barang", aktif: 1 },
  { bid: 2, kodebarang: "B002", barcode: "8991002", namabarang: "Minyak Goreng Sawit 2 L", kodekelompok: "01", namakelompok: "Sembako", kodekategori: "002", namakategori: "Minyak & Bumbu", kodepemasok: "S001", namapemasok: "CV Sumber Rejeki", kodesatuan: "BTL", hrgjual: 36500, hrgbeli: 33000, marginpersen: 10.61, marginnilai: 3500, stokawal: 20, stokmasuk: 10, stokkeluar: 6, stokopname: 0, stokakhir: 24, stokmin: 6, stokmax: 60, rak: "A-2", jenis: "Barang", aktif: 1, satuan1: "DUS", konversi1: 6, hrgsatuan1: 35000, hrgmultisatuan1: 210000 },
  { bid: 3, kodebarang: "B003", barcode: "8991003", namabarang: "Gula Pasir Putih 1 kg", kodekelompok: "01", namakelompok: "Sembako", kodekategori: "001", namakategori: "Beras & Gula", kodepemasok: "S001", namapemasok: "CV Sumber Rejeki", kodesatuan: "PCS", hrgjual: 17500, hrgbeli: 15500, marginpersen: 12.9, marginnilai: 2000, stokawal: 10, stokmasuk: 0, stokkeluar: 7, stokopname: 0, stokakhir: 3, stokmin: 10, stokmax: 50, rak: "A-1", jenis: "Barang", aktif: 1 },
  { bid: 4, kodebarang: "B004", barcode: "8991004", namabarang: "Teh Celup Melati isi 25", kodekelompok: "02", namakelompok: "Minuman", kodekategori: "003", namakategori: "Teh & Kopi", kodepemasok: "S002", namapemasok: "PT Nusantara Niaga", kodesatuan: "PAK", hrgjual: 8200, hrgbeli: 7000, marginpersen: 17.14, marginnilai: 1200, stokawal: 50, stokmasuk: 20, stokkeluar: 10, stokopname: 0, stokakhir: 60, stokmin: 10, stokmax: 120, rak: "B-1", jenis: "Barang", aktif: 1 },
  { bid: 5, kodebarang: "B005", barcode: "8991005", namabarang: "Kopi Bubuk Arabika 200 g", kodekelompok: "02", namakelompok: "Minuman", kodekategori: "003", namakategori: "Teh & Kopi", kodepemasok: "S002", namapemasok: "PT Nusantara Niaga", kodesatuan: "PCS", hrgjual: 21000, hrgbeli: 18500, marginpersen: 13.51, marginnilai: 2500, stokawal: 18, stokmasuk: 5, stokkeluar: 5, stokopname: 0, stokakhir: 18, stokmin: 5, stokmax: 40, rak: "B-2", jenis: "Barang", aktif: 1 },
  { bid: 6, kodebarang: "B006", barcode: "8991006", namabarang: "Sabun Mandi Batang 90 g", kodekelompok: "03", namakelompok: "Kebutuhan Rumah", kodekategori: "004", namakategori: "Sabun & Deterjen", kodepemasok: "S002", namapemasok: "PT Nusantara Niaga", kodesatuan: "PCS", hrgjual: 4500, hrgbeli: 3600, marginpersen: 25, marginnilai: 900, stokawal: 100, stokmasuk: 40, stokkeluar: 20, stokopname: 0, stokakhir: 120, stokmin: 20, stokmax: 200, rak: "C-1", jenis: "Barang", aktif: 1, satuan1: "LSN", konversi1: 12, hrgsatuan1: 4250, hrgmultisatuan1: 51000, satuan2: "HRW", konversi2: 1, hrgsatuan2: 4300, hrgmultisatuan2: 4300, satuan3: "BND10", konversi3: 10, hrgsatuan3: 4200, hrgmultisatuan3: 42000, satuan4: "BND20", konversi4: 20, hrgsatuan4: 4100, hrgmultisatuan4: 82000 },
];

const pelanggan: Row[] = [
  { kodepelanggan: "P001", namapelanggan: "Bu Siti", alamat: "Jl. Merdeka No. 12", kota: "Bandung", provinsi: "Jawa Barat", tlp1: "081234567890", level: "Level 1", limitkredit: 2000000, poin: 45, masaaktif: "2027-12-31", aktif: 1 },
  { kodepelanggan: "P002", namapelanggan: "Warung Pak Budi", alamat: "Jl. Ahmad Yani No. 88", kota: "Bandung", provinsi: "Jawa Barat", tlp1: "081298765432", level: "Level 2", limitkredit: 5000000, poin: 120, masaaktif: "2027-12-31", aktif: 1 },
];

const pemasok: Row[] = [
  { kodepemasok: "S001", namapemasok: "CV Sumber Rejeki", namakontak: "Hendra", alamat: "Jl. Soekarno Hatta No. 45", kota: "Bandung", provinsi: "Jawa Barat", tlp1: "022-7501122", aktif: 1 },
  { kodepemasok: "S002", namapemasok: "PT Nusantara Niaga", namakontak: "Dewi", alamat: "Jl. Industri Raya No. 9", kota: "Cimahi", provinsi: "Jawa Barat", tlp1: "022-6654321", aktif: 1 },
];

const karyawan: Row[] = [
  { kodekaryawan: "K001", namakaryawan: "Administrator", alamat: "Bandung", kota: "Bandung", provinsi: "Jawa Barat", tlp1: "0811111111", jabatan: "Manager", aktif: 1 },
  { kodekaryawan: "K002", namakaryawan: "Rina Kasir", alamat: "Bandung", kota: "Bandung", provinsi: "Jawa Barat", tlp1: "0822222222", jabatan: "Kasir", aktif: 1 },
];

const tables: Record<string, Row[]> = {
  mdbarang: barang,
  mdsatuan: satuan,
  mdkelompok: kelompok,
  mdkategori: kategori,
  mdpelanggan: pelanggan,
  mdpemasok: pemasok,
  mdkaryawan: karyawan,
};

const keyField: Record<string, string> = {
  mdbarang: "kodebarang", mdsatuan: "kodesatuan", mdkelompok: "kodekelompok",
  mdkategori: "kodekategori", mdpelanggan: "kodepelanggan", mdpemasok: "kodepemasok", mdkaryawan: "kodekaryawan",
};

/** Sama dengan data awal toko baru (`seed` di src-tauri/src/db.rs), supaya yang tampil di sini sama dengan yang dilihat pemilik toko baru. */
const ntJenis: Row[] = [
  { kode: "01", namajenis: "Kartu Debit" },
  { kode: "02", namajenis: "Kartu Kredit" },
  { kode: "03", namajenis: "E-Money" },
  { kode: "04", namajenis: "E-Wallet" },
];
const ntItem: Row[] = [
  { kode: "01", namajenis: "Kartu Debit", namaitem: "BCA" },
  { kode: "01", namajenis: "Kartu Debit", namaitem: "BRI" },
  { kode: "01", namajenis: "Kartu Debit", namaitem: "Mandiri" },
  { kode: "02", namajenis: "Kartu Kredit", namaitem: "BCA" },
  { kode: "04", namajenis: "E-Wallet", namaitem: "QRIS" },
];

const kasRows: Row[] = [
  { idkas: 1, nokas: "KS2611-00001", tglkas: "2026-11-23", noreftrans: "-", jenis: "Saldo Awal", kategori: "Modal Awal", namakaryawan: "Administrator", namakontak: "-", keterangan: "Saldo awal kas", masuk: 2500000, keluar: 0, saldo: 2500000 },
  { idkas: 2, nokas: "KS2611-00002", tglkas: "2026-11-23", noreftrans: "TJ2611-00000", jenis: "Masuk", kategori: "Penjualan Barang Dagang", namakaryawan: "Administrator", namakontak: "Bu Siti", keterangan: "Penjualan tunai", masuk: 450000, keluar: 0, saldo: 2950000 },
  { idkas: 3, nokas: "KS2611-00003", tglkas: "2026-11-23", noreftrans: "-", jenis: "Keluar", kategori: "Biaya Operasional", namakaryawan: "Administrator", namakontak: "-", keterangan: "Listrik & Plastik", masuk: 0, keluar: 75000, saldo: 2875000 },
];

/** Tanggal lokal YYYY-MM-DD, digeser `hari` dari hari ini. */
const tglGeser = (hari: number) => { const d = new Date(); d.setDate(d.getDate() + hari); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Riwayat stok contoh: transaksi yang jumlahnya sama dengan kolom stok barang (B002 sengaja tidak cocok, B003 punya baris tanpa nota). */
function riwayatStok(kode: string, dari: string, sampai: string) {
  const b = barang.find((x) => x.kodebarang === kode);
  if (!b) throw `Barang ${kode} tidak ditemukan. Mungkin sudah dihapus; klik Muat Ulang di Data Barang.`;
  if (b.jenis !== "Barang") return { barang: b, jasa: true, baris: [], total: { masuk: 0, keluar: 0 }, sisa: 0, cocok: true };
  const JENIS: Row = { TJ: "Penjualan", TB: "Pembelian", RJ: "Retur Penjualan", RB: "Retur Pembelian", OP: "Stok Opname", SA: "Stok Awal" };
  type T = { kode: string; jml: number; notrans: string; ada: boolean; tgl: string; nama: string; ket: string };
  const keluar = Number(b.stokkeluar) || 0, masuk = Number(b.stokmasuk) || 0;
  const tanpaNota = kode === "B003" ? 2 : 0;
  const list: T[] = [];
  if (tanpaNota) list.push({ kode: "TJ", jml: tanpaNota, notrans: "TJ1907-00012", ada: false, tgl: "", nama: "", ket: "" });
  if (kode === "B001") list.push({ kode: "SA", jml: Number(b.stokawal), notrans: "SA2608-00001", ada: true, tgl: tglGeser(-120), nama: "", ket: "Hitung ulang gudang" });
  if (masuk) list.push({ kode: "TB", jml: masuk, notrans: "TB2609-00004", ada: true, tgl: tglGeser(-100), nama: String(b.namapemasok ?? ""), ket: "" });
  const k1 = Math.ceil((keluar - tanpaNota) / 2), k2 = keluar - tanpaNota - k1;
  if (k1) list.push({ kode: "TJ", jml: k1, notrans: "TJ2610-00031", ada: true, tgl: tglGeser(-40), nama: "Bu Siti", ket: "" });
  if (kode === "B001") list.push({ kode: "RJ", jml: 1, notrans: "RJ2610-00002", ada: true, tgl: tglGeser(-38), nama: "Bu Siti", ket: "Kemasan sobek" }, { kode: "OP", jml: -1, notrans: "OP2611-00001", ada: true, tgl: tglGeser(-20), nama: "", ket: "Opname akhir bulan" });
  if (k2) list.push({ kode: "TJ", jml: k2, notrans: "TJ2611-00088", ada: true, tgl: tglGeser(-10), nama: "Warung Pak Budi", ket: "" });
  if (kode === "B002") list.push({ kode: "TJ", jml: 1, notrans: "TJ2611-00090", ada: true, tgl: tglGeser(-5), nama: "", ket: "" });
  const mutasi = (t: T): [number, number] =>
    t.kode === "TB" || t.kode === "RJ" ? [t.jml, 0] : t.kode === "TJ" || t.kode === "RB" ? [0, t.jml] : t.kode === "OP" ? (t.jml >= 0 ? [t.jml, 0] : [0, -t.jml]) : [0, 0];
  let sisa = Number(b.stokawal) || 0;
  const out: Row[] = [{ baris: "awal", tgl: "", notrans: "", adanota: false, kode: "", jenis: "Stok awal", nama: "", masuk: 0, keluar: 0, jml: 0, sisa, ket: list.some((t) => t.kode === "SA") ? "Angka stok awal saat ini" : "" }];
  let sebelum: [number, number, number] | null = null;
  const ringkas = ([m, k, s]: [number, number, number]) => ({ baris: "sebelum", tgl: dari, notrans: "", adanota: false, kode: "", jenis: "Sebelum periode", nama: "", masuk: m, keluar: k, jml: 0, sisa: s, ket: "" });
  const total = { masuk: 0, keluar: 0 };
  let semua = 0;
  for (const t of list) {
    const [m, k] = mutasi(t);
    sisa += m - k;
    semua += m - k;
    if (t.ada && sampai && t.tgl > sampai) continue;
    if (t.ada && dari && t.tgl < dari) { const p: [number, number, number] = sebelum ?? [0, 0, 0]; sebelum = [p[0] + m, p[1] + k, sisa]; continue; }
    if (sebelum) { total.masuk += sebelum[0]; total.keluar += sebelum[1]; out.push(ringkas(sebelum)); sebelum = null; }
    total.masuk += m; total.keluar += k;
    out.push({ baris: t.ada ? "nota" : "tanpanota", tgl: t.tgl, notrans: t.notrans, adanota: t.ada, kode: t.kode, jenis: JENIS[t.kode], nama: t.nama, masuk: m, keluar: k, jml: t.jml, sisa, ket: t.ket });
  }
  if (sebelum) { total.masuk += sebelum[0]; total.keluar += sebelum[1]; out.push(ringkas(sebelum)); }
  const cocok = Math.abs(Number(b.stokawal) + semua - Number(b.stokakhir)) < 0.005;
  return { barang: b, jasa: false, baris: out, total, sisa: out[out.length - 1].sisa, cocok };
}

// Satu piutang sudah lewat jatuh tempo (memicu pemberitahuan) dan satu belum, supaya alur pemberitahuan bisa dicoba.
const piutangKartu: Row[] = [
  { nopiutang: "PS2611-00002", noreftrans: "TJ2611-00095", kodepelanggan: "P001", nama: "Bu Siti", namapelanggan: "Bu Siti", jthtempo: tglGeser(-3), jmlpiutang: 180000, jmlterbayar: 0, kekurangan: 180000 },
  { nopiutang: "PS2611-00001", noreftrans: "TJ2611-00099", kodepelanggan: "P002", nama: "Warung Pak Budi", namapelanggan: "Warung Pak Budi", jthtempo: "2026-11-30", jmlpiutang: 350000, jmlterbayar: 100000, kekurangan: 250000 },
];
const hutangKartu: Row[] = [
  { nopiutang: "HP2611-00001", noreftrans: "TB2611-00088", kodepemasok: "S001", nama: "CV Sumber Rejeki", namapemasok: "CV Sumber Rejeki", jthtempo: "2026-12-05", jmlpiutang: 1200000, jmlterbayar: 500000, kekurangan: 700000 },
];

const promoStore: Record<string, Row[]> = {
  diskon: [
    { bid: 1, kodebarang: "B004", namabarang: "Teh Celup Melati isi 25", hrgnormal: 8200, diskon: 10, hrgdiskon: 7380, tglawal: "2026-01-01", tglakhir: "2026-12-31" },
  ],
  bonus: [],
  pdp: [],
};

const poinHistori: Row[] = [
  { notukar: "TP2611-00001", tgltukar: "2026-11-20", namakaryawan: "Administrator", poinawal: 50, poinmasuk: 0, poinkeluar: 5, sisapoin: 45, ket1: "Tukar hadiah minyak 1L" },
];

let nomor = 1;
const transaksi = new Map<string, { header: Row; detail: Row[] }>();
const orders = new Map<string, { header: Row; detail: Row[]; jual: boolean }>();
const pendings = new Map<string, { header: Row; detail: Row[] }>();


/* ---- Komputer Pusat (Tahap 7) ----
 * `?simulasiPusat=` memilih keadaan awal: pusat, tersambung, menyambung, terputus, versi-beda, perawatan, ditolak,
 * belum-sambung, awal (layar pilihan awal), belum-pasti (simpan pertama hasilnya belum pasti). Tanpa parameter: mode Tunggal.
 * `&terimaOtomatis=1` (pada `pusat`) membuka masa terima tanpa kode. `&jamBeda=1` menambah peringatan jam berbeda 5 menit. Pada `pusat`: `&izinBelum=1` atau `&izinBeda=1` menampilkan izin Windows belum ada (tombol Beri izin), `&izinTolak=1` membuat Beri izin gagal. `&minta=1` (pada `pusat`) menampilkan komputer kasir yang menunggu izin, `&izinCari=1` izin Windows lama tanpa pencarian. Di layar Sambungkan ke Pusat: `&temu=0` tidak menemukan Pusat, `&temu=2` menemukan dua, `&tolak=1` izinnya ditolak. Tambahkan `&tanpaLogin=1` untuk melihat layar Login komputer kasir (kotak masalah dan Sambungkan ulang ke Pusat). Pada `terputus`, simpan gagal dua kali lalu berhasil (untuk Coba Lagi). */
const simPusat = new URLSearchParams(window.location.search).get("simulasiPusat") ?? "";
const KASIR_STATUS: Record<string, string> = { tersambung: "tersambung", "belum-pasti": "tersambung", menyambung: "menyambung", terputus: "terputus", "versi-beda": "versi-beda", perawatan: "perawatan", ditolak: "ditolak", "belum-sambung": "belum-sambung" };
const pusatKomputer = {
  mode: simPusat === "pusat" ? "pusat" : simPusat in KASIR_STATUS ? "kasir" : "tunggal",
  berjalan: simPusat === "pusat",
  perluMulaiUlang: false,
  port: 47210,
  galat: null as string | null,
  namaKomputer: "TOKO-PC",
  kodeSambung: null as string | null,
  kodeSisaDetik: null as number | null,
  terimaOtomatisSisaDetik: (simPusat === "pusat" && new URLSearchParams(window.location.search).has("terimaOtomatis") ? 3000 : null) as number | null,
  terimaOtomatisDiterima: (simPusat === "pusat" && new URLSearchParams(window.location.search).has("terimaOtomatis") ? 1 : null) as number | null,
  terimaOtomatisMaks: (simPusat === "pusat" && new URLSearchParams(window.location.search).has("terimaOtomatis") ? 10 : null) as number | null,
  alamatIp: ["192.168.10.1", "169.254.20.7"],
  izinFirewall: (simPusat === "pusat" && new URLSearchParams(window.location.search).has("izinBelum") ? "belum" : simPusat === "pusat" && new URLSearchParams(window.location.search).has("izinBeda") ? "berbeda" : simPusat === "pusat" && new URLSearchParams(window.location.search).has("izinCari") ? "tanpa-pencarian" : "ada") as string,
  permintaan: (simPusat === "pusat" && new URLSearchParams(window.location.search).has("minta") ? [{ id: 1, namaKomputer: "KASIR-03", alamat: "192.168.10.23", angka: "4821" }] : []) as Row[],
  perluPilihan: simPusat === "awal" || simPusat.startsWith("lama-"),
  kasirTersambung: 2,
  kasir: {
    status: KASIR_STATUS[simPusat] ?? "belum-sambung", pesan: null as string | null, pusat: simPusat in KASIR_STATUS ? "TOKO-PC" : null as string | null, namaPusat: simPusat in KASIR_STATUS ? "TOKO-PC" : null as string | null,
    alamat: simPusat in KASIR_STATUS ? "192.168.10.1" : null as string | null, versiPusat: null as string | null, sudahDisambung: simPusat in KASIR_STATUS && simPusat !== "belum-sambung",
  } as Row,
};
const PESAN_KASIR: Record<string, string> = {
  menyambung: "", terputus: "Komputer Pusat (TOKO-PC) tidak bisa dihubungi. Pastikan komputer itu menyala dan KasirJet terbuka di sana.",
  "versi-beda": "KasirJet di komputer ini (versi 0.1.0) lebih lama dari Pusat (versi 9.9.9). Perbarui sekarang supaya bisa tersambung lagi.",
  perawatan: "Pusat sedang memulihkan data. Tunggu sebentar, lalu masuk lagi.",
  ditolak: "Komputer ini sudah diputus dari Pusat. Kalau ini tidak sengaja, minta Manager menyambungkannya lagi.",
};
pusatKomputer.kasir.pesan = PESAN_KASIR[pusatKomputer.kasir.status] || null;
if (pusatKomputer.kasir.status === "versi-beda") pusatKomputer.kasir.versiPusat = "9.9.9";
let perangkatMock: Row[] = [
  { id: 1, namaKomputer: "KASIR-01", dibuat: Math.floor(Date.now() / 1000) - 86400 * 3, terakhirTerlihat: Math.floor(Date.now() / 1000) - 20, otomatis: false, pengguna: "rina" },
  { id: 2, namaKomputer: "KASIR-02", dibuat: Math.floor(Date.now() / 1000) - 86400, terakhirTerlihat: Math.floor(Date.now() / 1000) - 1500, otomatis: true, pengguna: null },
];
let lamaTerbuka = new URLSearchParams(window.location.search).has("terbuka") ? 2 : 0;
let lamaTunggu = 0;
let mintaKe = 0;
/** Sambungan sebelum `kasir_sambung_ulang`, dikembalikan bila dibatalkan. */
let sebelumUlang: Row | null = null;
let gagalSimpan = simPusat === "terputus" ? 2 : simPusat === "belum-pasti" ? 1 : 0;
const PERINTAH_SIMPAN = /^(save_|delete_|master_save|master_delete|kas_save|kas_delete|poin_tukar|poin_koreksi|promo_save|promo_delete|nt_(jenis|item)_(save|delete)|alat_(hapus|hitung|sinkron)_)/;
const simData = new URLSearchParams(window.location.search).get("simulasiData") ?? "";
const lokasiMock = { path: simData === "c" ? "C:\\Users\\Toko\\AppData\\Roaming\\KasirJet\\tokopro.db" : "D:\\KasirJet\\tokopro.db", hilang: (simData.startsWith("hilang") ? "D:\\KasirJet" : null) as string | null };
const dataMock = [
  { folder: "D:\\KasirJet", namaToko: "Toko Maju Jaya", waktu: "24/12/2026 21:04" },
  { folder: "E:\\KasirJet", namaToko: "Toko Maju Jaya", waktu: "02/11/2026 20:15" },
];
const statusKomputer = () => ({ ...pusatKomputer, dataHilang: lokasiMock.hilang, kasirTersambung: perangkatMock.length, kasir: { ...pusatKomputer.kasir } });
const ubahKasir = (status: string, pesan: string | null = null) => {
  pusatKomputer.kasir.status = status;
  pusatKomputer.kasir.pesan = pesan;
  void emit("status-pusat", { ...pusatKomputer.kasir });
};

const cocok = (b: Row, code: string) =>
  String(b.kodebarang).toUpperCase() === code.toUpperCase() || String(b.barcode).toUpperCase() === code.toUpperCase();
const cari = (q: string, stokMin = false) =>
  barang.filter((b) =>
    `${b.kodebarang} ${b.barcode} ${b.namabarang}`.toLowerCase().includes(q.toLowerCase()) &&
    (!stokMin || (Number(b.stokmin) > 0 && Number(b.stokakhir) <= Number(b.stokmin))),
  );

// Penanda untuk kode lain: mockIPC juga membuat __TAURI_INTERNALS__, jadi itu saja tidak cukup untuk mengenali jendela Tauri asli.
(window as unknown as Record<string, unknown>).__TOKOPRO_MOCK__ = true;
mockWindows("main");
// Semua perintah data datang sebagai `jalankan({ perintah, args })` (lihat src/lib/panggil.ts); perintah plugin datang apa adanya.
mockIPC((cmdAsli, argsAsli) => {
  const bungkus = (argsAsli ?? {}) as Record<string, any>;
  const cmd: string = cmdAsli === "jalankan" ? String(bungkus.perintah) : cmdAsli;
  const a = (cmdAsli === "jalankan" ? bungkus.args ?? {} : bungkus) as Record<string, any>;
  if (cmdAsli === "jalankan" && PERINTAH_SIMPAN.test(cmd) && gagalSimpan > 0) {
    gagalSimpan -= 1;
    if (simPusat === "belum-pasti") throw "[pusat] KasirJet belum tahu apakah transaksi ini sudah tersimpan. Tekan Coba Lagi. KasirJet akan memeriksa dulu apakah transaksi ini sudah tersimpan.";
    throw "[pusat] Transaksi belum tersimpan karena Pusat tidak terjangkau. Isian Anda masih ada. Tekan Coba Lagi setelah Pusat menyala.";
  }
  switch (cmd) {
    /* ---- Jendela ---- */
    // Pratinjau browser: tiru zoom webview Tauri dengan CSS zoom supaya Ukuran tampilan bisa dicek.
    // Seperti zoom webview asli, area tampil ikut mengecil (lebar dan tinggi dibagi faktor zoom).
    case "plugin:app|version": return "0.1.0";
    case "plugin:webview|set_webview_zoom": {
      const st = document.documentElement.style, z = Number(a.value) || 1;
      st.zoom = z === 1 ? "" : String(z);
      st.width = z === 1 ? "" : `${100 / z}vw`;
      st.height = z === 1 ? "" : `${100 / z}vh`;
      return null;
    }
    /* ---- Komputer Pusat ---- */
    case "pusat_status": return statusKomputer();
    case "awal_pilih": {
      pusatKomputer.mode = a.mode;
      if (a.mode === "kasir") { pusatKomputer.kasir.pusat = String(a.pusat ?? ""); pusatKomputer.kasir.namaPusat = null; pusatKomputer.kasir.sudahDisambung = false; ubahKasir("belum-sambung"); }
      pusatKomputer.berjalan = a.mode === "pusat";
      pusatKomputer.perluPilihan = a.mode === "kasir";
      return statusKomputer();
    }
    case "pusat_beri_izin":
      if (new URLSearchParams(window.location.search).has("izinTolak")) throw "Izin dari Windows belum diberikan. Tekan Beri izin, lalu pilih Ya saat Windows bertanya.";
      pusatKomputer.izinFirewall = "ada";
      return statusKomputer();
    case "pusat_atur_mode":
      pusatKomputer.mode = a.mode; pusatKomputer.berjalan = a.mode === "pusat";
      return { ...statusKomputer(), cadangan: null };
    case "kasir_atur":
      pusatKomputer.mode = "kasir"; pusatKomputer.berjalan = false;
      pusatKomputer.kasir.pusat = String(a.pusat ?? "");
      return { ...pusatKomputer.kasir, cadangan: null };
    case "kasir_sambung_ulang":
      sebelumUlang ??= { ...pusatKomputer.kasir };
      Object.assign(pusatKomputer.kasir, { pusat: String(a.pusat ?? ""), namaPusat: null });
      ubahKasir("belum-sambung");
      return null;
    case "kasir_batal_sambung_ulang":
      if (sebelumUlang) { Object.assign(pusatKomputer.kasir, sebelumUlang); sebelumUlang = null; ubahKasir(pusatKomputer.kasir.status as string, pusatKomputer.kasir.pesan as string | null); }
      return null;
    case "kasir_atur_ulang":
      if (pusatKomputer.kasir.status === "tersambung") throw "Komputer ini sudah tersambung ke Pusat. Silakan login.";
      pusatKomputer.mode = "tunggal"; pusatKomputer.perluPilihan = true;
      return null;
    case "kasir_sambung": {
      const kode = String(a.kode ?? "");
      if (kode === "000000") throw "[pusat] Kode sambung salah atau sudah tidak berlaku. Buat kode baru di komputer Pusat.";
      if (!kode && !pusatKomputer.kasir.sudahDisambung) throw "[pusat] Komputer ini belum disambungkan ke Pusat. Sambungkan dulu dengan kode dari komputer Pusat.";
      pusatKomputer.kasir.namaPusat = String(pusatKomputer.kasir.pusat || "TOKO-PC").toUpperCase();
      pusatKomputer.kasir.sudahDisambung = true;
      pusatKomputer.perluPilihan = false; sebelumUlang = null;
      ubahKasir("tersambung");
      return { ...pusatKomputer.kasir };
    }
    /* Pindah otomatis dari Toko Pro lama: ?simulasiPusat=lama-pusat atau lama-kasir; &terbuka=1 membuat Toko Pro lama "masih terbuka" dua kali; &pusatMati=1 (lama-kasir) membuat Pusat tidak pernah ditemukan */
    case "lama_deteksi":
      if (!pusatKomputer.perluPilihan || !simPusat.startsWith("lama-")) return { ada: false };
      return { ada: true, peran: simPusat === "lama-kasir" ? "kasir" : "pusat", pusat: simPusat === "lama-kasir" ? "SERVER" : null, folder: "C:\\Program Files (x86)\\Toko Pro", terbuka: false, lokasiData: "D:\\KasirJet" };
    case "lama_terbuka": return (lamaTerbuka -= 1) >= 0;
    case "lama_pusat_mulai": return (async () => {
      for (const [nama, ke] of [["Barang", 1], ["Transaksi", 2], ["Pelanggan", 3]] as const) { void emit("pindah-lama", { tahap: "tabel", nama, ke, dari: 3, jumlah: 10 }); await new Promise((r) => setTimeout(r, 700)); }
      pusatKomputer.mode = "pusat"; pusatKomputer.berjalan = true; pusatKomputer.perluPilihan = false;
      return { barang: 1284, transaksi: 5632, pelanggan: 47, pengguna: 4, foto: { tersalin: 118, tidakCocok: 12, gagal: 1 }, cadangan: "C:\\Backup\\sebelum-restore.db", lokasiData: "D:\\KasirJet", galatLokasi: null, peringatan: [], galatServer: null, izinWindows: new URLSearchParams(window.location.search).has("izinTolak") ? "Izin dari Windows belum diberikan." : null };
    })();
    case "lama_pengaturan": return { ada: true, nilai: { pakaidrawer: "-1", kodedrawer: "27,112,0,64,240", portdrawer: "EPSON TM-T82", lokasireport: "\\_report\\", ukurankertas: "Mini Printer 75mm-80mm", pilihanhome: "1", jnsportprinter: "USB", jnsprinter: "Direct", portprinter: "EPSON TM-T82", aktifbackup: "-1", lokasibackup: "D:\\Backup" }, fotoFolder: "C:\\Toko Pro\\_foto" };
    case "kasir_tunggu_pusat": {
      lamaTunggu += 1;
      if (new URLSearchParams(window.location.search).has("pusatMati")) return { status: "menunggu" };
      if (lamaTunggu <= 2) return { status: "menunggu" };
      if (lamaTunggu === 3) return { status: "perawatan" };
      pusatKomputer.kasir.sudahDisambung = true; pusatKomputer.perluPilihan = false; ubahKasir("tersambung");
      return { status: "tersambung" };
    }
    case "kasir_nama_lama": return simPusat === "awal" ? "TOKO-PC" : null;
    case "kasir_cari_pusat": return (async () => {
      await new Promise((r) => setTimeout(r, 1200));
      const semua = [{ namaToko: "Toko Maju Jaya", namaKomputer: "TOKO-PC", alamat: "192.168.10.1" }, { namaToko: "Toko Maju Jaya 2", namaKomputer: "GUDANG", alamat: "192.168.10.7" }];
      return semua.slice(0, Number(new URLSearchParams(window.location.search).get("temu") ?? 1));
    })();
    case "kasir_minta_izin": {
      mintaKe = a.mulai ? 1 : mintaKe + 1;
      if (mintaKe < 4) return { status: "menunggu", angka: "4821" };
      if (new URLSearchParams(window.location.search).has("tolak")) return { status: "ditolak", pesan: "Permintaan komputer ini ditolak di Pusat. Kalau itu tidak sengaja, tunggu 1 menit, lalu coba lagi." };
      pusatKomputer.kasir.namaPusat = String(pusatKomputer.kasir.pusat || "TOKO-PC").toUpperCase();
      pusatKomputer.kasir.sudahDisambung = true; pusatKomputer.perluPilihan = false; sebelumUlang = null; ubahKasir("tersambung");
      return { status: "tersambung" };
    }
    case "pusat_jawab_permintaan": {
      const p = pusatKomputer.permintaan.find((x) => x.id === a.id);
      pusatKomputer.permintaan = pusatKomputer.permintaan.filter((x) => x.id !== a.id);
      if (p && a.izinkan) perangkatMock = [...perangkatMock, { id: 9, namaKomputer: p.namaKomputer, dibuat: Math.floor(Date.now() / 1000), terakhirTerlihat: Math.floor(Date.now() / 1000), otomatis: false, pengguna: null }];
      return null;
    }
    case "pusat_kode_baru": {
      const kode = String(Math.floor(100000 + Math.random() * 900000));
      return { kode, berlakuDetik: 600 };
    }
    case "pusat_terima_otomatis":
      if (!a.buka) { pusatKomputer.terimaOtomatisSisaDetik = null; pusatKomputer.terimaOtomatisDiterima = null; pusatKomputer.terimaOtomatisMaks = null; }
      return null;
    case "pusat_perangkat": return perangkatMock;
    case "pusat_putuskan": perangkatMock = perangkatMock.filter((p) => p.id !== a.id); return null;
    case "jam_pusat": {
      const beda = new URLSearchParams(window.location.search).has("jamBeda") && pusatKomputer.mode === "kasir";
      const ms = beda ? 5 * 60 * 1000 : 0;
      const d = new Date(Date.now() + ms);
      const dua = (n: number) => String(n).padStart(2, "0");
      const tanggal = `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
      const jam = `${dua(d.getHours())}:${dua(d.getMinutes())}:${dua(d.getSeconds())}`;
      return { tanggal, jam, dinding: `${tanggal} ${jam}`, selisihDetik: ms / 1000, selisihMs: ms, berbeda: beda, dariPusat: pusatKomputer.mode === "kasir" };
    }
    case "pembaruan_pusat_cek": return null;
    /* ---- Sesi & Pengguna ---- */
    // `?tanpaLogin=1` menampilkan layar Login (mis. untuk melihat dialog Lupa kata sandi). `=baru`: toko baru, akun admin belum punya kata sandi.
    case "current_user": case "login_bawaan": case "restore_session":
      return new URLSearchParams(window.location.search).has("tanpaLogin") ? null : user;
    case "akun_awal": return param.get("tanpaLogin") === "baru";
    case "login":
      if (param.get("tanpaLogin") !== "baru") return user;
      if (String(a.iduser).trim().toLowerCase() !== "admin" || a.password !== "admin") throw "Nama pengguna atau password salah. Silakan coba lagi.";
      return { ...user, must_change: true };
    /* ---- Lupa kata sandi Manager: kode permintaan tetap, kode reset = hasil kunci uji (31RV-9R1H-EZQY) ---- */
    case "reset_daftar_manager": {
      const m = param.get("simulasiManager");
      if (m === "tidak-ada") return [{ iduser: "admin", nama: "Administrator", level: "Admin" }];
      return [{ iduser: m ?? "admin", nama: m ?? "Administrator", level: "Manager" }];
    }
    case "reset_minta_kode": return "7KQ2-M9XA";
    case "reset_periksa": {
      const norm = String(a.kodeReset ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
      if (norm.length !== 12) throw "Kode reset terdiri dari 12 huruf dan angka, mis. XXXX-XXXX-XXXX. Periksa lagi kode dari pengembang.";
      if (norm !== "31RV9R1HEZQY") throw "Kode reset belum cocok. Periksa lagi kodenya. Sisa kesempatan: 4.";
      if (!a.passwordBaru) throw "Kata sandi baru belum diisi.";
      return { ...user, iduser: a.iduser, level: "Manager" };
    }
    case "daftar_printer": return ["EPSON TM-T82", "POS-58", "Microsoft Print to PDF"];
    case "cetak_langsung": case "buka_laci": return null;
    case "logout": case "change_password": case "cetak": return null;
    case "verifikasi_admin": return "MOCK-TOKEN-ADMIN";
    case "get_settings": return settings;
    case "save_settings": Object.assign(settings, a.data ?? {}); return null;
    case "my_menus": return userMenus.get(user.iduser) ?? [];
    case "list_users": return [...users]; // Seperti backend: selalu daftar baru, supaya tabelnya ikut berubah sesudah disimpan.
    case "save_user": {
      const d = a.data ?? {};
      const kar = karyawan.find((k) => k.kodekaryawan === d.kodekaryawan);
      const idx = users.findIndex((u) => u.iduser === d.iduser);
      const entry = { iduser: d.iduser, level: d.level, kodekaryawan: d.kodekaryawan, namakaryawan: kar?.namakaryawan ?? "", aktif: 1, belum_ada_password: d.password ? 0 : 1 };
      if (idx >= 0) users[idx] = { ...users[idx], ...entry };
      else users.push(entry);
      return null;
    }
    case "delete_user": {
      const idx = users.findIndex((u) => u.iduser === a.iduser);
      if (idx >= 0) users.splice(idx, 1);
      return null;
    }
    case "user_akses": {
      const boleh = userAkses.get(String(a.iduser).toLowerCase());
      return SEMUA_MENU.map((m) => ({ idmenu: m.id, namamenu: m.nama, akses: !boleh || boleh.has(m.id) ? 1 : 0 }));
    }
    case "save_user_akses": {
      const id = String(a.iduser).toLowerCase();
      const boleh = new Set((a.diizinkan ?? []) as string[]);
      userAkses.set(id, boleh);
      userMenus.set(id, SEMUA_MENU.filter((m) => !boleh.has(m.id)).map((m) => m.nama));
      console.info("[tauriMock] save_user_akses", id, userMenus.get(id));
      return null;
    }
    case "db_path": return lokasiMock.path;

    /* ---- Master Data ---- */
    case "master_list": {
      const tbl = String(a.tableName ?? a.table_name ?? "mdbarang");
      let rows = [...(tables[tbl] ?? [])];
      if (a.kelompok) rows = rows.filter((r) => r.kodekelompok === a.kelompok);
      if (a.kategori) rows = rows.filter((r) => r.kodekategori === a.kategori);
      if (a.onlyActive) rows = rows.filter((r) => Number(r.aktif ?? 1) !== 0);
      if (a.search) {
        const q = String(a.search).toLowerCase();
        rows = rows.filter((r) => Object.values(r).some((v) => String(v ?? "").toLowerCase().includes(q)));
      }
      return { rows, total: rows.length };
    }
    case "master_get": {
      const tbl = String(a.tableName);
      return tables[tbl]?.find((r) => String(r[keyField[tbl] ?? "kodebarang"]) === String(a.key)) ?? null;
    }
    case "barang_ringkas": {
      const aktif = barang.filter((b) => Number(b.aktif ?? 1) !== 0);
      return { aktif: aktif.length, menipis: aktif.filter((b) => Number(b.stokmin) > 0 && Number(b.stokakhir) <= Number(b.stokmin)).length };
    }
    case "master_save": {
      const tbl = String(a.tableName ?? a.table_name ?? "mdbarang");
      const k = keyField[tbl] ?? "kodebarang";
      const list = tables[tbl] ?? (tables[tbl] = []);
      const orig = a.originalKey ?? a.data?.[k];
      const idx = list.findIndex((r) => String(r[k]).toUpperCase() === String(orig ?? "").toUpperCase());
      if (idx >= 0) list[idx] = { ...list[idx], ...a.data };
      else list.push({ bid: list.length + 1, aktif: 1, ...a.data });
      return null;
    }
    case "master_delete": {
      const tbl = String(a.tableName ?? a.table_name ?? "mdbarang");
      const k = keyField[tbl] ?? "kodebarang";
      const list = tables[tbl] ?? [];
      const idx = list.findIndex((r) => String(r[k]).toUpperCase() === String(a.key ?? "").toUpperCase());
      if (idx >= 0) list.splice(idx, 1);
      return null;
    }
    case "pelanggan_jatuh_tempo": return pelanggan.filter((p) => piutangKartu.some((k) => k.kodepelanggan === p.kodepelanggan && k.kekurangan > 0 && String(k.jthtempo) <= tglGeser(0)));
    case "barang_find": case "barang_find_kasir": case "label_barang_find":
      return barang.find((b) => cocok(b, String(a.code ?? ""))) ?? null;
    case "barang_cari_kasir": case "barang_search":
      return cari(String(a.search ?? ""), !!a.stokMin);
    case "katalog_barang":
      return cari(String(a.search ?? ""));
    case "riwayat_stok":
      return riwayatStok(String(a.kodebarang ?? ""), String(a.tglDari ?? ""), String(a.tglSampai ?? ""));
    case "barang_label": {
      const kodes: string[] = Array.isArray(a.kodes) ? a.kodes : [];
      return barang.filter((b) => kodes.includes(b.kodebarang)).map((b) => {
        const p = promoStore.diskon.find((d) => d.kodebarang === b.kodebarang);
        return { ...b, hrgpromo: p ? p.hrgdiskon : 0, ketpromo: p ? `Diskon ${p.diskon}%` : "" };
      });
    }

    /* ---- Non-Tunai ---- */
    case "nt_list": return { jenis: ntJenis, item: ntItem };
    case "jenis_nontunai": return ntJenis;
    case "nt_jenis_save": {
      const idx = ntJenis.findIndex((j) => j.kode === (a.asli || a.kode));
      if (idx >= 0) ntJenis[idx] = { kode: a.kode, namajenis: a.nama };
      else ntJenis.push({ kode: a.kode, namajenis: a.nama });
      return null;
    }
    case "nt_jenis_delete": {
      const idx = ntJenis.findIndex((j) => j.kode === a.kode);
      if (idx >= 0) ntJenis.splice(idx, 1);
      return null;
    }
    case "nt_item_save": {
      const j = ntJenis.find((x) => x.kode === a.kode);
      const idx = ntItem.findIndex((i) => i.kode === a.kode && i.namaitem === (a.asli || a.nama));
      const row = { kode: a.kode, namajenis: j?.namajenis ?? a.kode, namaitem: a.nama };
      if (idx >= 0) ntItem[idx] = row;
      else ntItem.push(row);
      return null;
    }
    case "nt_item_delete": {
      const idx = ntItem.findIndex((i) => i.kode === a.kode && i.namaitem === a.nama);
      if (idx >= 0) ntItem.splice(idx, 1);
      return null;
    }

    /* ---- Transaksi, Order & Pending ---- */
    case "preview_notrans":
      return `${a.kode}${String(a.tgl ?? "2026-11-23").slice(2, 4)}${String(a.tgl ?? "2026-11-23").slice(5, 7)}-${String(nomor).padStart(5, "0")}`;
    case "promo_keranjang": {
      const items: Row[] = Array.isArray(a.items) ? a.items : [];
      return {
        baris: items.map((i) => ({ harga: Number(i.harga) || 0, disknilai: 0 })),
        bonus: [],
      };
    }
    case "pratinjau_penjualan": case "save_penjualan": case "save_penjualan_order": case "save_pembelian": case "save_pembelian_order": {
      const inp = a.input ?? {};
      const jual = cmd.includes("penjualan");
      const tgl = String(inp.tgl ?? "2026-11-23");
      const kode = jual ? "TJ" : "TB";
      const lihat = cmd === "pratinjau_penjualan";
      const notrans = `${kode}${tgl.slice(2, 4)}${tgl.slice(5, 7)}-${String(lihat ? nomor : nomor++).padStart(5, "0")}`;
      const items: Row[] = Array.isArray(inp.items) ? inp.items : [];
      const jmltrans = items.reduce((s, i) => s + Number(i.jmljual) * Number(i.harga) - Number(i.disknilai ?? 0), 0);
      const diskonnilai = Number(inp.diskonnilai ?? 0);
      const biaya = Number(inp.biaya ?? 0);
      const totaltrans = jmltrans - diskonnilai + biaya;
      const jmlbayar = Number(inp.jmlbayar ?? 0);
      const bayarlain1 = Number(inp.bayarnontunai ?? 0);
      const sisa = jmlbayar + bayarlain1 - totaltrans;
      const pel = pelanggan.find((p) => p.kodepelanggan === inp.kodepelanggan);
      const pem = pemasok.find((p) => p.kodepemasok === inp.kodepemasok);
      const header: Row = {
        notrans, kode, tgltrans: tgl, jamupload: "10:30:00",
        kodepelanggan: inp.kodepelanggan || "Tunai", namapelanggan: pel?.namapelanggan ?? "Tunai",
        kodepemasok: inp.kodepemasok || "Tunai", namapemasok: pem?.namapemasok ?? "Tunai",
        namakontak: jual ? (pel?.namapelanggan ?? "Tunai") : (pem?.namapemasok ?? "Tunai"),
        kontak: jual ? (pel?.namapelanggan ?? "Tunai") : (pem?.namapemasok ?? "Tunai"),
        namakasir: user.namakaryawan, sales: "", namasales: "",
        jmltrans, diskonnilai, biaya, ppn: 0, ppnnilai: 0, totaltrans,
        jmlbayar: jmlbayar - Number(inp.uangmuka ?? 0), bayarlain2: Number(inp.uangmuka ?? 0), bayarlain1, ketbayarlain1: inp.jenisnontunai ?? "", kartu: inp.kartu ?? "", norefkartu: inp.norefkartu ?? "",
        sisa, carabayar: inp.carabayar ?? "Tunai", catatan: inp.catatan ?? "",
      };
      const detail = items.map((i, n) => ({
        ...i, nourut: n + 1, hrgterjual: Number(i.harga) || 0,
        subtotal: Number(i.jmljual) * Number(i.harga) - Number(i.disknilai ?? 0),
        jmlretur: 0, sisa: Number(i.jmljual) || 0, isi: i.satuanjual === i.kodesatuan ? 1 : Number(i.konversi) || 1,
      }));
      if (lihat) return { header, detail, kembali: Math.max(0, sisa) };
      transaksi.set(notrans, { header, detail });
      return { notrans, total: totaltrans, kembali: Math.max(0, sisa), poin: 0 };
    }
    case "list_transaksi": {
      const out: Row[] = [];
      for (const { header } of transaksi.values()) {
        if (!a.kode || header.kode === a.kode) out.push(header);
      }
      // Nota contoh supaya layar retur bisa dicoba tanpa menjual dulu; isinya di get_retur_sumber.
      if (a.kode === "TJ") out.push({ notrans: "TJ2611-90001", kode: "TJ", tgltrans: "2026-11-23", kontak: "Tunai", namakontak: "Tunai", namakasir: user.namakaryawan, totaltrans: 786000, sisa: 0, carabayar: "Tunai" });
      return out;
    }
    case "get_transaksi":
      return transaksi.get(String(a.notrans)) ?? { header: { notrans: a.notrans, tgltrans: "2026-11-23", namapelanggan: "Tunai", namakasir: user.namakaryawan, jmltrans: 0, totaltrans: 0, jmlbayar: 0, sisa: 0 }, detail: [] };
    case "save_order": {
      const inp = a.input ?? {};
      const kode = inp.jual ? "SO" : "PO";
      const tgl = String(inp.tgl ?? "2026-11-23");
      const notrans = inp.notrans || `${kode}${tgl.slice(2, 4)}${tgl.slice(5, 7)}-${String(nomor++).padStart(5, "0")}`;
      const items: Row[] = Array.isArray(inp.items) ? inp.items : [];
      const jmltrans = items.reduce((s, i) => s + Number(i.jmljual) * Number(i.harga), 0);
      const pel = pelanggan.find((p) => p.kodepelanggan === inp.kodepelanggan);
      const pem = pemasok.find((p) => p.kodepemasok === inp.kodepemasok);
      const header = {
        notrans, kode, tglorder: tgl, status: 0, jmltrans, jmlbayar: Number(inp.dp ?? 0),
        kodepelanggan: inp.kodepelanggan ?? "", namapelanggan: pel?.namapelanggan ?? "Tunai",
        kodepemasok: inp.kodepemasok ?? "", namapemasok: pem?.namapemasok ?? "Tunai",
        kontak: inp.jual ? (pel?.namapelanggan ?? "Tunai") : (pem?.namapemasok ?? "Tunai"),
        kasir: user.namakaryawan, namakasir: user.namakaryawan, catatan: inp.catatan ?? "",
      };
      const detail = items.map((i, n) => ({ ...i, nourut: n + 1, hrgterjual: Number(i.harga) || 0, subtotal: Number(i.jmljual) * Number(i.harga) }));
      orders.set(notrans, { header, detail, jual: !!inp.jual });
      return { notrans, total: jmltrans };
    }
    case "list_order":
      return [...orders.values()].filter((o) => o.jual === !!a.jual).map((o) => o.header);
    case "get_order":
      return orders.get(String(a.notrans)) ?? { header: {}, detail: [] };
    case "delete_order":
      orders.delete(String(a.notrans)); return null;
    case "save_pending": {
      const inp = a.input ?? {};
      const tgl = String(inp.tgl ?? "2026-11-23");
      const nopending = inp.nopending || `TP${tgl.slice(2, 4)}${tgl.slice(5, 7)}-${String(nomor++).padStart(5, "0")}`;
      const items: Row[] = Array.isArray(inp.items) ? inp.items : [];
      const jmltrans = items.reduce((s, i) => s + Number(i.jmljual) * Number(i.harga), 0);
      const pel = pelanggan.find((p) => p.kodepelanggan === inp.kodepelanggan);
      const header = { nopending, tgltrans: tgl, kodepelanggan: inp.kodepelanggan ?? "", kontak: pel?.namapelanggan ?? "Tunai", kasir: user.namakaryawan, jmltrans, catatan: inp.catatan ?? "" };
      const detail = items.map((i, n) => ({ ...i, nourut: n + 1, hrgterjual: Number(i.harga) || 0 }));
      pendings.set(nopending, { header, detail });
      return { nopending, total: jmltrans };
    }
    case "list_pending":
      return [...pendings.values()].map((p) => p.header);
    case "get_pending":
      return pendings.get(String(a.nopending)) ?? { header: {}, detail: [] };
    case "delete_pending": case "pending_selesai":
      pendings.delete(String(a.nopending)); return null;

    /* ---- Retur & Pelunasan ---- */
    case "get_retur_sumber": {
      const t = transaksi.get(String(a.notrans));
      if (t) return { header: t.header, detail: t.detail, piutang_terbuka: 0, faktor: 1 - Number(t.header.diskonnilai) / (Number(t.header.jmltrans) || 1) };
      return {
        header: { notrans: a.notrans, tgltrans: "2026-11-23", namakontak: "Tunai", namasales: "" },
        detail: [{ nourut: 1, kodebarang: "B001", namabarang: "Beras Pandan Wangi 5 kg", satuanjual: "SAK", kodesatuan: "SAK", isi: 1, jmljual: 2, jmlretur: 0, sisa: 2, hrgterjual: 78000, disknilai: 0 },
          { nourut: 2, kodebarang: "B002", namabarang: "Minyak Goreng Sawit 2 L", satuanjual: "DUS", kodesatuan: "BTL", isi: 6, jmljual: 3, jmlretur: 1, sisa: 2, hrgterjual: 210000, disknilai: 0 }],
        piutang_terbuka: 0, faktor: 1,
      };
    }
    case "save_retur_jual": case "save_retur_beli": case "save_retur_beli_barang": {
      const notrans = `RJ2611-${String(nomor++).padStart(5, "0")}`;
      return { notrans, total: 78000, dipotong: 0, kas: 78000 };
    }
    case "kartu_kontak":
      return a.jenis === "Piutang" ? pelanggan : pemasok;
    case "kartu_list":
      return a.jenis === "Piutang"
        ? piutangKartu.filter((k) => !a.kode || k.kodepelanggan === a.kode)
        : hutangKartu.filter((k) => !a.kode || k.kodepemasok === a.kode);
    case "save_pelunasan":
      return { total: Number(a.input?.nominal ?? 0), jumlah: 1, kas: Number(a.input?.nominal ?? 0) };

    /* ---- Inventori & Promo ---- */
    case "save_stok_awal": case "save_opname": case "save_opname_stok":
      return { notrans: `OP2611-${String(nomor++).padStart(5, "0")}`, jumlah: (a.items ?? []).length };
    case "promo_list":
      return promoStore[String(a.jenis ?? "diskon")] ?? [];
    case "promo_save": {
      const j = String(a.jenis ?? "diskon");
      const data: Row[] = Array.isArray(a.data) ? a.data : [];
      promoStore[j] = data.map((d, idx) => {
        const b = barang.find((x) => x.kodebarang === d.kodebarang);
        const bn = barang.find((x) => x.kodebarang === d.kodebonus);
        return { ...d, bid: d.bid ?? idx + 1, namabarang: b?.namabarang ?? d.kodebarang, hrgnormal: b?.hrgjual ?? 0, namabonus: bn?.namabarang ?? "" };
      });
      return { jumlah: data.length };
    }
    case "promo_delete": {
      const j = String(a.jenis ?? "diskon");
      promoStore[j] = (promoStore[j] ?? []).filter((x) => x.bid !== a.bid);
      return null;
    }

    /* ---- Keuangan & Poin ---- */
    case "kas_kategori":
      return ["Penjualan Barang Dagang", "Biaya Operasional", "Biaya Gaji, Upah, dll", "Pendapatan Diluar Usaha", "Modal Awal"];
    case "kas_list": {
      const masuk = kasRows.reduce((s, r) => s + Number(r.masuk), 0);
      const keluar = kasRows.reduce((s, r) => s + Number(r.keluar), 0);
      return { rows: kasRows, masuk, keluar, kas: masuk - keluar };
    }
    case "kas_save": {
      const inp = a.input ?? {};
      const idkas = kasRows.length + 1;
      const nokas = `KS2611-${String(idkas).padStart(5, "0")}`;
      const prevSaldo = kasRows[kasRows.length - 1]?.saldo ?? 0;
      const saldo = prevSaldo + Number(inp.masuk ?? 0) - Number(inp.keluar ?? 0);
      kasRows.push({
        idkas, nokas, tglkas: inp.tgl, noreftrans: inp.noref || "-", jenis: inp.jenis, kategori: inp.kategori,
        namakaryawan: user.namakaryawan, namakontak: "-", keterangan: inp.ket, masuk: Number(inp.masuk ?? 0), keluar: Number(inp.keluar ?? 0), saldo,
      });
      return { idkas, nokas };
    }
    case "kas_delete": {
      const idx = kasRows.findIndex((r) => r.idkas === a.idkas);
      if (idx >= 0) kasRows.splice(idx, 1);
      return null;
    }
    case "poin_member": {
      const p = pelanggan.find((x) => x.kodepelanggan.toUpperCase() === String(a.kode ?? "").toUpperCase()) ?? pelanggan[0];
      return { kodepelanggan: p.kodepelanggan, namapelanggan: p.namapelanggan, poin: Number(p.poin) || 0 };
    }
    case "poin_histori":
      return poinHistori;
    case "poin_tukar": {
      const p = pelanggan.find((x) => x.kodepelanggan === a.kode);
      if (p) p.poin = Math.max(0, Number(p.poin) - Number(a.jumlah || 0));
      return { notukar: `TP2611-${String(nomor++).padStart(5, "0")}`, poin: p?.poin ?? 0 };
    }
    case "poin_koreksi": {
      const p = pelanggan.find((x) => x.kodepelanggan === a.kode);
      if (p) p.poin = Number(a.poinBaru || 0);
      return { notukar: `TK2611-${String(nomor++).padStart(5, "0")}`, poin: p?.poin ?? 0 };
    }

    /* ---- Database, Alat & Impor ---- */
    case "db_info":
      return { path: lokasiMock.path, ukuran: 524288, folder_backup: "C:\\Users\\Toko\\AppData\\Roaming\\KasirJet\\backup", saran_lokasi: lokasiMock.path.startsWith("C:") ? "D:\\KasirJet" : null };
    /* Lokasi data toko: ?simulasiData=c (data di drive Windows), ada (pilihan awal menemukan data; pakai dengan simulasiPusat=awal), hilang atau hilang-temu. */
    case "db_lokasi_periksa": return { folder: String(a.folder), data: String(a.folder).includes("Lain") ? dataMock[0] : null };
    case "db_pindah_lokasi": return (async () => { await new Promise((r) => setTimeout(r, 1500)); lokasiMock.path = `${a.folder}\\tokopro.db`; return { folder: a.folder, cadangan: "C:\\Users\\Toko\\AppData\\Roaming\\KasirJet\\backup\\sebelum-pindah-lokasi-20261225-080000.db" }; })();
    case "db_pakai_lokasi": lokasiMock.path = `${a.folder}\\tokopro.db`; return { folder: a.folder, cadangan: null };
    case "lokasi_awal": return { data: simData === "ada" ? dataMock : [], saran: "D:\\KasirJet" };
    case "lokasi_awal_simpan": lokasiMock.path = "D:\\KasirJet\\tokopro.db"; return "D:\\KasirJet";
    case "lokasi_awal_pakai": lokasiMock.path = `${a.folder}\\tokopro.db`; pusatKomputer.perluPilihan = false; return { pusat: false, izinWindows: null };
    case "lokasi_hilang_cari": return { data: simData === "hilang-temu" ? dataMock.slice(1) : [], folderBackup: "C:\\Users\\Toko\\AppData\\Roaming\\KasirJet\\backup" };
    case "lokasi_hilang_coba": throw "Data toko di D:\\KasirJet masih belum bisa dibuka. Pastikan drive itu terpasang, lalu coba lagi.";
    case "lokasi_hilang_pakai": lokasiMock.path = `${a.folder}\\tokopro.db`; lokasiMock.hilang = null; return null;
    case "lokasi_hilang_pulihkan": lokasiMock.hilang = null; return null;
    case "db_daftar_backup":
      return [
        { nama: "backup-2026-11-22.db", path: "/Users/tokopro/Backup/backup-2026-11-22.db", ukuran: 512000, waktu: "22/11/2026 18:00" },
        { nama: "backup-2026-11-21.db", path: "/Users/tokopro/Backup/backup-2026-11-21.db", ukuran: 498000, waktu: "21/11/2026 18:00" },
      ];
    case "db_backup": case "backup_otomatis":
      return { path: "/Users/tokopro/Backup/backup-2026-11-23.db", ukuran: 524288 };
    case "db_cek":
      return { ok: true, masalah: [] };
    case "db_perbaiki": case "db_restore":
      return { cadangan: "/Users/tokopro/Backup/sebelum-perbaikan.db" };
    case "alat_item_hapus":
      return [
        { kunci: "jual", nama: "Transaksi Penjualan" },
        { kunci: "beli", nama: "Transaksi Pembelian" },
        { kunci: "opname", nama: "Stok Opname" },
        { kunci: "stokawal", nama: "Stok Awal" },
        { kunci: "piutang", nama: "Data Piutang" },
        { kunci: "hutang", nama: "Data Hutang" },
        { kunci: "kas", nama: "Transaksi Kas" },
        { kunci: "barang", nama: "Master Barang" },
        { kunci: "pelanggan", nama: "Master Pelanggan" },
        { kunci: "pemasok", nama: "Master Supplier" },
      ];
    case "alat_hitung_kas":
      return { berubah: 0 };
    case "alat_hitung_stok": case "alat_sinkron_harga_beli":
      return { berubah: 0, cadangan: "/Users/tokopro/Backup/cadangan.db" };
    case "alat_sinkron_jual": case "alat_hapus_transaksi":
      return { dihapus: 0, cadangan: "/Users/tokopro/Backup/cadangan.db" };
    case "batalkan_nota": {
      const no = String(a.notrans).replace("TB", "TJ");
      const r = NOTA_CONTOH.find((x) => x.notrans === no);
      if (!r) throw `Nota ${a.notrans} tidak ditemukan. Mungkin sudah dibatalkan sebelumnya.`;
      for (let i = NOTA_CONTOH.length - 1; i >= 0; i--) if (NOTA_CONTOH[i].notrans === no) NOTA_CONTOH.splice(i, 1);
      notaBatal.push({ tgl: tglGeser(0), jam: "14:05:00", notrans: a.notrans, namakaryawan: user.namakaryawan, keterangan: `Penjualan ${String(r.tgltrans).split("-").reverse().join("/")}, Rp ${Number(r.totaltrans).toLocaleString("id-ID")}. Alasan: ${a.alasan}` });
      return { notrans: a.notrans, cadangan: "/Users/tokopro/Backup/sebelum-batal-nota.db" };
    }
    case "alat_daftar_transaksi":
      return [...transaksi.values()].map((t) => ({ ...t.header, kunci: t.header.notrans }));
    case "alat_hapus_data":
      return { dihapus: {}, cadangan: "/Users/tokopro/Backup/cadangan.db" };
    case "alat_sql":
      return { kolom: ["kodebarang", "namabarang", "stokakhir"], baris: barang.slice(0, 5).map((b) => [b.kodebarang, b.namabarang, b.stokakhir]), terpotong: false, cadangan: null };
    case "impor_jenis":
      return [
        { kunci: "barang", nama: "Data Barang" },
        { kunci: "updatebarang", nama: "Update Data Barang" },
        { kunci: "stokbarang", nama: "Update Stok Barang" },
        { kunci: "pelanggan", nama: "Data Pelanggan" },
        { kunci: "pemasok", nama: "Data Supplier" },
      ];
    case "impor_baca":
      return { kolom: ["kodebarang", "namabarang", "hrgbeli", "hrgjual"], judul: ["KODE", "NAMA", "HRGBELI", "HRGJUAL"], baris: [["B007", "Kecap Manis 520ml", "18000", "21000"]], jumlah: 1, wajib_hilang: [], tidak_dikenal: [], diabaikan: a.jenis === "updatebarang" ? ["STOKAWAL"] : [] };
    case "impor_contoh":
      return "/Users/tokopro/Documents/Contoh Data Barang.xlsx";
    case "impor_proses":
      return { jumlah: 1, cadangan: "/Users/tokopro/Backup/sebelum-impor.db", notrans: "OP2611-00001" };

    /* ---- Dashboard, Notifikasi, Laporan & Berkas ---- */
    case "dashboard": case "dashboard_data":
      return {
        rata_jual: 1850000, rata_laba: 340000, hari_jual: 2450000, hari_laba: 465000,
        penjualan15: [1650, 1920, 1750, 2100, 2300, 2620, 0, 1700, 1880, 1790, 2050, 2240, 2710, 1960]
          .map((v, i) => ({ tgl: tglGeser(i - 14), total: v * 1000 })).filter((r) => r.total > 0),
        per_hari: [
          { hari: 1, total: 1800000 }, { hari: 2, total: 1950000 }, { hari: 3, total: 1700000 },
          { hari: 4, total: 2100000 }, { hari: 5, total: 2250000 }, { hari: 6, total: 2600000 }, { hari: 0, total: 2400000 },
        ],
        laba30: [310, 355, 320, 390, 430, 482, 0, 315, 348, 330, 380, 415, 500, 362]
          .map((v, i) => ({ tgl: tglGeser(i - 14), total: v * 1000 })).filter((r) => r.total > 0),
        laba_bulan: [
          { bulan: "2026-08", total: 8400000 }, { bulan: "2026-09", total: 9100000 },
          { bulan: "2026-10", total: 9850000 }, { bulan: "2026-11", total: 10200000 },
        ],
        pelanggan: [
          { nama: "Warung Pak Budi", total: 4850000 },
          { nama: "Bu Siti", total: 3200000 },
          { nama: "Toko Berkah", total: 2150000 },
          { nama: "Ibu Rahma", total: 1450000 },
          { nama: "Pak Dedi", total: 980000 },
        ],
        piutang: piutangKartu.map((k) => ({ kode: k.kodepelanggan, nama: k.namapelanggan, piutang: k.kekurangan })),
      };
    case "notifikasi":
      // Sama dengan backend: piutang belum lunas yang jatuh temponya sampai tanggal ini.
      return { piutang_jatuh_tempo: piutangKartu.filter((k) => k.kekurangan > 0 && String(k.jthtempo) <= String(a.tgl ?? tglGeser(0))).length };
    case "laporan_data":
      return contohLaporan(String(a.jenis ?? ""), (a.filter ?? {}) as Record<string, string>);
    case "laporan_pembelian": case "laporan_stok": case "laporan_kas": case "laporan_piutang":
      return [];
    case "laporan_penjualan":
      return { rows: [], terlaris: [] };
    case "ekspor_nama":
      return `/Users/tokopro/Documents/${a.nama ?? "ekspor"}-2026-11-23.${a.ext ?? "csv"}`;
    case "simpan_xlsx_laporan":
      console.info("[tauriMock] simpan_xlsx_laporan", a);
      return String(a.path ?? "");
    case "simpan_file": case "simpan_xlsx": case "simpan_laporan": case "foto_simpan":
      return String(a.path ?? "/Users/tokopro/Documents/file");
    case "baca_gambar": case "foto_baca":
      return null;
    case "foto_hapus":
      return true;
    /* ---- Pindah dari Toko Pro lama ---- */
    case "lama_cari":
      return {
        kandidat: [
          { path: "C:\\TokoPro\\Data\\DATAPOS.FDB", jenis: "fdb", ukuran: 48234496, waktu: "22/11/2026 17:45" },
          { path: "D:\\Backup Toko\\DATAPOS-2026-10-31.fdk", jenis: "fdk", ukuran: 9437184, waktu: "31/10/2026 20:10" },
        ],
        firebird: { ada: true, lokasi: "C:\\Program Files\\Firebird\\fbclient.dll" },
        data_sekarang: { barang: 0, transaksi: 0 },
      };
    case "lama_pindahkan": {
      const tabel = [["mdbarang", "Barang", 1284], ["mdpelanggan", "Pelanggan", 96], ["mdpemasok", "Supplier", 18], ["tjual", "Penjualan", 15230], ["tstok", "Stok", 4120], ["tkas", "Kas", 842], ["mduser", "Pengguna", 4]] as const;
      return (async () => {
        const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms));
        await emit("pindah-lama", { tahap: "salin", ke: 0, dari: 1 });
        await tunggu(400);
        for (let i = 0; i < tabel.length; i++) {
          await emit("pindah-lama", { tahap: "baca", tabel: tabel[i][0], nama: tabel[i][1], ke: i + 1, dari: tabel.length, jumlah: tabel[i][2] });
          await tunggu(250);
        }
        await emit("pindah-lama", { tahap: "selesai", ke: tabel.length, dari: tabel.length });
        return {
          hasil: tabel.map(([t, nama, jumlah]) => ({ tabel: t, nama, jumlah })),
          cadangan: "/Users/tokopro/Backup/sebelum-pindah-2026-11-23.db",
          peringatan: ["Dua barang punya kode yang sama. Yang kedua diberi akhiran -2."],
          instalasi: !/fdk$/i.test(String(a.file)), foto: { tersalin: 312, tidakCocok: 4, gagal: 0 }, sandiSementara: ["rina"],
        };
      })();
    }
    default:
      console.info(`[tauriMock] perintah "${cmd}" belum ditiru`, a);
      return null;
  }
}, { shouldMockEvents: true });

/* ---- Data contoh layar Laporan (penjualan, pembelian, laba rugi November 2026). `?simulasiLaporan=60` mengulang notanya 60 kali untuk mencoba laporan yang panjang. ---- */
const NOTA_CONTOH: Row[] = (() => {
  const hasil: Row[] = [];
  const pelanggan = [["", "Tunai"], ["P001", "Bu Siti"], ["P002", "Warung Pak Budi"], ["", "Tunai"]];
  const ulang = Number(param.get("simulasiLaporan")) || 1;
  const barang = [["B001", "Beras Pandan Wangi 5 kg", "SAK", 78000, 70000], ["B002", "Minyak Goreng Sawit 2 L", "BTL", 36500, 33000], ["B003", "Gula Pasir Putih 1 kg", "PCS", 17500, 15500]] as const;
  for (let d = 1; d <= 28; d++) {
    const tgl = `2026-11-${String(d).padStart(2, "0")}`;
    for (let k = 0; k < (2 + (d % 3)) * ulang; k++) {
      const notrans = `TJ2611-${String(d * 10 * ulang + k).padStart(5, "0")}`;
      const isi = barang.slice(0, 1 + ((d + k) % 3)).map(([kode, nama, sat, jual, beli], i) => {
        const jml = 1 + ((d + i) % 3);
        return { kodebarang: kode, namabarang: nama, satuanjual: sat, jmljual: jml, hrgterjual: jual, hrgbelij: beli, subtotal: jual * jml, keuntungansubtotal: (jual - beli) * jml };
      });
      const total = isi.reduce((s, x) => s + x.subtotal, 0);
      const kasir = k % 2 ? ["K002", "Rina Kasir"] : ["K001", "Administrator"];
      for (const x of isi) {
        hasil.push({
          notrans, tgltrans: tgl, kodekasir: kasir[0], namakasir: kasir[1], kodepelanggan: pelanggan[(d + k) % 4][0], namapelanggan: pelanggan[(d + k) % 4][1], kodesales: k % 2 ? "K002" : "", namasales: k % 2 ? "Rina Kasir" : "",
          totaltrans: total, jmlbayar: total, diskonnilai: 0, biaya: 0, sisa: 0, catatan: "", laba: isi.reduce((s, y) => s + y.keuntungansubtotal, 0), ...x,
        });
      }
    }
  }
  return hasil;
})();

const notaBatal: Row[] = [];

function contohLaporan(jenis: string, f: Record<string, string>): Row[] {
  const cocok = NOTA_CONTOH.filter((r) => (!f.dari || String(r.tgltrans) >= f.dari) && (!f.sampai || String(r.tgltrans) <= f.sampai)
    && (!f.kasir || r.kodekasir === f.kasir) && (!f.pelanggan || r.kodepelanggan === f.pelanggan) && (!f.sales || r.kodesales === f.sales)
    && (!f.kode || r.kodebarang === f.kode) && (!f.notrans || String(r.notrans).includes(f.notrans)));
  const perNota = [...new Map(cocok.map((r) => [r.notrans, r])).values()];
  switch (jenis) {
    case "jual_detil": case "lr_detil": case "jual_barang": return cocok;
    case "jual_head": case "jual_sales": case "lr_head": return perNota;
    case "beli_head": case "beli_detil":
      return (jenis === "beli_head" ? perNota : cocok).map((r) => ({ ...r, notrans: String(r.notrans).replace("TJ", "TB"), kodepemasok: "S001", namapemasok: "CV Sumber Rejeki" }));
    case "piutang": return piutangKartu.map((r) => ({ ...r, kodekontak: r.kodepelanggan })).sort((a, b) => (a.kodekontak < b.kodekontak ? -1 : 1));
    case "opname": return barang.slice(0, 3).map((b, i) => ({ notrans: "OP2611-00001", tgltrans: "2026-11-20", tgllap: "2026-11-20", namakasir: "Administrator", namakaryawan: "Administrator", kodebarang: b.kodebarang, namabarang: b.namabarang, kodesatuan: b.kodesatuan, stokasal: 10, selisih: i - 1 }));
    case "nota_batal": return notaBatal.filter((r) => (!f.dari || r.tgl >= f.dari) && (!f.sampai || r.tgl <= f.sampai));
    default: return [];
  }
}
