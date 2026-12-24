import { invoke } from "@/lib/panggil";
import { folderBackup } from "./keuangan";

/** Pilihan "Backup otomatis setiap kali KasirJet ditutup" (Alat Bantu Program, tab Backup Data), per komputer. Menyala kecuali pengguna mematikannya ("0"). */
const KEY_AUTO = "tokopro.autoBackup";
export const autoBackup = {
  get: (): boolean => { try { return localStorage.getItem(KEY_AUTO) !== "0"; } catch { return true; } },
  set: (v: boolean) => { try { localStorage.setItem(KEY_AUTO, v ? "1" : "0"); } catch { /* penyimpanan tidak tersedia */ } },
};

/**
 * Buat cadangan otomatis kalau pilihannya aktif. Dipanggil sebelum keluar dari program, selagi pengguna masih masuk.
 * Tidak pernah melempar error supaya program tetap bisa ditutup; mengembalikan lokasi file cadangan, atau null.
 */
export async function cadanganSaatKeluar(): Promise<string | null> {
  if (!autoBackup.get()) return null;
  try {
    // Di komputer Kasir hasilnya kosong: datanya ada di Pusat, jadi tidak ada yang dicadangkan.
    const r = await invoke<{ path: string } | null>("backup_otomatis", { folder: folderBackup.get() || null, simpan: 10 });
    return r?.path ?? null;
  } catch {
    return null;
  }
}
