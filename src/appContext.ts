import { createContext, useContext } from "react";
import type { Row, User } from "./api";
import type { Page } from "./vb/shell";

export interface KontakAwal {
  kode: string;
  nama: string;
}

export interface AppCtxValue {
  user: User;
  setting: Row;
  reloadSetting: () => Promise<void>;
  go: (p: Page, kontak?: KontakAwal) => void;
  /** Menu (namamenu) yang dimatikan di Hak Akses pengguna yang sedang masuk. */
  ditolak?: ReadonlySet<string>;
  /** Ganti nama layar di status bar, mis. saat Laporan berpindah rincian. */
  setJudul?: (caption: string) => void;
  /** Keluar dari akun ini lalu buka Lupa Kata Sandi di layar Login. Bertanya dulu kalau ada isian yang belum disimpan. */
  keLupaSandi?: () => void;
}
export const AppCtx = createContext<AppCtxValue | null>(null);
export const useApp = () => useContext(AppCtx)!;
