import { createContext, useContext } from "react";
import type { Row, User } from "./api";
import type { Page } from "./vb/shell";

export interface KontakAwal {
  kode: string;
  nama: string;
}

/** Daftar yang langsung dibuka bersama layarnya: piutang jatuh tempo di Pelunasan Piutang, transaksi ditunda di kasir, atau stok menipis di Data Barang. */
export type DaftarAwal = "jatuhtempo" | "tundaan" | "menipis";

export interface AppCtxValue {
  user: User;
  setting: Row;
  reloadSetting: () => Promise<void>;
  go: (p: Page, kontak?: KontakAwal, daftar?: DaftarAwal) => void;
  /** Menu (namamenu) yang dimatikan di Hak Akses pengguna yang sedang masuk. */
  ditolak?: ReadonlySet<string>;
  /** Ganti nama layar di status bar, mis. saat Laporan berpindah rincian. */
  setJudul?: (caption: string) => void;
  /** Keluar dari akun ini lalu buka Lupa Kata Sandi di layar Login. Bertanya dulu kalau ada isian yang belum disimpan. */
  keLupaSandi?: () => void;
}
export const AppCtx = createContext<AppCtxValue | null>(null);
export const useApp = () => useContext(AppCtx)!;
