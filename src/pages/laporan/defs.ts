/** Daftar laporan yang bisa dibuka dari menu Laporan dan dialog filter aslinya. */
export type Kind =
  | "jual_detil" | "jual_harian" | "jual_bulanan" | "jual_barang" | "piutang"
  | "beli_detil" | "beli_harian" | "beli_bulanan" | "beli_supplier" | "hutang"
  | "lr_trans" | "lr_harian" | "lr_bulanan" | "kas" | "lr_komparatif"
  | "stok" | "stok_detil" | "stok_max" | "stok_min"
  | "order_jual" | "order_beli" | "jual_sales" | "retur_jual" | "retur_beli"
  | "pelunasan_piutang" | "pelunasan_hutang" | "terlaris" | "omset" | "opname" | "nota_batal";

export interface LapDef { kind: Kind; form: string; title: string; jenis?: string }

/** Kunci = kolom NAMAMENU pada menu asli. */
export const LAPORAN: Record<string, LapDef> = {
  mnLapPenjualanDetil: { kind: "jual_detil", form: "FrmFilterPenjualan", title: "Daftar Transaksi Penjualan", jenis: "jual_detil" },
  mnLapPenjualanHarian: { kind: "jual_harian", form: "FrmFilterPenjualan", title: "Daftar Penjualan Harian", jenis: "jual_head" },
  mnLapPenjualanBulanan: { kind: "jual_bulanan", form: "FrmFilterPenjualan", title: "Daftar Penjualan Bulanan", jenis: "jual_head" },
  mnLapPenjualanBarang: { kind: "jual_barang", form: "FrmFilterTransaksiBarang", title: "Daftar Penjualan per Barang", jenis: "jual_barang" },
  mnLapPenjualanPiutang: { kind: "piutang", form: "FrmFilterPenjualanPiutang", title: "Daftar Piutang Penjualan", jenis: "piutang" },
  mnLapPembelianDetil: { kind: "beli_detil", form: "FrmFilterPembelian", title: "Transaksi Pembelian", jenis: "beli_detil" },
  mnLapPembelianHarian: { kind: "beli_harian", form: "FrmFilterPembelian", title: "Daftar Pembelian Harian", jenis: "beli_head" },
  mnLapPembelianBualanan: { kind: "beli_bulanan", form: "FrmFilterPembelian", title: "Daftar Pembelian Bulanan", jenis: "beli_head" },
  mnLapPembelianSupplier: { kind: "beli_supplier", form: "FrmFilterPembelian", title: "Daftar Pembelian per Supplier", jenis: "beli_head" },
  mnLapPembelianHutang: { kind: "hutang", form: "FrmFilterPembelianHutang", title: "Daftar Hutang Pembelian", jenis: "hutang" },
  mnLapInvStok: { kind: "stok", form: "FrmFilterBarang", title: "Daftar Barang" },
  mnLapInvBrgDetil: { kind: "stok_detil", form: "FrmFilterBarang", title: "Daftar Barang Detil" },
  mnLapInvMax: { kind: "stok_max", form: "FrmFilterBarang", title: "Daftar Barang di atas Stok Maksimum" },
  mnLapInvMin: { kind: "stok_min", form: "FrmFilterBarang", title: "Daftar Barang di bawah Stok Minimal" },
  mnLapPenjualanOrder: { kind: "order_jual", form: "FrmFilterPenjualan", title: "Order Penjualan", jenis: "order_jual" },
  mnLapPembelianOrder: { kind: "order_beli", form: "FrmFilterPembelian", title: "Order Pembelian", jenis: "order_beli" },
  mnLapPenjualanSales: { kind: "jual_sales", form: "FrmFilterPenjualan", title: "Daftar Penjualan per Sales", jenis: "jual_sales" },
  mnLapPenjualanRetur: { kind: "retur_jual", form: "FrmFilterPenjualan", title: "Retur Penjualan", jenis: "retur_jual" },
  mnLapPembelianRetur: { kind: "retur_beli", form: "FrmFilterPembelian", title: "Retur Pembelian", jenis: "retur_beli" },
  mnLapPenjualanPelunasan: { kind: "pelunasan_piutang", form: "FrmFilterPenjualanPiutang", title: "Daftar Pelunasan Piutang", jenis: "pelunasan_piutang" },
  mnLapPembelianPelunasan: { kind: "pelunasan_hutang", form: "FrmFilterPembelianHutang", title: "Daftar Pelunasan Hutang", jenis: "pelunasan_hutang" },
  mnLapInvTerlaris: { kind: "terlaris", form: "FrmFilterBarang", title: "Daftar Barang Terlaris", jenis: "terlaris" },
  mnLapInvOmset: { kind: "omset", form: "FrmFilterBarang", title: "Daftar Penjualan Barang dengan Omset Tertinggi", jenis: "omset" },
  mnLapInvStokOpname: { kind: "opname", form: "FrmFilterTransaksiBarang", title: "Daftar Stok Opname", jenis: "opname" },
  mnLapLRPerTrans: { kind: "lr_trans", form: "FrmFilterLabaRugi", title: "Daftar Laba Rugi per Transaksi", jenis: "lr_detil" },
  mnLapLRHarian: { kind: "lr_harian", form: "FrmFilterLabaRugi", title: "Daftar Laba Rugi Harian", jenis: "lr_head" },
  mnLapLRBulanan: { kind: "lr_bulanan", form: "FrmFilterLabaRugi", title: "Daftar Laba Rugi per Bulan", jenis: "lr_head" },
  // Baru di KasirJet (tidak ada di menu lama). Tanpa dialog filter: cukup rentang tanggal.
  mnLapNotaBatal: { kind: "nota_batal", form: "", title: "Daftar Nota Dibatalkan", jenis: "nota_batal" },
  mnLapLRKas: { kind: "lr_komparatif", form: "", title: "LABA RUGI KOMPARATIF", jenis: "lr_komparatif" },
};

/** Stok maksimum dan minimum aslinya hanya membandingkan stok akhir dengan batasnya (`stokakhir>stokmax`, `stokakhir<=stokmin`), tanpa saringan jenis. */
export const lewatBatas = (kind: Kind, r: Record<string, unknown>) =>
  kind === "stok_max" ? Number(r.stokakhir) > Number(r.stokmax) : kind === "stok_min" ? Number(r.stokakhir) <= Number(r.stokmin) : true;
/** Urutan asli: selisih stok terhadap batas, terbesar dahulu (maksimum) atau terkecil dahulu (minimum). */
export const selisihBatas = (kind: Kind, r: Record<string, unknown>) =>
  kind === "stok_max" ? Number(r.stokakhir) - Number(r.stokmax) : Number(r.stokakhir) - Number(r.stokmin);

/** Tab lama (sebelum menu asli dipakai) ke menu laporan yang setara. */
export const TAB_LAMA: Record<string, string> = {
  penjualan: "mnLapPenjualanDetil", pembelian: "mnLapPembelianDetil", stok: "mnLapInvStok",
  kas: "mnLapLRKas", piutang: "mnLapPenjualanPiutang", hutang: "mnLapPembelianHutang",
};

/**
 * Susunan layar Laporan: satu laporan = satu jenis data, dan "Rincian" memilih cara penyajiannya.
 * Tiap rincian tetap satu laporan asli (namamenu), jadi rumus, cetakan, dan hak akses per menu tidak berubah.
 * Nama rincian dan urutannya mengikuti menu Laporan lama, supaya pengguna lama langsung mengenalinya.
 */
export interface Rincian { menu: string; label: string }
export interface JenisLaporan { id: string; judul: string; rincian: Rincian[] }
export interface KelompokLaporan { judul: string; laporan: JenisLaporan[] }

export const SUSUNAN: KelompokLaporan[] = [
  { judul: "Data Penjualan", laporan: [
    { id: "jual", judul: "Penjualan", rincian: [
      { menu: "mnLapPenjualanDetil", label: "Detil" },
      { menu: "mnLapPenjualanHarian", label: "Harian" },
      { menu: "mnLapPenjualanBulanan", label: "Bulanan" },
      { menu: "mnLapPenjualanSales", label: "per Sales" },
      { menu: "mnLapPenjualanBarang", label: "per Barang" },
    ] },
    { id: "order_jual", judul: "Order Penjualan", rincian: [{ menu: "mnLapPenjualanOrder", label: "Order Penjualan" }] },
    { id: "retur_jual", judul: "Retur Penjualan", rincian: [{ menu: "mnLapPenjualanRetur", label: "Retur Penjualan" }] },
    { id: "piutang", judul: "Daftar Piutang", rincian: [{ menu: "mnLapPenjualanPiutang", label: "Daftar Piutang" }] },
    { id: "pelunasan_piutang", judul: "Daftar Pelunasan Piutang", rincian: [{ menu: "mnLapPenjualanPelunasan", label: "Daftar Pelunasan Piutang" }] },
    { id: "nota_batal", judul: "Nota Dibatalkan", rincian: [{ menu: "mnLapNotaBatal", label: "Nota Dibatalkan" }] },
  ] },
  { judul: "Data Pembelian", laporan: [
    { id: "beli", judul: "Pembelian", rincian: [
      { menu: "mnLapPembelianDetil", label: "Detil" },
      { menu: "mnLapPembelianHarian", label: "Harian" },
      { menu: "mnLapPembelianBualanan", label: "Bulanan" },
      { menu: "mnLapPembelianSupplier", label: "per Supplier" },
    ] },
    { id: "order_beli", judul: "Order Pembelian", rincian: [{ menu: "mnLapPembelianOrder", label: "Order Pembelian" }] },
    { id: "retur_beli", judul: "Retur Pembelian", rincian: [{ menu: "mnLapPembelianRetur", label: "Retur Pembelian" }] },
    { id: "hutang", judul: "Daftar Hutang", rincian: [{ menu: "mnLapPembelianHutang", label: "Daftar Hutang" }] },
    { id: "pelunasan_hutang", judul: "Daftar Pelunasan Hutang", rincian: [{ menu: "mnLapPembelianPelunasan", label: "Daftar Pelunasan Hutang" }] },
  ] },
  { judul: "Data Inventori", laporan: [
    { id: "stok", judul: "Stok Barang", rincian: [
      { menu: "mnLapInvStok", label: "Daftar Stok" },
      { menu: "mnLapInvBrgDetil", label: "Daftar Barang Detil" },
      { menu: "mnLapInvMax", label: "Stok Maksimum" },
      { menu: "mnLapInvMin", label: "Stok Minimum" },
    ] },
    { id: "peringkat", judul: "Penjualan Barang", rincian: [
      { menu: "mnLapInvTerlaris", label: "Barang Terlaris" },
      { menu: "mnLapInvOmset", label: "Omset Tertinggi" },
    ] },
    { id: "opname", judul: "Stok Opname", rincian: [{ menu: "mnLapInvStokOpname", label: "Stok Opname" }] },
  ] },
  { judul: "Laba Rugi", laporan: [
    { id: "lr", judul: "Laba Rugi", rincian: [
      { menu: "mnLapLRPerTrans", label: "per Transaksi" },
      { menu: "mnLapLRHarian", label: "Harian" },
      { menu: "mnLapLRBulanan", label: "Bulanan" },
      { menu: "mnLapLRKas", label: "Kas" },
    ] },
  ] },
];

const SEMUA_JENIS = SUSUNAN.flatMap((k) => k.laporan);
/** Laporan (jenis data) tempat sebuah namamenu berada. */
export const jenisDari = (menu: string): JenisLaporan | undefined => SEMUA_JENIS.find((j) => j.rincian.some((r) => r.menu === menu));
export const jenisById = (id: string): JenisLaporan | undefined => SEMUA_JENIS.find((j) => j.id === id);

/** Rincian terakhir yang dibuka per laporan, disimpan per komputer. Menu header membuka laporan di rincian ini. */
const KUNCI_RINCIAN = "tp:laporan:rincian";
export function rincianTerakhir(jenisId: string): string | undefined {
  try { return (JSON.parse(localStorage.getItem(KUNCI_RINCIAN) ?? "{}") as Record<string, string>)[jenisId]; } catch { return undefined; }
}
export function ingatRincian(jenisId: string, menu: string) {
  try {
    const m = JSON.parse(localStorage.getItem(KUNCI_RINCIAN) ?? "{}") as Record<string, string>;
    if (m[jenisId] === menu) return;
    m[jenisId] = menu;
    localStorage.setItem(KUNCI_RINCIAN, JSON.stringify(m));
  } catch { /* penyimpanan browser tidak tersedia; pilihan tidak diingat */ }
}

/** Laporan yang boleh dibuka kasir: penjualan dan stok. */
export const KASIR_BOLEH = new Set(["jual_detil", "jual_harian", "jual_bulanan", "jual_barang", "stok", "stok_detil", "stok_max", "stok_min"]);

/**
 * Kertas cetak tiap laporan. Semua laporan aslinya (ActiveReports) memakai A4 atau printer bawaan;
 * hanya Daftar Barang Detil (RptDaftarBarang2, lebar 370 mm) yang berorientasi mendatar.
 * Lebar cetak aslinya 205 mm di atas kertas 210 mm, jadi marginnya sangat tipis (dibulatkan ke 5 mm
 * karena printer tidak bisa mencetak sampai ke tepi).
 */
export interface KertasDef { ukuran: "A4"; arah: "portrait" | "landscape"; lebar: number; tinggi: number; margin: number }
export function kertasLaporan(kind: Kind): KertasDef {
  const mendatar = kind === "stok_detil";
  return { ukuran: "A4", arah: mendatar ? "landscape" : "portrait", lebar: mendatar ? 297 : 210, tinggi: mendatar ? 210 : 297, margin: 5 };
}
