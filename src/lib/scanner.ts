/** Scanner barcode bekerja seperti papan ketik: mengetik kodenya sangat cepat, lalu menekan Enter. */

/** Jeda antartombol (milidetik) yang masih dianggap ketikan scanner. Orang yang mengetik cepat pun butuh sekitar 75. */
const JEDA = 50;
/** Kode yang lebih pendek dari ini tidak bisa dibedakan dari ketikan orang. */
const MIN_HURUF = 4;
/** Sebagian scanner mengirim Enter dua kali. Enter secepat ini sesudah scan bukan dari orang, yang belum sempat membaca pesannya. */
const JEDA_ENTER_KEDUA = 300;

/**
 * Pengenal ketikan scanner, dipanggil di setiap `keydown`. Hasilnya "mulai" di huruf pertama sebuah rentetan (saatnya mengingat isian lama)
 * dan "scan" di Enter yang menutup kode, juga di Enter keduanya.
 */
export function pengenalScan() {
  let huruf = 0;
  let terakhir = -Infinity;
  let scanTerakhir = -Infinity;
  return (ev: Pick<KeyboardEvent, "key" | "repeat" | "timeStamp">): "mulai" | "scan" | null => {
    const enter = ev.key === "Enter";
    if (!enter && ev.key.length !== 1) return null; // Shift dan tombol lain yang bukan huruf.
    // Tombol yang ditahan berulang secepat scanner, tetapi itu jari orang.
    const beruntun = !ev.repeat && ev.timeStamp - terakhir <= JEDA;
    terakhir = ev.timeStamp;
    if (enter) {
      if (!(beruntun && huruf >= MIN_HURUF) && ev.timeStamp - scanTerakhir > JEDA_ENTER_KEDUA) return null;
      scanTerakhir = ev.timeStamp;
      return "scan";
    }
    huruf = beruntun ? huruf + 1 : 1;
    return huruf === 1 ? "mulai" : null;
  };
}

/**
 * Aksi untuk satu huruf yang diketik orang, mis. Y untuk menjawab Ya. Panggil di setiap `keydown`: dengan aksinya, atau tanpa isi untuk tombol lain.
 * Barcode bisa berisi huruf Y juga, tetapi scanner langsung menyusulkan huruf berikutnya, dan huruf susulan membatalkan aksi sebelumnya.
 */
export function hurufTunggal() {
  let id: ReturnType<typeof setTimeout> | undefined;
  return (aksi?: () => void) => {
    clearTimeout(id);
    id = aksi && setTimeout(aksi, JEDA + 30);
  };
}

/** Jumlah bayar yang hampir pasti salah ketik, atau barcode dari scanner yang terlalu lambat untuk dikenali: lebih sejuta dan sepuluh kali lipat dari total. */
export const jumlahTidakWajar = (dibayar: number, total: number) => dibayar - total >= 1_000_000 && dibayar > total * 10;
