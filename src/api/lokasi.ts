import { invoke, perintahTauri } from "@/lib/panggil";

/** Data toko KasirJet yang ditemukan di sebuah folder. `waktu` = terakhir diubah, `DD/MM/YYYY HH:MM`. */
export interface DataToko { folder: string; namaToko: string; waktu: string }

/** Lokasi data toko: folder tempat database dan foto barang disimpan (`src-tauri/src/lokasi.rs`). */
export const lokasi = {
  /** Folder yang akan dipakai bila `folder` dipilih, dan data toko yang sudah ada di sana. */
  periksa: (folder: string) => invoke<{ folder: string; data: DataToko | null }>("db_lokasi_periksa", { folder }),
  /** Pindahkan data toko ke folder hasil `periksa`. */
  pindah: (folder: string) => invoke<{ folder: string; cadangan: string | null }>("db_pindah_lokasi", { folder }),
  /** Pakai data yang sudah ada di folder hasil `periksa`. Pengguna harus masuk lagi. */
  pakai: (folder: string) => invoke<{ folder: string; cadangan: string | null }>("db_pakai_lokasi", { folder }),
};

/** Layar pilihan awal (sebelum ada yang masuk). */
export const lokasiAwal = {
  /** Data toko yang sudah ada di drive lain, dan folder yang disarankan untuk toko baru (null bila tidak ada drive lain). */
  cari: () => perintahTauri<{ data: DataToko[]; saran: string | null }>("lokasi_awal"),
  /** Simpan data toko baru di folder yang disarankan. */
  simpan: () => perintahTauri<string | null>("lokasi_awal_simpan"),
  pakai: (folder: string) => perintahTauri<{ pusat: boolean; izinWindows: string | null }>("lokasi_awal_pakai", { folder }),
};

/** Saat folder data toko tidak bisa dibuka (`StatusKomputer.dataHilang`). */
export const lokasiHilang = {
  cari: () => perintahTauri<{ data: DataToko[]; folderBackup: string | null }>("lokasi_hilang_cari"),
  cobaLagi: () => perintahTauri<void>("lokasi_hilang_coba"),
  pakai: (folder: string) => perintahTauri<void>("lokasi_hilang_pakai", { folder }),
  pulihkan: (file: string) => perintahTauri<void>("lokasi_hilang_pulihkan", { file }),
};

/** "D" untuk alamat Windows, atau kosong. */
export const hurufDrive = (alamat: string): string => /^([a-z]):[\\/]/i.exec(alamat.trim())?.[1].toUpperCase() ?? "";
