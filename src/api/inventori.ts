import { invoke } from "@/lib/panggil";
import type { Row } from "../api";

export type PromoJenis = "diskon" | "bonus" | "pdp";

export interface PromoRowIn {
  bid?: number | null;
  kodebarang: string;
  minbeli?: number;
  kodebonus?: string;
  jmlbonus?: number;
  minbelanja?: number;
  diskon?: number;
  hrgdiskon?: number;
  tglawal: string;
  tglakhir: string;
}

/** Satu baris Riwayat Stok. `baris`: "awal" (stok awal), "tanpanota" (nota sudah tidak ada), "sebelum" (ringkasan sebelum periode), "nota". */
export interface RiwayatBaris {
  baris: "awal" | "tanpanota" | "sebelum" | "nota";
  tgl: string;
  notrans: string;
  adanota: boolean;
  kode: string;
  jenis: string;
  nama: string;
  masuk: number;
  keluar: number;
  /** Jumlah asli di baris transaksi (untuk SA: angka stok awal yang baru). */
  jml: number;
  sisa: number;
  ket: string;
}

export interface RiwayatStok {
  barang: Row;
  jasa: boolean;
  baris: RiwayatBaris[];
  total: { masuk: number; keluar: number };
  sisa: number;
  cocok: boolean;
}

export const inventoriApi = {
  saveStokAwal: (tgl: string, catatan: string, items: { kodebarang: string; stokawal: number }[], kodekasir?: string) =>
    invoke<{ notrans: string; jumlah: number }>("save_stok_awal", { tgl, catatan, items, kodekasir }),
  saveOpname: (tgl: string, catatan: string, items: { kodebarang: string; stokbuku: number; stokfisik: number }[], kodekasir?: string) =>
    invoke<{ notrans: string; jumlah: number }>("save_opname_stok", { tgl, catatan, items, kodekasir }),
  labelFind: (code: string) => invoke<Row | null>("label_barang_find", { code }),
  barangLabel: (kodes: string[], tgl: string) => invoke<Row[]>("barang_label", { kodes, tgl }),
  katalog: (search = "") => invoke<Row[]>("katalog_barang", { search }),
  riwayatStok: (kodebarang: string, tglDari: string, tglSampai: string) =>
    invoke<RiwayatStok>("riwayat_stok", { kodebarang, tglDari, tglSampai }),
  promoList: (jenis: PromoJenis, dari?: string, sampai?: string) => invoke<Row[]>("promo_list", { jenis, dari, sampai }),
  promoSave: (jenis: PromoJenis, data: PromoRowIn[]) => invoke<{ jumlah: number }>("promo_save", { jenis, data }),
  promoDelete: (jenis: PromoJenis, bid: number) => invoke<void>("promo_delete", { jenis, bid }),
};
