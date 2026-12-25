/**
 * Lebar kolom di jendela sempit: judul kolom tidak boleh terpotong, jadi kekurangannya diambil dari kolom yang paling longgar
 * (biasanya Nama Barang). Kalau tetap tidak cukup, tabel digeser ke samping. `null`: persennya sudah cukup, jangan diubah.
 */
export function lebarSempit(persen: number[], min: number[], total: number): number[] | null {
  // Persennya dibagi jumlahnya, bukan 100: beberapa layar (mis. Promo) jumlahnya lebih dari 100, dan browser juga membaginya begitu.
  const jumlah = persen.reduce((n, p) => n + p, 0) || 100;
  const px = persen.map((p) => (p / jumlah) * total);
  let kurang = px.reduce((n, p, i) => n + Math.max(0, min[i] - p), 0);
  if (!total || kurang < 0.5) return null;
  const hasil = px.map((p, i) => Math.max(p, min[i]));
  const longgar = (i: number) => hasil[i] - Math.max(min[i], 180);
  while (kurang > 0.5) {
    const i = hasil.reduce((a, _p, b) => (longgar(b) > longgar(a) ? b : a), 0);
    const ambil = Math.min(kurang, longgar(i));
    if (ambil <= 0) break;
    hasil[i] -= ambil;
    kurang -= ambil;
  }
  return hasil;
}
