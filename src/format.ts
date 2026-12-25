import type { Row } from "./api";

const rpFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

export const rp = (n: unknown) => rpFmt.format(Math.round(Number(n) || 0));
export const qty = (n: unknown) => qtyFmt.format(Number(n) || 0);
/** Angka dari kotak yang memasang titik ribuannya sendiri: semua titik dibuang. Untuk ketikan mentah pakai `bacaAngka`. */
export const num = (s: string) => {
  const n = Number(String(s).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
/**
 * Angka dari ketikan mentah. Koma selalu desimal. Titik dibaca ribuan kalau susunannya memang ribuan ("1.500" jadi 1500); selain itu desimal
 * ("1.5" jadi 1,5 dan "0.250" jadi 0,25), karena tombol desimal di papan angka mengetik titik. Yang bukan angka menjadi 0.
 */
export function bacaAngka(teks: string): number {
  const t = teks.trim();
  const ribuan = t.includes(",") || t.split(".").length > 2 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(t);
  return Number(ribuan ? t.replace(/\./g, "").replace(",", ".") : t) || 0;
}
/** Isi kotak scan. "3*kode" berarti 3 barang dengan kode itu, dan tanpa jumlah berarti satu. Kalau yang di depan bintang bukan angka, seluruhnya kode. */
export function pisahJumlah(teks: string): { jml: number; kode: string } {
  const m = /^(\d*[.,]?\d+|\d{1,3}(?:\.\d{3})+(?:,\d+)?)\*(.+)$/.exec(teks);
  return m ? { jml: bacaAngka(m[1]), kode: m[2] } : { jml: 1, kode: teks };
}
/** Isi kotak angka saat dimasuki: memakai koma seperti tampilannya, dan terbaca kembali oleh `bacaAngka` sebagai angka yang sama. */
export const teksAngka = (n: number) => String(n).replace(".", ",");

// Selisih jam DINDING Pusat terhadap komputer ini (ms): tanggal dan jam yang terbaca di jam Pusat dikurangi yang terbaca di jam komputer ini,
// tanpa memperhitungkan zona waktu. Nol di mode Tunggal dan di komputer Pusat. Diisi `terapkanJamPusat` (lewat `sinkronJamPusat`, src/api/pusat.ts).
// Zona Windows di komputer kasir sering salah (bawaan Pacific, jam diatur manual supaya tampil WIB), jadi selisih epoch tidak boleh dipakai:
// tanggalnya bisa mundur sehari selama belasan jam setiap hari (rancangan 4.3).
let selisihJamMs = 0;

/** Baca "YYYY-MM-DD HH:MM:SS" sebagai jam dinding di zona komputer ini (tanpa mengubah zona). `null` bila bentuknya salah. */
export function parseSebagaiLokalNaif(teks: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(teks).trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  return new Date(y, mo - 1, d, h, mi, s).getTime();
}

/**
 * Pakai jam Pusat dari perintah lokal `jam_pusat`. Hanya yang `dariPusat` (komputer Kasir yang sedang tersambung) yang dipakai;
 * selain itu (null, Tunggal, Pusat) selisihnya kembali ke nol.
 */
export function terapkanJamPusat(j: { dariPusat: boolean; dinding: string } | null | undefined, sekarangMs: number = Date.now()) {
  const pusat = j?.dariPusat ? parseSebagaiLokalNaif(j.dinding) : null;
  selisihJamMs = pusat === null ? 0 : pusat - sekarangMs;
}

/** Waktu sekarang menurut jam Pusat (jam komputer ini bila tidak tersambung ke Pusat). Komponen lokalnya (tanggal, jam) sama dengan jam dinding Pusat. */
export function sekarang(sekarangMs: number = Date.now()): Date {
  return new Date(sekarangMs + selisihJamMs);
}

export function today(sekarangMs?: number): string {
  return localDate(sekarang(sekarangMs));
}

export function localDate(d: Date): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function firstOfMonth(iso = today()): string {
  return iso.slice(0, 8) + "01";
}

export const tglID = (iso: unknown) => {
  const s = String(iso ?? "");
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s;
};

// ---- Multi satuan & harga (meniru kolom SATUAN1..5, HRGMULTISATUAN, HRGLEVEL, HRGTINGKAT) ----

export interface Unit {
  satuan: string;
  konversi: number;
  hargaJual: number;
  hargaBeli: number;
  /** Satuan tambahan yang punya harga jual sendiri. Namanya bebas dari toko, mis. HRW atau BND10 untuk harga warung. */
  hargaSendiri?: boolean;
}

/** Isi satuan tambahan. Toko Pro lama menerima isi kosong atau 0 (penjualannya tidak mengurangi stok). Di sini dihitung 1 barang. */
export const isiSatuan = (konversi: unknown): number => {
  const k = Number(konversi) || 0;
  return k > 0 ? k : 1;
};

export function unitsOf(b: Row): Unit[] {
  const base: Unit = { satuan: b.kodesatuan || "PCS", konversi: 1, hargaJual: Number(b.hrgjual) || 0, hargaBeli: Number(b.hrgbeli) || 0 };
  const list = [base];
  for (let n = 1; n <= 5; n++) {
    const sat = (b[`satuan${n}`] || "").trim();
    const multi = Number(b[`hrgmultisatuan${n}`]) || 0;
    const per = Number(b[`hrgsatuan${n}`]) || 0;
    const hargaSendiri = multi > 0 || per > 0;
    // Tanpa isi dan tanpa harga berarti barisnya memang belum diisi.
    if (!sat || (!(Number(b[`konversi${n}`]) > 0) && !hargaSendiri)) continue;
    const k = isiSatuan(b[`konversi${n}`]);
    list.push({
      satuan: sat,
      konversi: k,
      hargaJual: multi > 0 ? multi : per > 0 ? per * k : base.hargaJual * k,
      hargaBeli: base.hargaBeli * k,
      hargaSendiri,
    });
  }
  return list;
}

/**
 * Posisi satuan sebuah baris nota di daftar satuan barangnya; -1 kalau satuannya sudah tidak ada.
 * Nama saja tidak cukup, karena toko bisa memakai nama yang sama dua kali, mis. PCS eceran dan PCS isi 10.
 */
export function indeksSatuan(units: Unit[], satuan: string, konversi: unknown, harga: unknown): number {
  const senama = units.map((_, i) => i).filter((i) => units[i].satuan === satuan);
  const seisi = senama.filter((i) => units[i].konversi === Number(konversi));
  const calon = seisi.length ? seisi : senama;
  return calon.find((i) => units[i].hargaJual === Number(harga)) ?? calon[0] ?? -1;
}

/**
 * Harga jual per satuan dengan aturan harga level pelanggan dan harga grosir (tingkat).
 * Seperti Toko Pro lama, satuan yang dipilih kasir memakai harganya sendiri walaupun isinya 1. Harga level hanya dipakai kalau
 * lebih murah dari harga baris itu (0x75c85f), dan harga grosir menggantikan harga satuan sendiri kalau lebih murah.
 */
export function hargaJual(b: Row, unit: Unit, jml: number, levelPelanggan: string, aktifLevel: boolean): number {
  if (unit.konversi !== 1) return unit.hargaJual;
  const sendiri = unit.hargaSendiri && unit.hargaJual > 0;
  let harga = sendiri ? unit.hargaJual : Number(b.hrgjual) || 0;
  const m = /(\d)/.exec(levelPelanggan || "");
  if (aktifLevel && m) {
    const lv = Number(b[`hrglevel${m[1]}`]) || 0;
    if (lv > 0 && lv < harga) harga = lv;
  }
  const tanpaGrosir = harga;
  let minTerpenuhi = 0;
  for (let n = 1; n <= 5; n++) {
    const min = Number(b[`minhrg${n}`]) || 0;
    const h = Number(b[`hrgtingkat${n}`]) || 0;
    if (min > 0 && h > 0 && jml >= min && min >= minTerpenuhi) {
      minTerpenuhi = min;
      harga = h;
    }
  }
  return sendiri ? Math.min(tanpaGrosir, harga) : harga;
}
