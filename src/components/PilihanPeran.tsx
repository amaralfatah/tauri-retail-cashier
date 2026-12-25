import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "cn";
import { kasir, pusat, type ModePusat, type StatusKomputer } from "@/api/pusat";
import { muatStatusPusat } from "@/lib/statusPusat";
import { PilihPusat, tujuanPusat, type IsianPusat, type Menunggu } from "./PilihPusat";

const PILIHAN: { nilai: ModePusat; judul: string; isi: string }[] = [
  { nilai: "tunggal", judul: "Hanya di komputer ini", isi: "Pilih ini kalau toko Anda hanya punya satu komputer kasir." },
  { nilai: "pusat", judul: "Jadikan komputer ini Pusat", isi: "Data toko disimpan di sini, dan komputer kasir lain tersambung ke komputer ini." },
  { nilai: "kasir", judul: "Sambungkan ke Pusat", isi: "Pilih ini kalau di toko Anda sudah ada komputer Pusat. KasirJet mencarinya untuk Anda." },
];

export interface IsianPeran extends IsianPusat { mode: ModePusat }

/** Pilihan peran komputer ini: dipakai layar pilihan awal dan layar Komputer Pusat. Enter dikirim ke `onEnter`. */
export function PilihanPeran(props: {
  nilai: IsianPeran;
  onUbah: (n: IsianPeran) => void;
  /** Nama Pusat terisi dari Toko Pro lama di komputer ini. */
  dariLama?: boolean;
  disabled?: boolean;
  onEnter?: () => void;
  autoFocus?: boolean;
  /** Menunggu izin dari Pusat (`useIzinPusat`). */
  menunggu: Menunggu | null;
  onBatal: () => void;
}) {
  const { nilai, onUbah } = props;
  const enter = (e: React.KeyboardEvent) => {
    // Baris di dalam daftar juga memakai penangan ini, jadi Enter yang sudah ditangani tidak dikirim dua kali.
    if (e.defaultPrevented) return;
    if (e.key === "Enter" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); props.onEnter?.(); }
  };
  return (
    <RadioGroup
      value={nilai.mode}
      onValueChange={(v) => onUbah({ ...nilai, mode: v as ModePusat })}
      disabled={props.disabled}
      onKeyDown={enter}
      aria-label="Cara memakai KasirJet"
      className="gap-2"
    >
      {PILIHAN.map((p) => {
        const aktif = nilai.mode === p.nilai;
        return (
          <div key={p.nilai} className={cn("rounded-md border bg-card transition-colors", aktif ? "border-primary ring-1 ring-primary" : "border-border")}>
            <label className="flex cursor-pointer items-start gap-3 p-3">
              <RadioGroupItem value={p.nilai} className="mt-0.5" autoFocus={props.autoFocus && aktif} />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold text-foreground">{p.judul}</span>
                <span className="text-xs text-muted-foreground">{p.isi}</span>
              </span>
            </label>
            {aktif && p.nilai === "pusat" && (
              <div className="flex flex-col gap-1.5 border-t border-border px-3 py-2 text-xs text-foreground">
                <p>Biarkan komputer ini menyala dan KasirJet tetap terbuka selama toko buka, supaya komputer kasir bisa menyimpan transaksi.</p>
                <p>Windows akan meminta izin supaya komputer kasir bisa tersambung. Pilih <strong>Ya</strong> saat ditanya.</p>
              </div>
            )}
            {aktif && p.nilai === "kasir" && (
              <div className="flex flex-col gap-3 border-t border-border p-3" onKeyDown={enter}>
                <PilihPusat id="pusat" nilai={nilai} onUbah={(p) => onUbah({ ...p, mode: "kasir" })} langsungCari dariLama={props.dariLama}
                  disabled={props.disabled} menunggu={props.menunggu} onBatal={props.onBatal} />
              </div>
            )}
          </div>
        );
      })}
    </RadioGroup>
  );
}

/**
 * Terapkan pilihan peran. `awal` = layar pilihan awal (sebelum ada yang masuk), selain itu Manager yang mengubahnya.
 * Untuk Kasir: Pusat yang dituju disimpan, lalu disambungkan dengan kode, atau lewat izin Manager (`minta`) bila tanpa kode.
 */
export async function terapkanPeran(n: IsianPeran, awal: boolean, minta: (nama: string) => Promise<void>): Promise<StatusKomputer | null> {
  if (n.mode === "kasir") {
    const t = tujuanPusat(n);
    if (awal) await pusat.awalPilih("kasir", t.nama, t.alamat); else await kasir.atur(t.nama, t.alamat);
    if (t.kode) await kasir.sambung(t.kode); else await minta(t.nama);
  } else {
    const s = awal ? await pusat.awalPilih(n.mode) : await pusat.aturMode(n.mode);
    // Windows bertanya izin di sini. Kalau ditolak, komputer tetap jadi Pusat dan layar Komputer Pusat menyediakan tombol Beri izin.
    if (n.mode === "pusat" && (s.izinFirewall === "belum" || s.izinFirewall === "berbeda")) await pusat.beriIzin().catch(() => undefined);
  }
  return muatStatusPusat();
}
