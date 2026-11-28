import {
  ChartColumnIcon, CircleHelpIcon, HouseIcon, LogOutIcon, type LucideIcon, PackageIcon, PowerIcon,
  SettingsIcon, ShoppingCartIcon, TruckIcon, WalletIcon, WarehouseIcon,
} from "lucide-react";
import menuData from "./menu.json";
import type { MasterTable } from "../api";
import type { Tab } from "../pages/Laporan";
import { SUSUNAN } from "../pages/laporan/defs";

export type Page = "panduan" | "keuangan" | "database" | "alat" | "poin" | "nontunai" | "stokawal" | "barcode" | "pricetag" | "katalog" | "promodiskon" | "promobonus" | "promopdp" | "home" | "jual" | "beli" | "orderjual" | "orderbeli" | "opname" | "master" | "satuan" | "kelompok" | "kategori" | "laporan" | "pengaturan" | "pengguna" | "returjual" | "returbeli" | "returbelibrg" | "piutang" | "hutang";

/** `menus`: hanya pada pilihan Laporan di menu header; namamenu laporan asli yang dicakup pilihan itu. */
export interface MenuNode { id: string; nama: string; caption: string; children: MenuNode[]; menus?: string[] }

/** Menu aplikasi lama yang sengaja dihilangkan (registrasi/aktivasi lisensi). */
export const MENU_SEMBUNYI: ReadonlySet<string> = new Set(["mnBantuanRegistrasi"]);

/** Menu yang paling sering dipakai ditaruh paling atas di grupnya (di aplikasi lama, Order ada di atas Transaksi). */
const MENU_DULUAN: ReadonlySet<string> = new Set(["mnTRTrPenjualan", "mnTRTransPembelian"]);

function saringMenu(nodes: MenuNode[]): MenuNode[] {
  const hasil = nodes.flatMap((n) => {
    if (MENU_SEMBUNYI.has(n.nama)) return [];
    if (!n.children.length) return [n];
    const children = saringMenu(n.children);
    return children.length ? [{ ...n, children }] : [];
  });
  return [...hasil.filter((n) => MENU_DULUAN.has(n.nama)), ...hasil.filter((n) => !MENU_DULUAN.has(n.nama))];
}

/** Pohon menu asli (namamenu dan idmenu sama dengan tabel MDMENU). Dasar hak akses. */
export const MENU = saringMenu(menuData as MenuNode[]);

/** Daun di bawah satu node, per namamenu. */
function daunMenu(n: MenuNode, m = new Map<string, MenuNode>()): Map<string, MenuNode> {
  if (!n.children.length) m.set(n.nama, n);
  n.children.forEach((c) => daunMenu(c, m));
  return m;
}

/**
 * Menu Laporan disusun seperti layar Laporan (`SUSUNAN`): kelompok lama, lalu satu pilihan per laporan.
 * - "header": pilihan laporan membawa `menus`; Rincian (Harian, Bulanan, ...) dipilih di layarnya.
 * Kelompok yang isinya satu laporan (Laba Rugi) tidak dibuat bertingkat dua.
 * - "akses": daun tetap menu asli (idmenu yang disimpan di hak akses), dikelompokkan per laporan dengan nama rinciannya.
 */
function susunLaporan(menu: MenuNode[], mode: "header" | "akses"): MenuNode[] {
  return menu.map((root) => {
    if (root.nama !== "mnLaporan") return root;
    const daun = daunMenu(root);
    const children = SUSUNAN.map((k): MenuNode => {
      const isi = k.laporan.map((j): MenuNode => {
        const asli = j.rincian.map((r) => daun.get(r.menu)).filter((x): x is MenuNode => !!x);
        if (mode === "header") return { id: `lap:${j.id}`, nama: `lap:${j.id}`, caption: j.judul, children: [], menus: j.rincian.map((r) => r.menu) };
        if (asli.length === 1) return { ...asli[0], caption: j.judul };
        return { id: `lap:${j.id}`, nama: `lap:${j.id}`, caption: j.judul, children: asli.map((n) => ({ ...n, caption: j.rincian.find((r) => r.menu === n.nama)?.label ?? n.caption })) };
      });
      if (isi.length === 1) return { ...isi[0], caption: k.judul };
      return { id: `lap:g:${k.judul}`, nama: `lap:g:${k.judul}`, caption: k.judul, children: isi };
    });
    return { ...root, children };
  });
}

/** Menu di header: sama dengan MENU, tetapi Laporan ringkas (satu pilihan per laporan). */
export const MENU_HEADER = susunLaporan(MENU, "header");
/** Pohon di layar Hak Akses: daunnya MENU asli, cabang Laporan disusun seperti layar Laporan. */
export const MENU_AKSES = susunLaporan(MENU, "akses");

export interface Target { page: Page; tab?: MasterTable | Tab }

/** Menu yang diawali garis pemisah, seperti di menu aplikasi lama. */
export const SEP_BEFORE: ReadonlySet<string> = new Set([
  "mnMDDataSupplier", "mnTRReturJual", "mnTRReturBeliPerTrans", "mnTRPelunasanHutang", "mnInvCetakBarcode", "mnInvPromoJual",
]);

/** Menu asli (kolom namamenu) ke halaman yang sudah ada. */
export const TARGETS: Record<string, Target> = {
  mnMDDataBarang: { page: "master", tab: "mdbarang" },
  mnMDDataKelompok: { page: "kelompok" },
  mnMDDataKategori: { page: "kategori" },
  mnMDDataSatuan: { page: "satuan" },
  mnMDDataSupplier: { page: "master", tab: "mdpemasok" },
  mnMDDataPelanggan: { page: "master", tab: "mdpelanggan" },
  mnMDDataKaryawan: { page: "master", tab: "mdkaryawan" },
  mnMDDataJenisNonTunai: { page: "nontunai" },
  mnTRTrPenjualan: { page: "jual" },
  mnTRPelunasanPiutang: { page: "piutang" },
  mnTRReturJual: { page: "returjual" },
  mnTRReturBeliPerTrans: { page: "returbeli" },
  mnTRReturBeliperBarang: { page: "returbelibrg" },
  mnTRTransPembelian: { page: "beli" },
  mnTROrderJual: { page: "orderjual" },
  mnTROrderPembelian: { page: "orderbeli" },
  mnTRPelunasanHutang: { page: "hutang" },
  mnInvStokOpname: { page: "opname" },
  mnInvStokAwal: { page: "stokawal" },
  mnInvCetakBarcode: { page: "barcode" },
  mnInvCetakPriceTag: { page: "pricetag" },
  mnInvKatalogBrg: { page: "katalog" },
  mnInvPromoJual: { page: "promodiskon" },
  mnInvPromoBonus: { page: "promobonus" },
  mnLapPenjualanDetil: { page: "laporan", tab: "penjualan" },
  mnLapPenjualanHarian: { page: "laporan", tab: "penjualan" },
  mnLapPenjualanBulanan: { page: "laporan", tab: "penjualan" },
  mnLapPenjualanBarang: { page: "laporan", tab: "penjualan" },
  mnLapPenjualanPiutang: { page: "laporan", tab: "piutang" },
  mnLapPembelianDetil: { page: "laporan", tab: "pembelian" },
  mnLapPembelianHarian: { page: "laporan", tab: "pembelian" },
  mnLapPembelianBualanan: { page: "laporan", tab: "pembelian" },
  mnLapPembelianSupplier: { page: "laporan", tab: "pembelian" },
  mnLapPembelianHutang: { page: "laporan", tab: "hutang" },
  mnLapInvStok: { page: "laporan", tab: "stok" },
  mnLapInvBrgDetil: { page: "laporan", tab: "stok" },
  mnLapInvMax: { page: "laporan", tab: "stok" },
  mnLapInvMin: { page: "laporan", tab: "stok" },
  mnLapLRKas: { page: "laporan", tab: "kas" },
  mnLapLRPerTrans: { page: "laporan", tab: "labarugi" },
  mnLapLRHarian: { page: "laporan", tab: "labarugi" },
  mnLapLRBulanan: { page: "laporan", tab: "labarugi" },
  mnLapPenjualanOrder: { page: "laporan", tab: "lain" },
  mnLapPembelianOrder: { page: "laporan", tab: "lain" },
  mnLapPenjualanSales: { page: "laporan", tab: "lain" },
  mnLapPenjualanRetur: { page: "laporan", tab: "lain" },
  mnLapPembelianRetur: { page: "laporan", tab: "lain" },
  mnLapPenjualanPelunasan: { page: "laporan", tab: "lain" },
  mnLapPembelianPelunasan: { page: "laporan", tab: "lain" },
  mnLapInvTerlaris: { page: "laporan", tab: "lain" },
  mnLapInvOmset: { page: "laporan", tab: "lain" },
  mnLapInvStokOpname: { page: "laporan", tab: "lain" },
  mnKeuangan: { page: "keuangan" },
  mnPengaturanDatabase: { page: "database" },
  mnPengaturanAlat: { page: "alat" },
  mnPengaturanProgram: { page: "pengaturan" },
  mnPengaturanPengguna: { page: "pengguna" },
  mnBantuanPanduan: { page: "panduan" },
};

/**
 * Hanya dialog kecil (Pengaturan Database) yang tampil sebagai modal;
 * layar kerja lainnya tampil full-size memenuhi ruang kerja utama.
 */
export const DIALOG_FORM: Partial<Record<Page, string>> = {
  database: "FrmZDatabase",
};
export const isDialog = (p: Page) => p in DIALOG_FORM;

/** Halaman dan tab laporan yang boleh dibuka kasir. */
export const KASIR_PAGES: Page[] = ["home", "jual", "keuangan", "laporan", "pengaturan", "panduan"];
export const KASIR_LAPORAN: string[] = ["penjualan", "stok"];

/**
 * Apakah menu boleh dibuka. `ditolak` = menu yang dimatikan di Hak Akses pengguna (dimuat saat masuk);
 * kasir tetap dibatasi aturan halaman kasir di atas.
 */
export function allowedFor(kasir: boolean, node: MenuNode, ditolak?: ReadonlySet<string>): boolean {
  if (MENU_SEMBUNYI.has(node.nama)) return false;
  if (node.menus) return node.menus.some((m) => allowedFor(kasir, { id: m, nama: m, caption: "", children: [] }, ditolak));
  if (node.children.length) return node.children.some((c) => allowedFor(kasir, c, ditolak));
  if (ditolak?.has(node.nama)) return false;
  const t = TARGETS[node.nama];
  if (!kasir) return true;
  if (!t || !KASIR_PAGES.includes(t.page)) return false;
  return t.page !== "laporan" || KASIR_LAPORAN.includes(t.tab as string);
}

/**
 * Tombol bilah alat utama (tbMenu) dan menu yang dibukanya.
 * Ikon dari Lucide (sama dengan ikon lain di aplikasi), jadi mengganti ikon cukup mengganti satu nama di sini.
 */
export interface ToolBtn { key: string; caption: string; icon: LucideIcon; menu?: string; sepBefore?: boolean }
export const TOOLBAR: ToolBtn[] = [
  { key: "home", caption: "Home", icon: HouseIcon },
  { key: "logoff", caption: "Ganti Pengguna", icon: LogOutIcon },
  { key: "master", caption: "Master Data", icon: PackageIcon, menu: "mnMasterData", sepBefore: true },
  { key: "jual", caption: "Penjualan", icon: ShoppingCartIcon, menu: "mnTRPenjualan" },
  { key: "beli", caption: "Pembelian", icon: TruckIcon, menu: "mnTRPembelian" },
  { key: "inv", caption: "Inventori", icon: WarehouseIcon, menu: "mnInventori" },
  { key: "lap", caption: "Laporan", icon: ChartColumnIcon, menu: "mnLaporan" },
  { key: "keu", caption: "Keuangan", icon: WalletIcon, menu: "mnKeuangan" },
  { key: "atur", caption: "Pengaturan", icon: SettingsIcon, menu: "mnPengaturan", sepBefore: true },
  { key: "bantu", caption: "Bantuan", icon: CircleHelpIcon, menu: "mnBantuan" },
  { key: "keluar", caption: "Keluar", icon: PowerIcon, sepBefore: true },
];

/** Caption jendela anak untuk halaman tanpa pilihan menu (sama dengan caption form aslinya). */
export const DEFAULT_CAPTION: Record<Page, string> = {
  panduan: "Panduan Penggunaan",
  keuangan: "Transaksi Kas",
  database: "Pengaturan Database",
  alat: "Alat Bantu",
  poin: "Transaksi Penukaran Poin",
  nontunai: "Data Jenis Non Tunai",
  satuan: "Data Satuan",
  kelompok: "Data Kelompok",
  kategori: "Data Kategori",
  returjual: "Transaksi Retur Penjualan",
  returbeli: "Transaksi Retur Pembelian",
  returbelibrg: "Retur Pembelian per Barang",
  piutang: "Pelunasan Piutang",
  hutang: "Pelunasan Hutang",
  home: "Home",
  jual: "Transaksi Penjualan",
  beli: "Transaksi Pembelian",
  orderjual: "Order Penjualan",
  orderbeli: "Order Pembelian",
  opname: "Stok Opname",
  master: "Data Barang",
  laporan: "Laporan",
  pengaturan: "Pengaturan Program",
  pengguna: "Daftar Pengguna",
  stokawal: "Stok Awal",
  barcode: "Cetak Barcode",
  pricetag: "Cetak Price Tag",
  katalog: "Katalog Barang",
  promodiskon: "Data Barang Diskon",
  promobonus: "Data Barang Bonus",
  promopdp: "Data Barang Diskon PDP",
};
