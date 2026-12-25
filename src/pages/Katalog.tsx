import { useCallback, useEffect, useRef, useState } from "react";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { errText, Row } from "../api";
import { inventoriApi } from "../api/inventori";
import { useApp } from "../appContext";
import { qty, rp } from "../format";
import { GridCol, useMsgBox, VbGrid } from "../vb/VbGrid";
import { useFotoBarang } from "./fotoBarang";

const COLS: GridCol<Row>[] = [
  { title: "No", width: 45, align: "right", render: (_r, i) => i + 1 },
  { title: "Kode", width: 105, render: (r) => r.kodebarang },
  { title: "Nama Barang", width: 290, render: (r) => r.namabarang },
  { title: "Stok", width: 80, align: "right", render: (r) => qty(r.stokakhir) },
  { title: "Satuan", width: 70, render: (r) => r.kodesatuan },
  { title: "Harga Jual", width: 100, align: "right", render: (r) => rp(r.hrgjual) },
];

function Rinci(p: { label: string; nilai: unknown }) {
  return (
    <div>
      <dt className="leading-4 text-display-foreground/80">{p.label}</dt>
      <dd className="text-sm leading-5 font-semibold wrap-break-word tabular-nums">{String(p.nilai || "-")}</dd>
    </div>
  );
}

/** Katalog Barang (FrmKatalogBrg): daftar barang untuk dilihat saja, dengan rincian barang yang dipilih. */
export function Katalog() {
  const { go } = useApp();
  const msg = useMsgBox();
  const [cari, setCari] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const seq = useRef(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const muat = useCallback((q: string) => {
    const n = ++seq.current;
    inventoriApi.katalog(q)
      .then((r) => {
        const list = Array.isArray(r) ? r : [];
        if (n === seq.current) {
          setRows(list);
          setSel((s) => (list.some((x) => x.kodebarang === s) ? s : list[0]?.kodebarang ?? null));
        }
      })
      .catch((e) => msg.alert(errText(e)));
  }, [msg]);
  useEffect(() => { muat(""); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Cari sambil mengetik: tunggu sebentar setelah ketikan terakhir. Enter dan tombol Cari tetap mencari seketika.
  const pertama = useRef(true);
  useEffect(() => {
    if (pertama.current) { pertama.current = false; return; }
    const id = window.setTimeout(() => muat(cari), 250);
    return () => window.clearTimeout(id);
  }, [cari]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !msg.node) go("home"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, msg.node]);

  const cur = rows.find((r) => r.kodebarang === sel);
  const foto = useFotoBarang(cur?.kodebarang);

  return (
    <div
      className="vb-modern flex h-full min-h-0 flex-col bg-background font-sans text-xs text-foreground"
      ref={wrapRef}
      data-form="FrmKatalogBrg"
    >
      <div className="flex flex-none items-center gap-2 border-b border-border bg-bilah px-tepi py-2.5">
        <Label className="shrink-0 text-xs font-semibold text-foreground">Cari Barang</Label>
        <div className="flex-1" data-vb="tCari">
          <Input aria-label="Cari Barang"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Ketik kode, barcode, atau nama barang…"
            className="h-8 border-isian bg-background text-xs"
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); muat(cari); }
              else if (e.key === "ArrowDown") { e.preventDefault(); wrapRef.current?.querySelector<HTMLElement>(".vbg")?.focus(); }
            }}
          />
        </div>
        <Button type="button" size="sm" className="h-8 gap-1.5 px-3 text-xs font-semibold" data-vb="cCari" onClick={() => muat(cari)}>
          <SearchIcon className="size-3.5" />
          <span>Cari</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 px-tepi py-2.5" data-vb="lsData">
        <VbGrid cols={COLS} rows={rows} rowKey={(r) => r.kodebarang} selected={sel} onSelect={setSel} />
      </div>

      {/* Yang dicari di layar ini harga dan stoknya, jadi keduanya paling besar, di panel uang seperti layar kasir. */}
      <section className="flex flex-none items-center gap-4 bg-display px-tepi py-3 text-display-foreground" aria-label="Rincian barang">
        <div className="grid h-20 w-28 flex-none place-items-center overflow-hidden rounded-md bg-display-foreground/10" data-vb="picFoto">
          {foto.src ? <img src={foto.src} alt="" className="size-full object-contain" /> : <span className="px-2 text-center text-display-foreground/75">Belum ada foto</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="truncate font-heading text-xl leading-7 font-bold" title={cur?.namabarang}>{cur?.namabarang || "Belum ada barang yang dipilih"}</div>
          {cur && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1">
              <Rinci label="Kode Barang" nilai={cur.kodebarang} />
              <Rinci label="Barcode" nilai={cur.barcode} />
              <Rinci label="Jenis / Satuan / Rak" nilai={[cur.jenis, cur.kodesatuan, cur.rak && `Rak ${cur.rak}`].filter(Boolean).join(", ")} />
              <Rinci label="Kelompok & Kategori" nilai={[cur.namakelompok, cur.namakategori].filter(Boolean).join(" / ")} />
            </dl>
          )}
        </div>
        {cur && (
          <dl className="grid flex-none grid-flow-col grid-rows-[auto_auto] items-baseline justify-items-end gap-x-8 whitespace-nowrap">
            <dt className="leading-4 text-display-foreground/80">Stok Akhir</dt>
            <dd className="angka text-2xl">{qty(cur.stokakhir)} {cur.kodesatuan ?? ""}</dd>
            <dt className="leading-4 text-display-foreground/80">Harga Jual</dt>
            <dd className="angka text-4xl lg:text-5xl">
              <span className="mr-1 text-lg font-medium text-display-foreground/80">Rp</span>{rp(cur.hrgjual)}
            </dd>
          </dl>
        )}
      </section>

      <div className="flex flex-none justify-end bg-bilah px-tepi py-2.5">
        <Button type="button" variant="outline" size="default" className="h-8 gap-1.5 px-2.5 text-xs font-medium" data-vb="cTutup" onClick={() => go("home")}>
          <span>Tutup</span>
          <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
        </Button>
      </div>
      {msg.node}
    </div>
  );
}
