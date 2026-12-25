import { invoke } from "@/lib/panggil";
import { folderBackup } from "./keuangan";
import { api } from "../api";

/** Pilihan "Backup otomatis setiap kali KasirJet ditutup atau penggunanya berganti" (Alat Bantu Program, tab Backup Data), per komputer. Menyala kecuali pengguna mematikannya ("0"). */
const KEY_AUTO = "tokopro.autoBackup";
export const autoBackup = {
  get: (): boolean => { try { return localStorage.getItem(KEY_AUTO) !== "0"; } catch { return true; } },
  set: (v: boolean) => { try { localStorage.setItem(KEY_AUTO, v ? "1" : "0"); } catch { /* penyimpanan tidak tersedia */ } },
};

const KEY_GAGAL = "tokopro.backupGagal";
/** Backup otomatis terakhir yang tidak bisa disimpan di folder pilihan. `pengganti`: file yang dibuat di folder bawaan, bila berhasil. */
export interface BackupGagal { folder: string; pengganti: string | null }
export const backupGagal = {
  /** Ambil sekali: pemberitahuannya tidak diulang sampai ada kegagalan baru. */
  ambil: (): BackupGagal | null => {
    try {
      const v = localStorage.getItem(KEY_GAGAL);
      localStorage.removeItem(KEY_GAGAL);
      return v ? (JSON.parse(v) as BackupGagal) : null;
    } catch { return null; }
  },
  catat: (g: BackupGagal | null) => { try { if (g) localStorage.setItem(KEY_GAGAL, JSON.stringify(g)); else localStorage.removeItem(KEY_GAGAL); } catch { /* penyimpanan tidak tersedia */ } },
};

/** Kalimat untuk pengguna tentang backup otomatis yang gagal. */
export const teksBackupGagal = (g: BackupGagal): string => {
  const awal = g.folder ? `Backup otomatis terakhir tidak bisa disimpan di ${g.folder}.` : "Backup otomatis terakhir tidak berhasil dibuat.";
  return g.pengganti
    ? `${awal} KasirJet menyimpannya di ${g.pengganti}. Pastikan folder backup Anda bisa dibuka, atau pilih folder lain.`
    : `${awal} Data toko Anda belum punya salinan terbaru. Pastikan komputer ini masih punya ruang kosong, lalu buat backup sekarang.`;
};

/**
 * Buat cadangan otomatis kalau pilihannya aktif. Dipanggil sebelum keluar dari program dan saat Ganti Pengguna, selagi pengguna masih masuk.
 * Tidak pernah melempar error supaya program tetap bisa ditutup; mengembalikan lokasi file cadangan, atau null.
 * Bila folder pilihan tidak bisa dipakai, cadangan dibuat di folder bawaan dan pengguna diberi tahu saat masuk berikutnya.
 */
export async function cadanganSaatKeluar(): Promise<string | null> {
  if (!autoBackup.get()) return null;
  const folder = folderBackup.get();
  // Di komputer Kasir hasilnya kosong: datanya ada di Pusat, jadi tidak ada yang dicadangkan.
  const buat = async (f: string | null) => (await invoke<{ path: string } | null>("backup_otomatis", { folder: f, simpan: 10 }))?.path ?? null;
  try {
    const p = await buat(folder || null);
    backupGagal.catat(null);
    return p;
  } catch {
    // Belum ada yang masuk: backup memang tidak dibuat, jadi bukan kegagalan.
    if (!(await api.currentUser().catch(() => null))) return null;
    const pengganti = folder ? await buat(null).catch(() => null) : null;
    backupGagal.catat({ folder, pengganti });
    return pengganti;
  }
}
