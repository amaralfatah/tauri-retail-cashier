import type { Row } from "../../api";
import { bacaAngka, teksAngka } from "../../format";
import type { Kind } from "./defs";

/** Satu filter yang sedang dipakai laporan, siap ditulis di layar, di kertas, dan di file ekspor. */
export interface Aktif { k: string; label: string; nilai: string }

const URUTAN: [string, string][] = [
  ["notrans", "No. Transaksi"], ["pelanggan", "Pelanggan"], ["pemasok", "Supplier"], ["kasir", "Kasir"], ["sales", "Sales"], ["carabayar", "Cara Bayar"],
  ["status", "Status"], ["jenis", "Jenis"], ["kelompok", "Kelompok"], ["kategori", "Kategori"], ["kode", "Kode Barang"], ["barcode", "Barcode"],
  ["nama", "Nama Barang"], ["satuan", "Satuan"], ["stok1", "Stok Minimal"], ["stok2", "Stok Maksimal"],
];

/** Nota opname dicatat petugas, bukan kasir (kop Daftar Stok Opname di Toko Pro). */
export const labelKasir = (kind: Kind) => (kind === "opname" ? "Petugas" : "Kasir");

/** Filter yang terisi, selain tanggal. `nama` mencari nama dari kodenya; kalau tidak ketemu, kodenya yang ditulis. */
export function filterAktif(kind: Kind, f: Record<string, string>, nama: (k: string, kode: string) => string): Aktif[] {
  return URUTAN.flatMap(([k, label]) => {
    const v = (f[k] ?? "").trim();
    if (!v) return [];
    const nilai = k === "stok1" || k === "stok2" ? teksAngka(bacaAngka(v)) : nama(k, v) || v;
    return [{ k, label: k === "kasir" ? labelKasir(kind) : label, nilai }];
  });
}

/** Baris filter di bawah periode pada kertas dan file ekspor. Kosong kalau tidak ada yang disaring. */
export const teksFilter = (aktif: Aktif[]) => (aktif.length ? `Filter : ${aktif.map((a) => `${a.label} ${a.nilai}`).join(", ")}` : "");

const banding = (a: unknown, b: unknown) => { const x = String(a ?? ""), y = String(b ?? ""); return x < y ? -1 : x > y ? 1 : 0; };
/** Urutan laporan stok seperti Toko Pro: kelompok, kategori, lalu kode barang. */
export const urutStok = (a: Row, b: Row) => banding(a.kodekelompok, b.kodekelompok) || banding(a.kodekategori, b.kodekategori) || banding(a.kodebarang, b.kodebarang);
