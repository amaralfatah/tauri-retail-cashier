/**
 * Draf isian: barang yang sudah dimasukkan ke tabel disimpan di komputer ini, supaya tidak hilang saat layar ditutup,
 * aplikasi mati, atau listrik padam. Disimpan di localStorage, bukan database, karena komputer Kasir tidak membuka database.
 *
 * Tiap layar dan tiap pengguna punya satu simpanan: `aktif` = isian yang sedang dikerjakan, `sisa` = isian lama yang belum
 * dilanjutkan atau dibuang. Isian baru tidak pernah menimpa sisa. File ini tanpa React supaya bisa dites dengan `npm run tes:draf`.
 */
export interface Draf<T = unknown> {
  /** Kapan terakhir diubah (epoch ms). */
  waktu: number;
  /** Jumlah baris barang, untuk ditampilkan di kartu tawaran. */
  jumlah: number;
  isi: T;
}
export interface Simpanan<T = unknown> { aktif: Draf<T> | null; sisa: Draf<T>[] }

const AWALAN = "kasirjet.draf.";
const VERSI = 1;
/** Draf yang lebih tua dari ini tidak ditawarkan lagi. */
export const UMUR_DRAF = 7 * 24 * 60 * 60 * 1000;
/** Isian lama yang disimpan paling banyak sekian, yang terbaru lebih dulu. */
export const MAKS_SISA = 3;

export const kunciDraf = (layar: string, iduser: string) => `${AWALAN}${layar}.${iduser.trim().toLowerCase()}`;

const sah = (d: unknown): d is Draf => {
  const x = d as Draf | null;
  return !!x && typeof x === "object" && Number.isFinite(x.waktu) && Number(x.jumlah) > 0 && !!x.isi && typeof x.isi === "object";
};

export function bacaSimpanan<T>(kunci: string, sekarangMs = Date.now()): Simpanan<T> {
  try {
    const mentah = JSON.parse(localStorage.getItem(kunci) ?? "null") as { v?: number; aktif?: unknown; sisa?: unknown } | null;
    if (!mentah || mentah.v !== VERSI) return { aktif: null, sisa: [] };
    const segar = (d: unknown) => sah(d) && sekarangMs - d.waktu < UMUR_DRAF;
    return {
      aktif: segar(mentah.aktif) ? (mentah.aktif as Draf<T>) : null,
      sisa: (Array.isArray(mentah.sisa) ? mentah.sisa : []).filter(segar) as Draf<T>[],
    };
  } catch {
    return { aktif: null, sisa: [] };
  }
}

export function tulisSimpanan<T>(kunci: string, s: Simpanan<T>): boolean {
  try {
    if (!s.aktif && !s.sisa.length) localStorage.removeItem(kunci);
    else localStorage.setItem(kunci, JSON.stringify({ v: VERSI, aktif: s.aktif, sisa: s.sisa }));
    return true;
  } catch (e) {
    console.warn("Draf isian tidak bisa disimpan di komputer ini.", e);
    return false;
  }
}

/** Layar dibuka: isian yang tertinggal dari kunjungan sebelumnya menjadi sisa. Aman dipanggil berulang. */
export function bukaSimpanan<T>(kunci: string, sekarangMs = Date.now()): Simpanan<T> {
  const s = bacaSimpanan<T>(kunci, sekarangMs);
  const baru: Simpanan<T> = { aktif: null, sisa: (s.aktif ? [s.aktif, ...s.sisa] : s.sisa).slice(0, MAKS_SISA) };
  tulisSimpanan(kunci, baru);
  return baru;
}

/** Tanggal transaksi yang dipakai saat draf dilanjutkan: tanggal yang sengaja diganti tetap, selain itu tanggal hari ini. */
export const tglDraf = (d: { tgl: string; hari: string }, hariIni: string) => (d.tgl && d.tgl !== d.hari ? d.tgl : hariIni);

/**
 * Apakah semua baris draf sudah ada di transaksi tersimpan bernomor sama? Penyimpanan browser ditulis ke disk beberapa detik
 * setelah berubah, jadi kalau listrik padam tepat setelah Simpan, draf bisa muncul lagi padahal transaksinya sudah tercatat.
 */
export function sudahTersimpan(baris: { kode: string; jml: number }[], detail: Record<string, unknown>[] | undefined): boolean {
  if (!baris.length || !detail?.length) return false;
  const sisa = detail.map((d) => ({ kode: String(d.kodebarang ?? "").toUpperCase(), jml: Number(d.jmljual ?? d.jml) || 0 }));
  return baris.every((b) => {
    const i = sisa.findIndex((d) => d.kode === b.kode.toUpperCase() && Math.abs(d.jml - b.jml) < 0.005);
    if (i < 0) return false;
    sisa.splice(i, 1);
    return true;
  });
}

const JAM = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });
const TGL = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
/** "hari ini 14.05", "kemarin 16.40", "18 Des 09.12". */
export function waktuDraf(ms: number, sekarangMs = Date.now()): string {
  const hari = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const beda = Math.round((hari(sekarangMs) - hari(ms)) / 86_400_000);
  const jam = JAM.format(ms).replace(":", ".");
  return beda === 0 ? `hari ini ${jam}` : beda === 1 ? `kemarin ${jam}` : `${TGL.format(ms)} ${jam}`;
}
