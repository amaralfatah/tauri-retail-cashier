import { useEffect } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { JamPusat, StatusKomputer } from "@/api/pusat";
import { bacaVersi, bukaPembaruan, cekPembaruan, usePembaruan } from "../lib/pembaruan";
import { bandingVersi, useStatusPusat } from "../lib/statusPusat";
import { IkonMenu, type NamaIkon } from "./IkonMenu";
import { PermintaanKasir } from "./PermintaanKasir";

export type Nada = "success" | "warning" | "destructive";
export interface Ringkasan { ikon: NamaIkon; nada: Nada; teks: string; singkat: string }

export const WARNA_NADA: Record<Nada, { teks: string; titik: string }> = {
  success: { teks: "text-success", titik: "bg-success" },
  warning: { teks: "text-warning-ikon", titik: "bg-warning" },
  destructive: { teks: "text-destructive", titik: "bg-destructive" },
};

/** Ringkasan status untuk ikon di bilah atas, status bar, dan layar Komputer Pusat (rancangan 7.2). `null` di mode Tunggal. */
export function ringkasStatus(k: StatusKomputer | null): Ringkasan | null {
  if (!k || k.mode === "tunggal") return null;
  if (k.mode === "pusat") {
    if (k.galat) return { ikon: "peringatan", nada: "warning", teks: k.galat, singkat: "Pusat" };
    if (k.izinFirewall === "belum" || k.izinFirewall === "berbeda") {
      return { ikon: "peringatan", nada: "warning", singkat: "Pusat", teks: "Pusat: komputer kasir belum bisa tersambung, izin Windows belum ada" };
    }
    const n = k.kasirTersambung ?? 0;
    return { ikon: "pusat", nada: "success", singkat: "Pusat",
      teks: n > 0 ? `Pusat: ${n} komputer kasir tersambung` : "Pusat: belum ada komputer kasir yang tersambung" };
  }
  const nama = k.kasir.namaPusat || k.kasir.pusat || "Pusat";
  switch (k.kasir.status) {
    case "tersambung": return { ikon: "tersambung", nada: "success", teks: `Tersambung ke ${nama}`, singkat: "Tersambung" };
    case "menyambung": return { ikon: "tersambung", nada: "warning", teks: `Menyambung lagi ke ${nama}…`, singkat: "Menyambung" };
    case "terputus": return { ikon: "terputus", nada: "destructive", teks: "Pusat tidak terjangkau", singkat: "Terputus" };
    case "versi-beda": return { ikon: "peringatan", nada: "warning", teks: "Versi KasirJet berbeda dengan Pusat", singkat: "Versi beda" };
    case "perawatan": return { ikon: "perawatan", nada: "warning", teks: "Pusat sedang memulihkan data", singkat: "Perawatan" };
    case "ditolak": return { ikon: "diputus", nada: "destructive", teks: "Diputus dari Pusat", singkat: "Diputus" };
    default: return { ikon: "belumTersambung", nada: "warning", teks: `Belum tersambung ke ${nama}`, singkat: "Belum tersambung" };
  }
}

/** Peringatan bila jam komputer ini berbeda dengan Pusat (rancangan 7.2). `null` bila jam cocok atau bukan komputer kasir. */
export function teksJamBeda(j: JamPusat | null): string | null {
  if (!j?.berbeda || !j.dariPusat) return null;
  const menit = Math.max(1, Math.round(Math.abs(j.selisihDetik) / 60));
  return `Jam di komputer ini berbeda ${menit} menit dengan Pusat`;
}

/** Ikon status di bilah atas. Tidak tampil di mode Tunggal. Klik membuka layar Komputer Pusat. */
export function IkonStatusPusat(props: { onBuka: () => void }) {
  const { komputer, jam } = useStatusPusat();
  const r = ringkasStatus(komputer);
  const jamBeda = teksJamBeda(jam);
  if (!r) return null;
  // Setinggi baris menu: ikon di atas, nama di bawah.
  const ukuran = "size-7 @max-[1000px]/nav:size-6 [@media(max-height:640px)]:size-5";
  const gaya = cn("relative border-0 font-heading text-xs font-semibold text-bingkai-foreground hover:bg-bingkai-foreground/14 hover:text-bingkai-foreground focus-visible:ring-2 focus-visible:ring-bingkai-foreground focus-visible:ring-offset-0 focus-visible:ring-inset dark:hover:bg-bingkai-foreground/14", "my-[5px] h-auto min-w-14 flex-col gap-0.5 self-stretch rounded-md px-1.5 @max-[1000px]/nav:min-w-7.5 @max-[1000px]/nav:px-0.5");
  return (
    <>
      {jamBeda && (
        <Button type="button" variant="ghost" size="default" data-slot="ikon-jam-beda" aria-label={jamBeda} title={jamBeda}
          className={cn(gaya, "text-warning hover:text-warning")} onMouseDown={(e) => e.preventDefault()} onClick={props.onBuka}>
          <IkonMenu nama="jamBeda" className={ukuran} />
        </Button>
      )}
      <Button type="button" variant="ghost" size="default" data-slot="ikon-status-pusat" aria-label={r.teks} title={r.teks}
        className={gaya}
        onMouseDown={(e) => e.preventDefault()} onClick={props.onBuka}>
        {/* Titiknya diberi cincin putih, karena hijau dan merah sulit terlihat langsung di atas biru. */}
        <span className="relative">
          <IkonMenu nama={r.ikon} className={ukuran} />
          <span aria-hidden className={cn("absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-bingkai-foreground", WARNA_NADA[r.nada].titik)} />
        </span>
        <span className="hidden leading-4 @min-[1000px]/nav:inline">{r.singkat}</span>
      </Button>
    </>
  );
}

/** Garis di atas layar kerja. Di komputer kasir: versi berbeda (dengan arah ke pembaruan) dan jam berbeda. Di Pusat: komputer kasir yang menunggu izin. */
export function PeringatanPusat(props: { onBuka: () => void }) {
  const { komputer, jam } = useStatusPusat();
  const { versi } = usePembaruan();
  useEffect(() => { if (komputer?.mode === "kasir") void bacaVersi(); }, [komputer?.mode]);
  if (komputer?.mode === "pusat") return <PermintaanKasir garis />;
  if (komputer?.mode !== "kasir") return null;
  const baris: { kunci: string; ikon: NamaIkon; teks: string; aksi?: React.ReactNode }[] = [];
  if (komputer.kasir.status === "versi-beda") {
    const pusatBaru = !!versi && !!komputer.kasir.versiPusat && bandingVersi(komputer.kasir.versiPusat, versi) > 0;
    baris.push({
      kunci: "versi", ikon: "peringatan",
      teks: komputer.kasir.pesan || "Versi KasirJet di komputer ini berbeda dengan Pusat.",
      aksi: pusatBaru ? (
        <Button type="button" size="sm" className="h-8 px-3 text-xs font-semibold" onClick={() => { void cekPembaruan().then(() => bukaPembaruan()); }}>
          Perbarui Sekarang
        </Button>
      ) : undefined,
    });
  }
  const jamBeda = teksJamBeda(jam);
  if (jamBeda) {
    baris.push({
      kunci: "jam", ikon: "jamBeda",
      teks: `${jamBeda}. Transaksi tetap memakai jam Pusat, tetapi sebaiknya benarkan jam Windows di komputer ini.`,
    });
  }
  if (!baris.length) return null;
  return (
    <div className="no-print flex flex-none flex-col" role="region" aria-label="Peringatan sambungan ke Pusat">
      {baris.map((b) => (
        <div key={b.kunci} className="flex items-center gap-2.5 border-b border-warning/40 bg-[color-mix(in_oklab,var(--warning)_15%,var(--background))] px-tepi py-2 text-xs text-foreground">
          <IkonMenu nama={b.ikon} className="size-5 text-warning-ikon" />
          <span className="flex-1">{b.teks}</span>
          {b.aksi}
          <Button type="button" variant="outline" size="sm" className="h-8 px-3 text-xs font-medium" onClick={props.onBuka}>Lihat</Button>
        </div>
      ))}
    </div>
  );
}
