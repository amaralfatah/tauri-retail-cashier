/** Angka bulat terdekat di atas `v` yang separuhnya juga mudah dibaca, untuk puncak sumbu grafik. */
export function puncakSumbu(v: number) {
  const pangkat = 10 ** Math.floor(Math.log10(Math.max(2, v)));
  return (([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((k) => k * pangkat >= v)) ?? 10) * pangkat;
}

/** Uang singkat untuk sumbu grafik: "1,5 jt", "250 rb". */
export function ringkasSumbu(v: number) {
  if (v >= 1e6) return `${(v / 1e6).toLocaleString("id-ID", { maximumFractionDigits: v >= 1e7 ? 0 : 1 })} jt`;
  return v >= 1e3 ? `${Math.round(v / 1e3)} rb` : String(Math.round(v));
}
