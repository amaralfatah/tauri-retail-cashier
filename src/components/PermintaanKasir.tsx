import { useState } from "react";
import { MonitorIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { pusat, type PermintaanSambung } from "@/api/pusat";
import { errText } from "../api";
import { useApp } from "../appContext";
import { muatStatusPusat, useStatusPusat } from "../lib/statusPusat";

/**
 * Komputer kasir yang menunggu izin (rancangan 5.6): garis di atas layar kerja (`garis`) atau daftar di layar Komputer Pusat.
 * Tombolnya tidak mengambil fokus, supaya scan barang di layar kasir tidak terganggu dan Enter tidak menekannya tanpa sengaja.
 */
export function PermintaanKasir(props: { garis?: boolean }) {
  const { user } = useApp();
  const { komputer } = useStatusPusat();
  const [sibuk, setSibuk] = useState(false);
  const [err, setErr] = useState("");
  const daftar = komputer?.mode === "pusat" ? komputer.permintaan ?? [] : [];
  if (!daftar.length && !err) return null;
  const manager = user.level === "Manager";

  const jawab = async (p: PermintaanSambung, izinkan: boolean) => {
    if (sibuk) return;
    setSibuk(true);
    setErr("");
    try { await pusat.jawabPermintaan(p.id, izinkan); }
    catch (e) { setErr(errText(e)); window.setTimeout(() => setErr(""), 8000); }
    finally { await muatStatusPusat(); setSibuk(false); }
  };
  const tahanFokus = (e: React.MouseEvent) => e.preventDefault();
  const baris = cn("flex items-center gap-2.5 text-xs text-foreground", props.garis
    ? "border-b border-warning/40 bg-[color-mix(in_oklab,var(--warning)_15%,var(--background))] px-tepi py-2" : "rounded-md border border-warning/40 bg-[color-mix(in_oklab,var(--warning)_15%,var(--background))] px-3 py-2");
  return (
    <div className={cn("no-print flex flex-none flex-col", !props.garis && "gap-2")} role="region" aria-label="Komputer kasir yang menunggu izin" data-slot="permintaan-kasir">
      {err && <div role="alert" className={baris}><span className="flex-1">{err}</span></div>}
      {daftar.map((p) => (
        <div key={p.id} role="status" className={baris}>
          <MonitorIcon aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">
            <strong>{p.namaKomputer}</strong> ({p.alamat}) ingin tersambung ke Pusat ini.{" "}
            {manager
              ? <>Pastikan angka di layarnya <strong className="text-sm tracking-wider tabular-nums">{p.angka}</strong>.</>
              : "Minta Manager masuk di komputer ini untuk mengizinkannya."}
          </span>
          {manager && (
            <>
              <Button type="button" variant="destructive" size="sm" disabled={sibuk} className="h-8 bg-background px-3 text-xs dark:bg-background"
                aria-label={`Tolak ${p.namaKomputer}`} onMouseDown={tahanFokus} onClick={() => void jawab(p, false)}>Tolak</Button>
              <Button type="button" variant="default" size="sm" disabled={sibuk} className="h-8 px-3 text-xs font-semibold"
                aria-label={`Izinkan ${p.namaKomputer}`} onMouseDown={tahanFokus} onClick={() => void jawab(p, true)}>Izinkan</Button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
