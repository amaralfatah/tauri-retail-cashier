import type { NamaIkon } from "../components/IkonMenu";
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

/**
 * Isi tombol header disusun menurut pekerjaan, bukan jenis data (docs/rancangan-susunan-menu.md, Tahap 2).
 * Kunci = induk di menu.json; isi = kelompok pilihan (namamenu), tiap kelompok dipisah garis.
 * Garis dari menu aplikasi lama tetap dipakai (mis. sebelum Retur); pilihan yang pindah masuk kelompok sendiri di akhir.
 * Pilihan boleh berasal dari induk lain: objeknya tetap menu asli (idmenu sama), jadi hak akses yang tersimpan tetap berlaku.
 * Induk yang semua pilihannya pindah (mnMasterData) tidak tampil, tetapi tetap ada di mdmenu dan menu.json.
 * Memindah satu pilihan (mis. Data Karyawan ke Penjualan) cukup memindah namanya di sini; tombol aktif di header ikut sendiri.
 */
const SUSUNAN_MENU: Record<string, string[][]> = {
  mnTRPenjualan: [
    ["mnTRTrPenjualan", "mnTROrderJual"],
    ["mnTRReturJual", "mnTRPelunasanPiutang"],
    ["mnMDDataPelanggan"],
  ],
  mnTRPembelian: [
    ["mnTRTransPembelian", "mnTROrderPembelian"],
    ["mnTRReturBeliPerTrans", "mnTRReturBeliperBarang"],
    ["mnTRPelunasanHutang"],
    ["mnMDDataSupplier"],
  ],
  mnInventori: [
    ["mnMDDataBarang", "mnMDDataKelompok", "mnMDDataKategori", "mnMDDataSatuan"],
    ["mnInvStokAwal", "mnInvStokOpname"],
    ["mnInvPromoJual", "mnInvPromoBonus"],
    ["mnInvCetakBarcode", "mnInvCetakPriceTag", "mnInvKatalogBrg"],
  ],
  mnPengaturan: [
    ["mnPengaturanProgram", "mnMDDataJenisNonTunai", "mnMDDataKaryawan", "mnPengaturanPengguna"],
    ["mnPengaturanDatabase", "mnPengaturanAlat"],
  ],
};

/**
 * Keterangan kecil di bawah pilihan menu header, untuk menu yang namanya belum menjelaskan isinya.
 * Nama menunya sendiri tetap seperti di aplikasi lama. Kalau satu menu diberi keterangan, beri juga pilihan lain di tombol yang sama.
 */
export const KETERANGAN_MENU: Record<string, string> = {
  mnPengaturanProgram: "Info toko, struk, printer, aturan kasir",
  mnMDDataJenisNonTunai: "Cara bayar selain uang tunai, misalnya QRIS",
  mnMDDataKaryawan: "Nama dan data karyawan toko",
  mnPengaturanPengguna: "Akun, kata sandi, hak akses",
  mnPengaturanDatabase: "Lokasi file data dan folder backup",
  mnPengaturanAlat: "Backup, restore, impor Excel, Komputer Pusat",
};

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

/**
 * Pindahkan pilihan menu ke induk barunya sesuai `SUSUNAN_MENU`. Pilihan yang tidak disebut tetap di tempatnya, di akhir.
 * Induk diberi nama tombol header-nya, supaya layar Hak Akses memakai nama yang sama dengan header.
 */
function susunMenu(menu: MenuNode[]): MenuNode[] {
  const daun = new Map<string, MenuNode>();
  menu.forEach((r) => daunMenu(r, daun));
  const disebut = new Set(Object.values(SUSUNAN_MENU).flat(2));
  return menu.flatMap((root) => {
    if (!root.children.length) return [root];
    const sisa = root.children.filter((c) => !disebut.has(c.nama));
    const susun = SUSUNAN_MENU[root.nama];
    const children = susun ? [...susun.flat().flatMap((m) => daun.get(m) ?? []), ...sisa] : sisa;
    return children.length ? [{ ...root, children }] : [];
  }).map((root) => ({ ...root, caption: TOOLBAR.find((b) => b.menu === root.nama)?.caption ?? root.caption }));
}

export interface Target { page: Page; tab?: MasterTable | Tab }

const KELOMPOK = new Map<string, string>(Object.entries(SUSUNAN_MENU).flatMap(([induk, g]) => g.flatMap((k, i) => k.map((m): [string, string] => [m, `${induk}:${i}`]))));
/**
 * Apakah garis pemisah tampil di antara dua pilihan yang tampil berurutan: ya kalau keduanya beda kelompok di `SUSUNAN_MENU`.
 * Dihitung dari pilihan yang tampil, jadi kelompok tetap terpisah walau pilihan pertamanya dimatikan di Hak Akses.
 */
export const pisahMenu = (sebelum: MenuNode | undefined, n: MenuNode) => !!sebelum && KELOMPOK.get(sebelum.nama) !== KELOMPOK.get(n.nama);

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
  mnLapNotaBatal: { page: "laporan", tab: "lain" },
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

/** Menu yang selalu bisa dibuka Manager, apa pun centangnya, supaya toko tidak terkunci dari pengaturannya sendiri. Sama dengan `MENU_TETAP` di auth.rs. */
export const MENU_TETAP = new Set(["mnPengaturan", "mnPengaturanProgram", "mnPengaturanPengguna", "mnPengaturanDatabase", "mnPengaturanAlat"]);

/** Centang yang ditentukan levelnya, jadi tidak bisa diubah: `false` untuk layar yang tidak dimiliki kasir, `true` untuk menu tetap Manager. */
export function centangTetap(level: string, node: MenuNode): boolean | undefined {
  if (level === "Kasir" && !allowedFor(true, node)) return false;
  if (level === "Manager" && MENU_TETAP.has(node.nama)) return true;
  return undefined;
}

/**
 * Tombol bilah alat utama (tbMenu) dan menu yang dibukanya.
 * Gambarnya ada di `components/IkonMenu.tsx`, dicocokkan lewat `key`.
 */
export interface ToolBtn { key: NamaIkon; caption: string; menu?: string; sepBefore?: boolean }
export const TOOLBAR: ToolBtn[] = [
  { key: "home", caption: "Home" },
  { key: "logoff", caption: "Ganti Pengguna" },
  { key: "jual", caption: "Penjualan", menu: "mnTRPenjualan", sepBefore: true },
  { key: "beli", caption: "Pembelian", menu: "mnTRPembelian" },
  // Dulu "Inventori" (menu.json tetap). Isinya Data Barang sampai Katalog, lihat SUSUNAN_MENU.
  { key: "inv", caption: "Barang", menu: "mnInventori" },
  { key: "lap", caption: "Laporan", menu: "mnLaporan" },
  { key: "keu", caption: "Keuangan", menu: "mnKeuangan" },
  { key: "atur", caption: "Pengaturan", menu: "mnPengaturan", sepBefore: true },
  { key: "bantu", caption: "Bantuan", menu: "mnBantuan" },
  { key: "keluar", caption: "Keluar", sepBefore: true },
];

const MENU_SUSUN = susunMenu(MENU);
/** Menu di header: disusun menurut pekerjaan, dan Laporan ringkas (satu pilihan per laporan). */
export const MENU_HEADER = susunLaporan(MENU_SUSUN, "header");
/** Pohon di layar Hak Akses: daunnya MENU asli, disusun sama dengan header; cabang Laporan disusun seperti layar Laporan. */
export const MENU_AKSES = susunLaporan(MENU_SUSUN, "akses");

/** Nama tombol header, supaya judul di tempat lain (mis. kelompok di Home) ikut kalau namanya diganti. */
export const captionTombol = (key: string) => TOOLBAR.find((b) => b.key === key)?.caption ?? "";

/** Halaman yang tidak dibuka lewat pilihan menu, ke tombol header yang aktif saat halaman itu tampil. */
const TOMBOL_LAIN: Partial<Record<Page, string>> = { home: "home", poin: "atur", promopdp: "inv" };

/** Induk teratas setiap pilihan menu (namamenu), menurut susunan header. */
const INDUK = new Map<string, string>(MENU_SUSUN.flatMap((r) => [...daunMenu(r).keys()].map((m): [string, string] => [m, r.nama])));

/**
 * Tombol header yang aktif untuk halaman yang sedang tampil: tombol yang menunya berisi pilihan halaman itu.
 * Halaman "master" dipakai beberapa pilihan (barang, pelanggan, supplier, karyawan), jadi dicocokkan juga dengan tab-nya.
 */
export function tombolAktif(page: Page, tab?: string): string {
  if (TOMBOL_LAIN[page]) return TOMBOL_LAIN[page];
  const cocok = Object.keys(TARGETS).filter((m) => TARGETS[m].page === page);
  const menu = cocok.find((m) => TARGETS[m].tab === tab) ?? cocok[0];
  const induk = menu && INDUK.get(menu);
  return TOOLBAR.find((b) => b.menu === induk)?.key ?? "";
}

/** Caption jendela anak untuk halaman tanpa pilihan menu (sama dengan caption form aslinya). */
export const DEFAULT_CAPTION: Record<Page, string> = {
  panduan: "Panduan Penggunaan",
  keuangan: "Transaksi Kas",
  database: "Pengaturan Database",
  alat: "Alat Bantu Program",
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
  pengguna: "Pengaturan Pengguna",
  stokawal: "Stok Awal",
  barcode: "Cetak Barcode",
  pricetag: "Cetak Price Tag",
  katalog: "Katalog Barang",
  promodiskon: "Data Barang Diskon",
  promobonus: "Data Barang Bonus",
  promopdp: "Data Barang Diskon PDP",
};
