import { lama } from "@/api/pusat";
import { pilihanDiganti, terapkanPengaturanLama } from "./localSettings";

/** Nasib pengaturan Toko Pro lama: dipakai, sudah dipakai sebelumnya, atau tidak bisa dibaca. */
export type NasibPengaturan = { status: "dipakai" | "sebelumnya" | "gagal"; diganti: string[] };

/** Baca pengaturan lama dan terapkan. Yang dilaporkan hanya yang benar-benar terjadi, termasuk pilihan yang diganti. */
export async function pakaiPengaturanLama(peran: "pusat" | "kasir"): Promise<{ kv: Record<string, string>; fotoFolder: string | null; nasib: NasibPengaturan }> {
  let p: Awaited<ReturnType<typeof lama.pengaturan>> = { ada: false };
  try { p = await lama.pengaturan(); } catch { /* dilaporkan sebagai tidak bisa dibaca */ }
  if (!p.ada) return { kv: {}, fotoFolder: null, nasib: { status: "gagal", diganti: [] } };
  const kv = p.nilai ?? {};
  const diganti = pilihanDiganti(kv, peran).map((d) => `${d.nama} menjadi ${d.jadi} (dulu ${d.dulu || "kosong"})`);
  const terapan = terapkanPengaturanLama(kv, peran);
  return { kv, fotoFolder: p.fotoFolder ?? null, nasib: terapan ? { status: "dipakai", diganti } : { status: "sebelumnya", diganti: [] } };
}

/** Kalimat ringkasan yang jujur tentang pengaturan struk dan kasir dari Toko Pro lama. */
export function kalimatPengaturan(n: NasibPengaturan): string {
  if (n.status === "gagal") return "Pengaturan struk dan kasir dari Toko Pro lama belum bisa dibaca, jadi komputer ini memakai pengaturan bawaan. Atur di menu Pengaturan.";
  if (n.status === "sebelumnya") return "Pengaturan struk dan kasir dari Toko Pro lama sudah dipindahkan sebelumnya.";
  return n.diganti.length > 0
    ? "Pengaturan struk dan kasir dari Toko Pro lama sudah dipakai di sini. Sebagian pilihan lama tidak ada lagi di KasirJet, jadi diganti. Periksa di menu Pengaturan."
    : "Pengaturan struk dan kasir dari Toko Pro lama sudah dipakai di sini.";
}
