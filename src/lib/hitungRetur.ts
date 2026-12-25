/** Uang dan jumlah yang dicatat untuk satu baris retur. Rumusnya sama dengan `retur_transaksi` di `src-tauri/src/retur.rs`. */

interface BarisNota { hrgterjual?: unknown; isi?: unknown }

const bulat2 = (n: number) => Math.round(n * 100) / 100;

/** Isi kemasan yang bisa diretur per satuan dasar, mis. 10 untuk BND10. 1 berarti hanya bisa diretur dalam satuan yang dijual. */
export const isiKemasan = (d: BarisNota) => Math.max(1, Number(d.isi) || 1);

/**
 * `jml` dalam satuan yang dipilih: satuan dasar kalau `dasar`, selain itu satuan yang dijual. `faktor`: bagian harga setelah diskon nota.
 * Kemasan yang kembali utuh dihitung sebagai kemasan, jadi uangnya persis harga kemasannya.
 * `jmljual` adalah jumlah yang tersimpan di nota retur, `harga` harga per satuan yang dipilih.
 */
export function hitungRetur(d: BarisNota, jml: number, dasar: boolean, faktor: number): { harga: number; uang: number; jmljual: number } {
  const isi = dasar ? isiKemasan(d) : 1;
  const neto = (Number(d.hrgterjual) || 0) * faktor;
  const harga = bulat2(neto / isi);
  const kemasan = jml / isi;
  const utuh = Math.abs(kemasan - Math.round(kemasan)) < 1e-9;
  return utuh ? { harga, uang: kemasan * bulat2(neto), jmljual: kemasan } : { harga, uang: jml * harga, jmljual: jml };
}
