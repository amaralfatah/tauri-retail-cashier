import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputTanggal } from "@/components/InputTanggal";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { api, Row } from "../api";
import { rp, tglID, today } from "../format";
import { GridCol, ModalFrame, VbGrid } from "../vb/VbGrid";
import { DIALOG_ISI, DIALOG_KAKI } from "./KerangkaDialog";

/** Paling banyak baris yang dikirim `list_transaksi` (`BATAS_CARI_TRANSAKSI` di `trans.rs`). */
const BATAS_CARI = 2000;

/**
 * FrmCariTransJual / FrmCariTransBeli: daftar transaksi untuk dipilih (asal retur, cetak ulang, surat jalan, SPK).
 * Tanggal awal dan akhir hari ini, daftar dimuat ulang tiap ketikan, panah bawah dari kotak cari pindah ke daftar.
 */
export function CariTransaksi(props: { kode: "TJ" | "TB"; onPick: (notrans: string) => void; onClose: () => void }) {
  const jual = props.kode === "TJ";
  const [cari, setCari] = useState("");
  const [tgl1, setTgl1] = useState(today());
  const [tgl2, setTgl2] = useState(today());
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [muat, setMuat] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let batal = false;
    const t = setTimeout(() => {
      api.listTransaksi(props.kode, tgl1, tgl2, cari)
        .then((r) => {
          const list = Array.isArray(r) ? r : [];
          if (!batal) { setRows(list); setSel((cur) => (list.some((x) => x.notrans === cur) ? cur : list[0]?.notrans ?? null)); }
        })
        .catch(() => !batal && setRows([]));
    }, 250);
    return () => { batal = true; clearTimeout(t); };
  }, [props.kode, tgl1, tgl2, cari, muat]);

  const ambil = (r?: Row) => {
    const x = r ?? rows.find((y) => y.notrans === sel);
    if (x) props.onPick(x.notrans);
  };

  const cols: GridCol<Row>[] = [
    { title: "No", width: 42, align: "right", render: (_r, i) => i + 1 },
    { title: "No. Transaksi", width: 150, render: (r) => r.notrans },
    { title: "Tanggal", width: 100, render: (r) => tglID(r.tgltrans), sortValue: (r) => String(r.tgltrans ?? "") },
    { title: jual ? "Pelanggan" : "Supplier", width: 220, render: (r) => r.kontak },
    { title: "Sales", width: 130, render: (r) => r.sales },
    { title: "Total", width: 120, align: "right", render: (r) => rp(r.totaltrans), sortValue: (r) => Number(r.totaltrans) || 0 },
  ];

  return (
    <ModalFrame title={jual ? "Cari Transaksi Penjualan" : "Cari Transaksi Pembelian"} width={780} height={548} onClose={props.onClose}>
      <div ref={root} data-form={jual ? "FrmCariTransJual" : "FrmCariTransBeli"} className="flex size-full min-h-0 flex-col font-sans text-xs text-foreground">
        <div className={cn("flex min-h-0 flex-1 flex-col gap-3", DIALOG_ISI)}>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-44 flex-1 flex-col gap-1" data-vb="tData">
            <Label className="text-xs font-medium text-foreground">Cari</Label>
            <Input aria-label="Cari"
              autoFocus
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder={jual ? "Nomor transaksi atau nama pelanggan..." : "Nomor transaksi atau nama supplier..."}
              className="h-8 text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); setMuat((n) => n + 1); }
                else if (e.key === "ArrowDown" && rows.length) {
                  e.preventDefault();
                  root.current?.querySelector<HTMLElement>('[data-slot="vbg"], .vbg')?.focus();
                }
              }}
            />
          </div>
          <div className="flex flex-col gap-1" data-vb="dtTgl1">
            <Label className="text-xs font-medium text-foreground">Dari</Label>
            <InputTanggal aria-label="Dari" value={tgl1} onChange={(e) => e.target.value && setTgl1(e.target.value)} className="h-8 w-36 text-xs tabular-nums" />
          </div>
          <div className="flex flex-col gap-1" data-vb="dtTgl2">
            <Label className="text-xs font-medium text-foreground">Sampai</Label>
            <InputTanggal aria-label="Sampai" value={tgl2} onChange={(e) => e.target.value && setTgl2(e.target.value)} className="h-8 w-36 text-xs tabular-nums" />
          </div>
          <Button type="button" variant="outline" size="default" data-vb="cOK" className="h-8 px-3 text-xs font-medium" onClick={() => setMuat((n) => n + 1)}>
            Cari
          </Button>
        </div>

        <div className="relative min-h-0 flex-1" data-vb="lsData">
          <VbGrid cols={cols} rows={rows} rowKey={(r) => String(r.notrans)} selected={sel} onSelect={setSel} onOpen={ambil}
            ket={rows.length >= BATAS_CARI ? "Yang tampil 2.000 nota terbaru. Persempit tanggalnya untuk melihat nota lain." : undefined} />
          {rows.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-8 bottom-0 grid place-items-center px-6 text-center text-sm text-muted-foreground">
              {jual ? "Transaksi tidak ditemukan. Ubah tanggal atau coba kata lain." : "Pembelian tidak ditemukan. Ubah tanggal atau coba kata lain."}
            </div>
          )}
        </div>

        </div>

        <div className={DIALOG_KAKI}>
          <span className="mr-auto text-xs text-muted-foreground">{rows.length} transaksi ditemukan</span>
          <Button type="button" variant="outline" size="default" data-vb="cClose" className="h-8 gap-1.5 px-3 text-xs font-medium" onClick={props.onClose}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" variant="default" size="default" data-vb="cAmbil" className="h-8 gap-1.5 px-3.5 text-xs font-semibold" onClick={() => ambil()}>
            <span>Ambil</span>
            <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}
