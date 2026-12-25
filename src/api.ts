import { invoke } from "@/lib/panggil";

export type Row = Record<string, any>;

export interface User {
  iduser: string;
  kodekaryawan: string;
  namakaryawan: string;
  level: string;
  must_change: boolean;
}

export interface TransItem {
  kodebarang: string;
  namabarang: string;
  kodesatuan: string;
  satuanjual: string;
  konversi: number;
  jmljual: number;
  harga: number;
  /** Potongan promo PDP untuk seluruh baris. */
  disknilai?: number;
  /** Penjualan: harga normal satuan ini sebelum diubah kasir, level, grosir, atau promo. Selisihnya tercetak sebagai Potongan di struk. */
  hrgnormal?: number;
}

export interface TransInput {
  tgl: string;
  kodepelanggan?: string;
  kodepemasok?: string;
  kodesales?: string;
  catatan?: string;
  items: TransItem[];
  diskonpersen?: number;
  diskonnilai?: number;
  biaya?: number;
  carabayar: "Tunai" | "Non Tunai" | "Kredit";
  jmlbayar?: number;
  jenisnontunai?: string;
  kartu?: string;
  norefkartu?: string;
  jthtempo?: string;
  update_hrgbeli?: boolean;
  /** Penjualan kredit: pengguna sudah menjawab Ya pada pertanyaan batas kredit terlampaui. */
  lanjutkredit?: boolean;
  /** Penjualan: bagian yang dibayar non tunai (nominal sendiri, jenis di `jenisnontunai`). */
  bayarnontunai?: number;
  /** Penjualan dari order: bagian dari `jmlbayar` yang sudah dibayar sebagai uang muka. */
  uangmuka?: number;
  /** Pembelian: harga jual per satuan dasar yang diketik di kolom Hrg. Jual. */
  hargajual?: { kodebarang: string; hrgjual: number }[];
  /** Kasir yang dipilih di layar; kosong = user yang masuk. */
  kodekasir?: string;
}

export type MasterTable = "mdbarang" | "mdsatuan" | "mdkelompok" | "mdkategori" | "mdpelanggan" | "mdpemasok" | "mdkaryawan";

/** Akun yang boleh memakai kode reset. Level selain Manager berarti toko ini belum punya Manager aktif. */
export interface AkunReset { iduser: string; nama: string; level: string }

export const api = {
  login: (iduser: string, password: string) => invoke<User>("login", { iduser, password }),
  /** Toko baru yang belum pernah dimasuki (hanya di komputer Pusat atau Tunggal). */
  akunAwal: () => invoke<boolean>("akun_awal"),
  logout: () => invoke<void>("logout"),
  /** Lupa kata sandi Manager (hanya di komputer Pusat atau Tunggal). */
  resetDaftarManager: () => invoke<AkunReset[]>("reset_daftar_manager"),
  resetMintaKode: (iduser: string) => invoke<string>("reset_minta_kode", { iduser }),
  resetPeriksa: (iduser: string, kodeReset: string, passwordBaru: string) => invoke<User>("reset_periksa", { iduser, kodeReset, passwordBaru }),
  loginBawaan: () => invoke<User | null>("login_bawaan"),
  currentUser: () => invoke<User | null>("current_user"),
  restoreSession: (iduser: string) => invoke<User | null>("restore_session", { iduser }),
  changePassword: (old: string, nw: string) => invoke<void>("change_password", { old, new: nw }),
  getSettings: () => invoke<Row>("get_settings"),
  saveSettings: (data: Row) => invoke<void>("save_settings", { data }),
  myMenus: () => invoke<string[]>("my_menus"),
  listUsers: () => invoke<Row[]>("list_users"),
  saveUser: (data: Row, baru: boolean) => invoke<void>("save_user", { data, baru }),
  deleteUser: (iduser: string) => invoke<void>("delete_user", { iduser }),
  dbPath: () => invoke<string>("db_path"),
  cetak: () => invoke<void>("cetak"),
  daftarPrinter: () => invoke<string[]>("daftar_printer"),
  cetakLangsung: (jenisPort: string, tujuan: string, isi: string, potong = true) =>
    invoke<void>("cetak_langsung", { jenisPort, tujuan, isi, potong }),
  bukaLaci: (jenisPort: string, tujuan: string, kode: string) =>
    invoke<void>("buka_laci", { jenisPort, tujuan, kode }),

  masterList: (tableName: MasterTable, opts: { search?: string; limit?: number; offset?: number; onlyActive?: boolean; kelompok?: string; kategori?: string; sort?: string; hanyaKodeNama?: boolean } = {}) =>
    invoke<{ rows: Row[]; total: number }>("master_list", { tableName, ...opts }),
  /** Isi terbaru satu data, dibaca saat layar ubahnya dibuka. `null` kalau datanya sudah dihapus. */
  masterGet: (tableName: MasterTable, key: string) => invoke<Row | null>("master_get", { tableName, key }),
  /** Jumlah barang aktif dan barang yang stoknya sudah di batas minimum. */
  barangRingkas: () => invoke<{ aktif: number; menipis: number }>("barang_ringkas"),
  /** `asal` = nilai yang dibaca saat layar dibuka; penyimpanan ditolak kalau nilainya sudah diubah dari tempat lain. Hasilnya pesan untuk pengguna, bila ada. */
  masterSave: (tableName: MasterTable, data: Row, originalKey?: string | null, asal?: Row | null) =>
    invoke<string | null>("master_save", { tableName, data, originalKey: originalKey ?? null, asal: asal ?? null }),
  masterDelete: (tableName: MasterTable, key: string) => invoke<void>("master_delete", { tableName, key }),
  pelangganJatuhTempo: (search: string) => invoke<Row[]>("pelanggan_jatuh_tempo", { search }),
  barangFind: (code: string) => invoke<Row | null>("barang_find", { code }),
  barangSearch: (search: string, limit = 50, stokMin = false) => invoke<Row[]>("barang_search", { search, limit, stokMin }),
  jenisNonTunai: () => invoke<Row[]>("jenis_nontunai"),

  savePenjualan: (input: TransInput) => invoke<{ notrans: string; total: number; kembali: number }>("save_penjualan", { input }),
  savePembelian: (input: TransInput) => invoke<{ notrans: string; total: number }>("save_pembelian", { input }),
  saveOpname: (tgl: string, catatan: string, items: { kodebarang: string; stokfisik: number }[]) =>
    invoke<{ notrans: string; jumlah: number }>("save_opname", { tgl, catatan, items }),
  previewNotrans: (kode: string, tgl: string) => invoke<string>("preview_notrans", { kode, tgl }),
  listTransaksi: (kode: string, dari: string, sampai: string, search = "") =>
    invoke<Row[]>("list_transaksi", { kode, dari, sampai, search }),
  getTransaksi: (notrans: string) => invoke<{ header: Row; detail: Row[] }>("get_transaksi", { notrans }),

  dashboard: (tgl: string) => invoke<Row>("dashboard", { tgl }),
  laporanPenjualan: (dari: string, sampai: string) => invoke<{ rows: Row[]; terlaris: Row[] }>("laporan_penjualan", { dari, sampai }),
  laporanPembelian: (dari: string, sampai: string) => invoke<Row[]>("laporan_pembelian", { dari, sampai }),
  laporanStok: (mode: string, search = "") => invoke<Row[]>("laporan_stok", { mode, search }),
  laporanKas: (dari: string, sampai: string) => invoke<Row[]>("laporan_kas", { dari, sampai }),
  laporanPiutang: (kode: "PS" | "HS") => invoke<Row[]>("laporan_piutang", { kode }),
  laporanData: (jenis: string, filter: Record<string, string>) => invoke<Row[]>("laporan_data", { jenis, filter }),
};

/** Awalan "[pusat] " dari komputer kasir tidak perlu dilihat pengguna. */
const tanpaAwalan = (t: string) => (t.startsWith("[pusat] ") ? t.slice(8) : t);

export function errText(err: unknown): string {
  if (typeof err === "string") return tanpaAwalan(err);
  if (err instanceof Error) return tanpaAwalan(err.message);
  return "Perintah tadi gagal dijalankan. Coba sekali lagi.";
}
