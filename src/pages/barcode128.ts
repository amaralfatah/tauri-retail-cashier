/**
 * Barcode untuk label: EAN-13 untuk barcode pabrik 13 angka, Code 128 untuk yang lain. Ditulis sendiri supaya tidak perlu paket tambahan.
 *
 * Tebal garis tertipis (satu modul) selalu kelipatan satu titik printer label 203 dpi (0,125 mm). Kalau garisnya jatuh di tengah titik, printer
 * membulatkannya ke tebal yang berbeda-beda dan scanner tidak bisa membacanya. Jadi jangan menarik barcode selebar label.
 */

/** Lebar bar dan spasi bergantian (mulai dari bar) untuk nilai 0..106. Nilai 106 adalah stop. */
export const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const CODE_C = 99;
const CODE_B = 100;
const START_B = 104;
const START_C = 105;
const STOP = 106;

/** Nilai simbol Code 128 untuk teks, termasuk awal, sandi periksa, dan stop. Set B dan C (dua angka per simbol) dicampur supaya simbolnya paling sedikit. */
export function code128Values(text: string): number[] {
  const t = text.replace(/[^\x20-\x7e]/g, "?");
  // sisa.b[i] / sisa.c[i]: jumlah simbol paling sedikit untuk t[i..] kalau set yang sedang dipakai B atau C.
  const n = t.length;
  const b: number[] = Array(n + 2).fill(0);
  const c: number[] = Array(n + 2).fill(0);
  const duaAngka = (i: number) => /^\d\d$/.test(t.slice(i, i + 2));
  for (let i = n - 1; i >= 0; i--) {
    const lewatC = duaAngka(i) ? 1 + c[i + 2] : Infinity;
    const lewatB = 1 + b[i + 1];
    b[i] = Math.min(lewatB, 1 + lewatC);
    c[i] = Math.min(lewatC, 1 + lewatB);
  }
  let setC = n > 0 && c[0] < b[0];
  const values = [setC ? START_C : START_B];
  for (let i = 0; i < n;) {
    const pakaiC = duaAngka(i) && (setC ? 1 + c[i + 2] <= 2 + b[i + 1] : 2 + c[i + 2] < 1 + b[i + 1]);
    if (pakaiC !== setC) { values.push(pakaiC ? CODE_C : CODE_B); setC = pakaiC; }
    if (setC) { values.push(Number(t.slice(i, i + 2))); i += 2; }
    else { values.push(t.charCodeAt(i) - 32); i += 1; }
  }
  let sum = values[0];
  for (let i = 1; i < values.length; i++) sum += values[i] * i;
  values.push(sum % 103, STOP);
  return values;
}

/** Lebar spasi dan bar tiap angka EAN (set L). Set G adalah kebalikannya, dan set R sama dengan L tetapi mulai dari bar. */
const EAN_L = ["3211", "2221", "2122", "1411", "1132", "1231", "1114", "1312", "1213", "3112"];
/** Angka pertama EAN-13 tidak digambar, tetapi terbaca dari susunan set L dan G di enam angka kiri. */
const EAN_AWAL = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** 13 angka dengan angka periksa yang benar. */
export function adalahEan13(t: string): boolean {
  return /^\d{13}$/.test(t) && [...t].reduce((s, a, i) => s + Number(a) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

function lebarEan13(t: string): string {
  const kiri = [...t.slice(1, 7)].map((a, i) => (EAN_AWAL[Number(t[0])][i] === "L" ? EAN_L[Number(a)] : [...EAN_L[Number(a)]].reverse().join("")));
  return `111${kiri.join("")}11111${[...t.slice(7)].map((a) => EAN_L[Number(a)]).join("")}111`;
}

export interface GambarBarcode {
  /** Bar hitam sebagai pasangan [mulai, lebar] dalam modul, mulai dari bar pertama. */
  bars: [number, number][];
  /** Lebar barcode dalam modul, tanpa ruang kosong di kiri dan kanannya. */
  width: number;
  /** Lebar satu modul dalam mm. */
  modul: number;
  /** `false` kalau kodenya terlalu panjang untuk label ini, jadi garisnya dirapatkan dan mungkin tidak terbaca. */
  muat: boolean;
}

/** Satu titik printer label 203 dpi (8 titik per mm). */
const TITIK = 0.125;
/** Ruang kosong paling sedikit di kiri dan kanan barcode. Label di sebelahnya punya ruang yang sama, jadi antar barcode ada 2,8 mm. */
const TEPI = 1.4;

/** Susun barcode untuk label selebar `lebar` mm. Garisnya tiga titik printer kalau muat bersama ruang kosongnya, selain itu dua titik. */
export function gambarBarcode(text: string, lebar: number): GambarBarcode {
  const pola = adalahEan13(text) ? lebarEan13(text) : code128Values(text).map((v) => PATTERNS[v]).join("");
  const bars: [number, number][] = [];
  let x = 0;
  for (let i = 0; i < pola.length; i++) {
    const w = Number(pola[i]);
    if (i % 2 === 0) bars.push([x, w]);
    x += w;
  }
  const isi = lebar - 2 * TEPI;
  if ((x + 20) * 3 * TITIK <= lebar) return { bars, width: x, modul: 3 * TITIK, muat: true };
  if (x * 2 * TITIK <= isi) return { bars, width: x, modul: 2 * TITIK, muat: true };
  return { bars, width: x, modul: isi / x, muat: false };
}
