import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { bacaSimpanan, bukaSimpanan, type Draf, kunciDraf, sudahTersimpan, tulisSimpanan, waktuDraf } from "@/lib/draf";
import { api, type Row } from "../api";

const JEDA_SIMPAN = 300;

interface Pilihan<T> {
  /** Nama simpanan, satu per layar, mis. "opname". */
  layar: string;
  iduser: string;
  /** Baris barang di tabel sekarang. 0 = tidak ada yang perlu disimpan. */
  jumlah: number;
  /** Isi layar yang disimpan. Hanya dipanggil saat menyimpan. */
  isi: () => T;
  /** Nilai yang ikut disimpan; draf ditulis ulang saat salah satunya berubah. */
  pantau: unknown[];
  /** Isi layar dari draf. Kembalikan `false` kalau isiannya tidak bisa dilanjutkan (kartunya tetap tampil). */
  pulihkan: (isi: T) => Promise<boolean> | boolean;
}

/**
 * Simpan isian layar ke draf saat berubah, dan tawarkan lagi lewat `KartuDraf`. Layar tetap dibuka kosong seperti dulu;
 * isian lama hanya kembali kalau pengguna memintanya, supaya barang pelanggan lama tidak tercampur dengan yang baru.
 */
export function useDraf<T extends object>(p: Pilihan<T>) {
  const kunci = kunciDraf(p.layar, p.iduser);
  const [sisa, setSisa] = useState<Draf<T>[]>(() => bukaSimpanan<T>(kunci).sisa);
  /** Isian yang baru saja dikosongkan (Batal) atau dibuang; hilang begitu ada barang baru. */
  const [dikosongkan, setDikosongkan] = useState<Draf<T> | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const kini = useRef(p);
  kini.current = p;
  const tunda = useRef<number | null>(null);

  const ambil = (): Draf<T> => ({ waktu: Date.now(), jumlah: kini.current.jumlah, isi: kini.current.isi() });
  const tulis = useCallback((aktif: Draf<T> | null) => {
    if (tunda.current !== null) { window.clearTimeout(tunda.current); tunda.current = null; }
    const s = bacaSimpanan<T>(kunci);
    if (aktif || s.aktif) tulisSimpanan(kunci, { ...s, aktif });
  }, [kunci]);

  useEffect(() => {
    if (kini.current.jumlah === 0) return tulis(null);
    setDikosongkan(null);
    if (tunda.current !== null) window.clearTimeout(tunda.current);
    tunda.current = window.setTimeout(() => tulis(ambil()), JEDA_SIMPAN);
  }, [p.jumlah, tulis, ...p.pantau]); // eslint-disable-line react-hooks/exhaustive-deps

  // Layar ditutup atau jendela ditutup sebelum jeda simpan habis: tulis sekarang.
  useEffect(() => {
    const segera = () => { if (tunda.current !== null) tulis(ambil()); };
    window.addEventListener("pagehide", segera);
    return () => { window.removeEventListener("pagehide", segera); segera(); };
  }, [tulis]);

  const lepasSisa = (d: Draf<T>) => {
    const baru = sisa.filter((x) => x !== d);
    setSisa(baru);
    tulisSimpanan(kunci, { ...bacaSimpanan<T>(kunci), sisa: baru });
  };
  const pulihkan = async (d: Draf<T>) => {
    if (sibuk) return false;
    setSibuk(true);
    try { return await kini.current.pulihkan(d.isi); } finally { setSibuk(false); }
  };

  return {
    /** Panggil sebelum tombol Batal mengosongkan layar, supaya isiannya bisa diurungkan. */
    catatBatal: () => { if (kini.current.jumlah > 0) setDikosongkan(ambil()); },
    /** Pengguna memilih membatalkan dan menutup layar: jangan simpan isiannya. */
    lupakan: () => tulis(null),
    kartu: {
      sisa: p.jumlah === 0 ? (sisa[0] ?? null) : null,
      dikosongkan: p.jumlah === 0 ? dikosongkan : null,
      sibuk,
      onLanjutkan: async () => { const d = sisa[0]; if (d && (await pulihkan(d))) lepasSisa(d); },
      onBuang: () => { const d = sisa[0]; if (d) { lepasSisa(d); setDikosongkan(d); } },
      onUrungkan: async () => { if (dikosongkan && (await pulihkan(dikosongkan))) setDikosongkan(null); },
    },
  };
}

/** Kolom barang yang disimpan di draf tabel stok. Sisanya tidak dipakai layar itu, jadi tidak perlu memakan tempat. */
const KOLOM_BARANG = ["kodebarang", "barcode", "namabarang", "kodesatuan", "jenis", "hrgbeli", "stokawal", "stokmasuk", "stokkeluar", "stokopname", "stokakhir"];
export const barangRingkas = (b: Row): Row => Object.fromEntries(KOLOM_BARANG.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));

/** Apakah isi draf ini sudah tercatat sebagai transaksi `notrans`? Lihat `sudahTersimpan` untuk alasannya. */
export async function drafSudahTersimpan(notrans: string, baris: { kode: string; jml: number }[]): Promise<boolean> {
  if (!notrans) return false;
  const t = await api.getTransaksi(notrans).catch(() => null);
  return sudahTersimpan(baris, t?.detail);
}
export const pesanSudahTersimpan = (notrans: string) => `Isian ini sudah tersimpan dengan nomor ${notrans}, jadi tidak perlu Anda lanjutkan.`;

type IsiKartu = ReturnType<typeof useDraf>["kartu"];

/**
 * Kartu di atas baris kosong tabel. Pasang di dalam pembungkus tabel yang `relative`. Tidak menggeser kontrol dan tidak
 * mengambil fokus dari kotak scan. Tampil hanya selama tabel kosong.
 */
export function KartuDraf(props: { kartu: IsiKartu; nama: string; aktif?: boolean }) {
  const { sisa, dikosongkan, sibuk, onLanjutkan, onBuang, onUrungkan } = props.kartu;
  const aktif = props.aktif ?? true;
  const urungkan = useRef(onUrungkan);
  urungkan.current = onUrungkan;
  const bisaUrung = !!dikosongkan && aktif;

  useEffect(() => {
    if (!bisaUrung) return;
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      if (document.querySelector('[role="dialog"]')) return;
      // Ctrl+Z di kotak yang sedang berisi tetap mengurungkan ketikan di kotak itu.
      const t = e.target;
      if ((t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) && !t.readOnly && t.type !== "date" && t.value) return;
      e.preventDefault();
      void urungkan.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [bisaUrung]);

  if (!sisa && !dikosongkan) return null;
  const tahan = (e: React.MouseEvent) => e.preventDefault();
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
      <div role="status" data-slot="kartu-draf" onMouseDown={tahan}
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-foreground/25 bg-card px-4 py-2.5 text-sm text-card-foreground shadow-lg">
        {dikosongkan ? (
          <>
            <span className="font-medium">{dikosongkan.jumlah} jenis barang baru saja dikosongkan.</span>
            <Button type="button" variant="outline" className="h-8 gap-1.5 text-xs" disabled={sibuk} onClick={() => void onUrungkan()}>
              Urungkan <Kbd className="border border-border bg-muted text-foreground">Ctrl+Z</Kbd>
            </Button>
          </>
        ) : sisa && (
          <>
            <div>
              <div className="font-semibold">Ada {props.nama} yang belum selesai</div>
              <div className="text-xs text-muted-foreground tabular-nums">{sisa.jumlah} jenis barang, terakhir diisi {waktuDraf(sisa.waktu)}</div>
            </div>
            <div className="flex gap-1.5">
              <Button type="button" variant="outline" className="h-8 text-xs" disabled={sibuk} onClick={onBuang}>Buang</Button>
              <Button type="button" className="h-8 text-xs" disabled={sibuk} onClick={() => void onLanjutkan()}>Lanjutkan</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
