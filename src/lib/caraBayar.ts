/** Tombol QRIS dan Debit/Kartu di dialog Pembayaran, dicocokkan ke Data Jenis Non Tunai yang susunannya berbeda di tiap toko. */

type Item = { namajenis?: string | null; namaitem?: string | null };
export type CaraNonTunai = "qris" | "debit";
const POLA: Record<CaraNonTunai, RegExp> = { qris: /qris/i, debit: /debit|kartu/i };

/**
 * Jenis dan item untuk satu tombol. Namanya dicari di jenis dulu, lalu di item, karena di toko baru QRIS adalah item dari jenis E-Wallet.
 * `pilihan` = jumlah item yang bisa dipilih. `null` kalau tidak ada yang cocok.
 */
export function cariCaraBayar(cara: CaraNonTunai, jenis: string[], item: Item[]): { jenis: string; kartu: string; pilihan: number } | null {
  const pola = POLA[cara];
  const j = jenis.find((x) => pola.test(x));
  if (j) {
    const milik = item.filter((x) => x.namajenis === j && x.namaitem);
    return { jenis: j, kartu: milik.length === 1 ? String(milik[0].namaitem) : "", pilihan: milik.length };
  }
  const cocok = item.filter((x) => x.namajenis && pola.test(x.namaitem ?? ""));
  return cocok.length ? { jenis: String(cocok[0].namajenis), kartu: String(cocok[0].namaitem), pilihan: cocok.length } : null;
}

/** Tombol yang menyala untuk jenis dan item yang sedang terpilih. */
export function caraTerpilih(jenis: string, kartu: string): "tunai" | CaraNonTunai | "lain" {
  if (!jenis) return "tunai";
  if (POLA.qris.test(jenis) || POLA.qris.test(kartu)) return "qris";
  return POLA.debit.test(jenis) ? "debit" : "lain";
}
