import { useEffect, useMemo, useRef, useState } from "react";
import { InputTanggal } from "@/components/InputTanggal";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { errText } from "../api";
import { inventoriApi, RiwayatBaris, RiwayatStok as Riwayat } from "../api/inventori";
import { localDate, tglID, today } from "../format";
import { Alert } from "../components/Modal";
import { GridCol, ModalFrame, VbGrid } from "../vb/VbGrid";
import { q2 } from "./masterLib";
import { DIALOG_ISI, DIALOG_KAKI } from "../components/KerangkaDialog";

/** Tanggal yang sama tiga bulan sebelum `iso` (31 Mei → 28/29 Februari, bukan Maret). */
function tigaBulanLalu(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const awal = new Date(y, m - 4, 1);
  const akhirBulan = new Date(awal.getFullYear(), awal.getMonth() + 1, 0).getDate();
  return localDate(new Date(awal.getFullYear(), awal.getMonth(), Math.min(d, akhirBulan)));
}

const angka = (n: number) => (n ? q2(n) : "");

function noTrans(r: RiwayatBaris) {
  if (r.baris === "tanpanota") return <span className="font-medium text-destructive">Tanpa nota</span>;
  return r.notrans;
}

function jenis(r: RiwayatBaris) {
  if (r.baris === "sebelum") return `Sebelum ${tglID(r.tgl)}`;
  return r.jenis;
}

function keterangan(r: RiwayatBaris) {
  if (r.kode === "SA") return `Stok awal diubah menjadi ${q2(r.jml)}`;
  if (r.baris === "tanpanota") return r.notrans ? `Nota ${r.notrans} sudah tidak ada` : "Notanya sudah tidak ada";
  return r.ket;
}

const COLS: GridCol<RiwayatBaris>[] = [
  { title: "Tanggal", width: 88, render: (r) => (r.baris === "nota" ? tglID(r.tgl) : "") },
  { title: "No. Transaksi", width: 120, render: noTrans },
  { title: "Jenis", width: 130, render: (r) => (r.baris === "awal" || r.baris === "sebelum" ? <span className="font-semibold">{jenis(r)}</span> : jenis(r)) },
  { title: "Pelanggan/Supplier", width: 170, render: (r) => r.nama },
  { title: "Masuk", width: 80, align: "right", render: (r) => angka(r.masuk) },
  { title: "Keluar", width: 80, align: "right", render: (r) => angka(r.keluar) },
  { title: "Sisa", width: 88, align: "right", render: (r) => <span className="font-semibold">{q2(r.sisa)}</span> },
  { title: "Keterangan", width: 220, render: keterangan },
];

/**
 * Riwayat Stok satu barang: dari mana angka Stok Akhir di Data Barang berasal.
 * Sisa dihitung di Pusat dari stok awal ditambah semua transaksi, jadi baris terakhir sama dengan Stok Akhir.
 */
export function RiwayatStok(props: { kodebarang: string; onClose: () => void }) {
  const [sampai, setSampai] = useState(() => today());
  const [dari, setDari] = useState(() => tigaBulanLalu(today()));
  const [data, setData] = useState<Riwayat | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const seq = useRef(0);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const n = ++seq.current;
    inventoriApi.riwayatStok(props.kodebarang, dari, sampai)
      .then((r) => {
        if (n !== seq.current) return;
        setData(r);
        setErr("");
        setSel(r.baris.length ? String(r.baris.length - 1) : null);
      })
      .catch((e) => { if (n === seq.current) setErr(errText(e)); });
  }, [props.kodebarang, dari, sampai]);

  // Fokus ke tabel setelah dibuka, supaya panah atas/bawah langsung bisa dipakai.
  const fokusAwal = useRef(true);
  useEffect(() => {
    if (!data || !fokusAwal.current) return;
    fokusAwal.current = false;
    gridRef.current?.querySelector<HTMLElement>("[data-slot=vbg]")?.focus();
  }, [data]);

  const baris = data?.baris ?? [];
  const b = data?.barang;
  const kotak = (label: string, isi: string, className = "") => (
    <div className="flex min-w-0 flex-col gap-1">
      <Label className="text-xs font-medium text-foreground">{label}</Label>
      <Input aria-label={label} readOnly value={isi} className={`h-8 bg-muted text-xs ${className}`} />
    </div>
  );
  const keyOf = useMemo(() => {
    const idx = new Map(baris.map((r, i) => [r, String(i)]));
    return (r: RiwayatBaris) => idx.get(r) ?? "";
  }, [baris]);

  return (
    <ModalFrame title="Riwayat Stok" width={1000} height={640} onClose={props.onClose}>
      <div className="flex size-full min-h-0 flex-col bg-background font-sans text-xs text-foreground" data-form="RiwayatStok">
        <div className={cn("flex min-h-0 flex-1 flex-col gap-3", DIALOG_ISI)}>
          <div className="grid grid-cols-[8rem_minmax(0,1fr)_6rem_8rem] gap-3">
            {kotak("Kode Barang", String(b?.kodebarang ?? props.kodebarang))}
            {kotak("Nama Barang", String(b?.namabarang ?? ""), "font-medium")}
            {kotak("Satuan", String(b?.kodesatuan ?? ""))}
            <div className="flex flex-col gap-1">
              <Label className="text-xs font-medium text-foreground">Stok Akhir</Label>
              <div data-slot="stok-akhir" className="flex h-8 items-center justify-end rounded-md bg-display px-2.5 text-sm font-bold text-display-foreground tabular-nums">
                {b ? q2(b.stokakhir) : ""}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex flex-col gap-1">
              <Label htmlFor="rs-dari" className="text-xs font-medium text-foreground">Dari Tanggal</Label>
              <InputTanggal id="rs-dari" value={dari} onChange={(e) => e.target.value && setDari(e.target.value)} className="h-8 w-36 text-xs tabular-nums" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="rs-sampai" className="text-xs font-medium text-foreground">Sampai Tanggal</Label>
              <InputTanggal id="rs-sampai" value={sampai} onChange={(e) => e.target.value && setSampai(e.target.value)} className="h-8 w-36 text-xs tabular-nums" />
            </div>
            <p className="pb-2 text-xs text-muted-foreground">
              Transaksi sebelum tanggal mulai digabung dalam satu baris, jadi Sisa tetap dihitung dari stok awal.
            </p>
          </div>

          {err && <Alert>{err}</Alert>}
          {data && !data.cocok && (
            <Alert>
              Stok Akhir barang ini berbeda dengan jumlah di riwayatnya. Ini terjadi kalau sebagian notanya tidak tercatat di kode ini, misalnya karena
              kodenya pernah diganti di Toko Pro lama. Yang dipakai kasir adalah Stok Akhir. Kalau jumlah di rak berbeda, betulkan lewat Stok Opname.
            </Alert>
          )}

          <div className="min-h-0 flex-1" ref={gridRef}>
            {data?.jasa ? (
              <div className="grid h-full place-items-center rounded-md border border-border bg-card text-sm text-muted-foreground">
                Barang ini berjenis Jasa, jadi tidak punya stok dan riwayatnya.
              </div>
            ) : (
              <VbGrid cols={COLS} rows={baris} rowKey={keyOf} selected={sel} onSelect={setSel} sortable={false} showStatus={false} />
            )}
          </div>
        </div>

        <div className={DIALOG_KAKI}>
          <div className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tabular-nums" data-vb="lblTotal">
            <span>Masuk: {q2(data?.total.masuk ?? 0)}</span>
            <span>Keluar: {q2(data?.total.keluar ?? 0)}</span>
            <span>{sampai < today() ? `Sisa per ${tglID(sampai)}` : data && !data.cocok ? "Sisa menurut riwayat" : "Stok akhir"}: {data ? q2(data.sisa) : ""}</span>
          </div>
          <Button type="button" variant="outline" size="default" data-vb="cTutup" className="h-8 gap-1.5 px-2.5 text-xs font-medium" onClick={props.onClose}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}
