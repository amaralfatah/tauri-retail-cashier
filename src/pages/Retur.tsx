import { pesanKodeTidakAda } from "@/lib/pesanBarang";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputTanggal } from "@/components/InputTanggal";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { api, errText, Row } from "../api";
import { returApi, ReturSumber } from "../api/retur";
import { useApp } from "../appContext";
import { barangRingkas, drafSudahTersimpan, KartuDraf, pesanSudahTersimpan, useDraf } from "../components/DrafIsian";
import { tglDraf } from "@/lib/draf";
import { hitungRetur, isiKemasan } from "@/lib/hitungRetur";
import { CariBarang } from "../components/CariBarang";
import { EntryGrid, type EntryGridCol, GridKodeInput, useEntryMinRows } from "../components/EntryGrid";
import { CariTransaksi } from "../components/CariTransaksi";
import { toast } from "sonner";
import { buktiReturTeks, cetakStruk } from "../components/Struk";
import { Modal } from "../components/Modal";
import { qty, rp, tglID, today } from "../format";
import { GridCol, useMsgBox, VbGrid } from "../vb/VbGrid";
import { CariMaster } from "./keuanganLib";
import { NumInput } from "./Transaksi";

/** jual = Retur Penjualan, beli = Retur Pembelian per Transaksi, brg = Retur Pembelian per Barang. */
export type ReturMode = "jual" | "beli" | "brg";

const FORM: Record<ReturMode, string> = { jual: "FrmTransJualRetur", beli: "FrmTransBeliRetur", brg: "FrmTransBeliReturBrg" };
const KODE: Record<ReturMode, string> = { jual: "RJ", beli: "RB", brg: "RB" };

interface Baris { b: Row; nama?: string; jml: number; harga: number }

/** Isi layar yang disimpan sebagai draf. Retur per transaksi cukup menyimpan nomor asalnya; barangnya diambil ulang. */
interface IsiDraf {
  tgl: string; hari: string; notrans: string; catatan: string; kasir: { kode: string; nama: string };
  asal: string; jmlRetur: Record<number, number>; baris: { kode: string; jml: number }[];
  barisan: Baris[]; pemasok: Row | null;
  /** Baris yang diretur per satuan dasar. */
  dasar?: Record<number, boolean>; sales?: Row;
}

export function Retur({ mode }: { mode: ReturMode }) {
  const { user, go, setting } = useApp();
  const msg = useMsgBox();
  const [tgl, setTgl] = useState(today());
  const [kasir, setKasir] = useState({ kode: user.kodekaryawan, nama: user.namakaryawan });
  // Pelanggan / pemasok / sales yang dipilih manual lewat tombol [?] (transaksi asal menggantikannya).
  const [manual, setManual] = useState<{ kontak?: Row; sales?: Row }>({});
  const [cariLain, setCariLain] = useState<null | "kasir" | "pelanggan" | "sales">(null);
  const [bukti, setBukti] = useState<{ header: Row; detail: Row[] } | null>(null);
  const [notrans, setNotrans] = useState("");
  const [catatan, setCatatan] = useState("");
  const [sumber, setSumber] = useState<ReturSumber | null>(null);
  const [jmlRetur, setJmlRetur] = useState<Record<number, number>>({});
  /** Baris kemasan yang jumlah returnya diisi dalam satuan dasar, mis. PCS dari BND10. */
  const [dasar, setDasar] = useState<Record<number, boolean>>({});
  const [barisan, setBarisan] = useState<Baris[]>([]);
  const [pemasok, setPemasok] = useState<Row | null>(null);
  const [cariTrans, setCariTrans] = useState(false);
  const [cariBarang, setCariBarang] = useState(false);
  const [cariPemasok, setCariPemasok] = useState(false);
  const [scan, setScan] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const minRows = useEntryMinRows(gridRef);
  const brg = mode === "brg";

  const kosong = !sumber && barisan.length === 0;
  // Belum ada yang diretur: aksi berikutnya mencari transaksi (atau barang), jadi tombol itu yang biru.
  const cariUtama = brg ? barisan.length === 0 : !sumber;
  useEffect(() => { api.previewNotrans(KODE[mode], tgl).then(setNotrans).catch(() => setNotrans("")); }, [tgl, mode, kosong]);

  const reset = () => {
    setSumber(null); setJmlRetur({}); setDasar({}); setBarisan([]); setPemasok(null); setCatatan(""); setSelected(null);
    setTgl(today()); setKasir({ kode: user.kodekaryawan, nama: user.namakaryawan }); setManual({});
  };

  const ambil = async (no: string) => {
    try {
      const s = await returApi.sumber(no, mode === "jual" ? "TJ" : "TB");
      setSumber(s);
      setJmlRetur({});
      setDasar({});
      setCariTrans(false);
      if (!s.detail.some((d) => Number(d.sisa) > 0)) msg.alert("Semua barang di transaksi ini sudah diretur.");
    } catch (e) {
      msg.alert(errText(e));
    }
  };

  /** Setelah barang masuk, kursor menunggu jumlahnya, seperti Toko Pro lama. Enter di sana kembali ke kolom kode. */
  const fokusJml = () => setTimeout(() => gridRef.current?.querySelector<HTMLInputElement>("tr.cur input[data-jumlah]")?.focus(), 30);
  const tambah = (b: Row) => {
    if (barisan.some((x) => x.b.kodebarang === b.kodebarang)) { msg.alert(`${b.namabarang} sudah ada di daftar.`); return; }
    setBarisan((xs) => [...xs, { b, jml: 1, harga: Number(b.hrgbeli) || 0 }]);
    setSelected(b.kodebarang);
    fokusJml();
  };
  const onScan = () => { const kode = scan.trim(); setScan(""); if (kode) void masukkanKode(kode); };
  const masukkanKode = async (kode: string) => {
    // Retur per barang boleh memilih barang nonaktif, jadi pesannya tidak menyebut barang tidak aktif.
    const hasil = await api.masterList("mdbarang", { search: kode, limit: 20 }).catch(() => ({ rows: [] as Row[] }));
    const up = kode.toUpperCase();
    const b = hasil.rows.find((x) => [x.kodebarang, x.barcode, x.barcode2].some((v) => String(v ?? "").toUpperCase() === up));
    if (b) tambah(b); else msg.alert(pesanKodeTidakAda(kode, { nonaktif: false }));
  };

  const hitung = (d: Row) => hitungRetur(d, jmlRetur[Number(d.nourut)] || 0, !!dasar[Number(d.nourut)], Number(sumber?.faktor ?? 1));
  const total = brg
    ? barisan.reduce((s, x) => s + x.jml * x.harga, 0)
    : (sumber?.detail ?? []).reduce((s, d) => s + hitung(d).uang, 0);
  const jenisItem = brg ? barisan.length : Object.values(jmlRetur).filter((v) => v > 0).length;

  const selesai = useCallback((h: { notrans: string; dipotong: number; kas: number }) => {
    const bagian = [`Retur ${h.notrans} tersimpan.`];
    if (h.dipotong > 0) bagian.push(`${mode === "jual" ? "Piutang" : "Hutang"} berkurang Rp ${rp(h.dipotong)}.`);
    if (h.kas > 0) bagian.push(mode === "jual" ? `Uang Rp ${rp(h.kas)} dikembalikan ke pelanggan.` : `Uang Rp ${rp(h.kas)} diterima dari Supplier.`);
    bagian.push("Cetak bukti retur?");
    reset();
    msg.confirm(bagian.join(" "), () => { api.getTransaksi(h.notrans).then(setBukti).catch((e) => msg.alert(errText(e))); });
  }, [mode, msg]); // eslint-disable-line react-hooks/exhaustive-deps

  const kirimBusy = useRef(false);
  const kirim = useCallback(async (potong: boolean) => {
    if (kirimBusy.current) return;
    kirimBusy.current = true;
    try {
      let h;
      if (brg) {
        h = await returApi.simpanBeliBarang({
          tgl, kodepemasok: String(pemasok?.kodepemasok ?? ""), kodesales: String(manual.sales?.kodekaryawan ?? ""), catatan, kodekasir: kasir.kode,
          items: barisan.map((x) => ({
            kodebarang: x.b.kodebarang, namabarang: x.nama?.trim() || x.b.namabarang, kodesatuan: x.b.kodesatuan, satuanjual: x.b.kodesatuan,
            konversi: 1, jmljual: x.jml, harga: x.harga,
          })),
        });
      } else {
        const items = Object.entries(jmlRetur).filter(([, v]) => v > 0).map(([k, v]) => ({ nourut: Number(k), jml: v, dasar: !!dasar[Number(k)] }));
        const input = { tgl, asal: String(sumber!.header.notrans), catatan, items, kodekasir: kasir.kode };
        h = mode === "jual" ? await returApi.simpanJual({ ...input, potong_piutang: potong }) : await returApi.simpanBeli(input);
      }
      selesai(h);
    } catch (e) {
      msg.alert(errText(e));
    } finally {
      kirimBusy.current = false;
    }
  }, [brg, mode, pemasok, manual, barisan, sumber, jmlRetur, dasar, tgl, catatan, kasir, msg, selesai]);

  const simpan = useCallback(async () => {
    if (brg) {
      if (barisan.length === 0) return msg.alert("Belum ada barang yang diretur. Tambahkan barang dulu.");
      return void kirim(false);
    }
    if (!sumber) return msg.alert(`Cari transaksi ${mode === "jual" ? "penjualan" : "pembelian"} dulu.`);
    if (!Object.values(jmlRetur).some((v) => v > 0)) return msg.alert("Belum ada jumlah retur yang diisi.");
    // Retur penjualan: tagihan transaksi asal yang masih terbuka hanya dipotong kalau Anda menjawab Ya.
    if (mode === "jual" && Number(sumber.piutang_terbuka) > 0) {
      msg.confirm("Kurangi piutang pelanggan sebesar nilai retur ini?", () => void kirim(true), undefined, () => void kirim(false));
      return;
    }
    void kirim(false);
  }, [brg, mode, barisan, sumber, jmlRetur, msg, kirim]);

  const draf = useDraf<IsiDraf>({
    layar: `retur-${mode}`, iduser: user.iduser, jumlah: jenisItem, pantau: [barisan, jmlRetur, dasar, sumber, pemasok, manual, tgl, catatan, kasir],
    isi: () => ({
      tgl, hari: today(), notrans, catatan, kasir, asal: String(sumber?.header.notrans ?? ""), jmlRetur,
      baris: brg
        ? barisan.map((x) => ({ kode: x.b.kodebarang, jml: x.jml }))
        : (sumber?.detail ?? []).filter((d) => jmlRetur[Number(d.nourut)] > 0).map((d) => ({ kode: String(d.kodebarang), jml: hitung(d).jmljual })),
      dasar,
      sales: brg && manual.sales ? { kodekaryawan: manual.sales.kodekaryawan, namakaryawan: manual.sales.namakaryawan } : undefined,
      barisan: barisan.map((x) => ({ ...x, b: barangRingkas(x.b) })),
      pemasok: pemasok ? { kodepemasok: pemasok.kodepemasok, namapemasok: pemasok.namapemasok } : null,
    }),
    pulihkan: async (d) => {
      if (await drafSudahTersimpan(d.notrans, d.baris)) { msg.alert(pesanSudahTersimpan(d.notrans)); return true; }
      if (brg) {
        setBarisan(d.barisan); setPemasok(d.pemasok); setManual({ sales: d.sales }); setSelected(d.barisan[d.barisan.length - 1]?.b.kodebarang ?? null);
        setTimeout(() => scanRef.current?.focus(), 0);
      } else {
        try {
          const s = await returApi.sumber(d.asal, mode === "jual" ? "TJ" : "TB");
          setSumber(s); setJmlRetur(d.jmlRetur); setDasar(d.dasar ?? {});
          // Sebagian barang bisa saja sudah diretur lewat nota lain sejak draf ini dibuat.
          const lebih = s.detail.filter((x) => (d.jmlRetur[Number(x.nourut)] ?? 0) > Number(x.sisa) * (d.dasar?.[Number(x.nourut)] ? isiKemasan(x) : 1) + 0.005);
          if (lebih.length) msg.alert(`Jumlah retur ini sekarang melebihi sisa yang bisa diretur: ${lebih.map((x) => x.namabarang).join(", ")}. Periksa lagi jumlahnya sebelum menyimpan.`);
        } catch (e) { msg.alert(errText(e)); return false; }
      }
      setTgl(tglDraf(d, today())); setCatatan(d.catatan); setKasir(d.kasir);
      return true;
    },
  });

  // Batal [F1]: langsung mengosongkan tanpa bertanya, lalu kursor ke Pelanggan / Pemasok. Isiannya bisa diurungkan lewat kartu di tabel.
  const catatBatal = draf.catatBatal;
  const batal = useCallback(() => {
    catatBatal();
    reset();
    setTimeout(() => document.querySelector<HTMLElement>(`[data-vb="${mode === "jual" ? "tPelangganNama" : "tPemasokNama"}"] input`)?.focus(), 0);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const kasirBisaDiganti = user.level.toUpperCase() !== "KASIR";

  const ada = !!msg.node;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (cariTrans || cariBarang || cariPemasok || cariLain || ada || bukti) return;
      if (e.altKey) {
        if (e.code === "Digit1") { e.preventDefault(); document.querySelector<HTMLElement>('[data-vb="dtTglTrans"] input')?.focus(); return; }
        if (e.code === "Digit5") { e.preventDefault(); document.querySelector<HTMLElement>('[data-vb="tCatatan"] input')?.focus(); return; }
        const k = e.code === "Digit2" ? (kasirBisaDiganti ? "kasir" : null) : e.code === "Digit3" ? (brg || mode === "beli" ? "pemasok" : "pelanggan") : e.code === "Digit4" ? "sales" : null;
        if (k === "pemasok") { e.preventDefault(); setCariPemasok(true); }
        else if (k) { e.preventDefault(); setCariLain(k as "kasir" | "pelanggan" | "sales"); }
        else if (e.code === "KeyT") { e.preventDefault(); document.querySelector<HTMLElement>(".tj-grid")?.focus(); }
        return;
      }
      if (e.key === "F4") { e.preventDefault(); void simpan(); }
      else if (e.key === "F1") { e.preventDefault(); batal(); }
      else if (e.key === "F3" && !brg) { e.preventDefault(); setCariTrans(true); }
      else if (e.key === "F10" && brg) { e.preventDefault(); setCariBarang(true); }
      else if (e.key === "Escape") go("home");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cariTrans, cariBarang, cariPemasok, cariLain, bukti, ada, brg, mode, kasirBisaDiganti, simpan, batal, go]);

  const renderGrid = () => {
    const detail = sumber?.detail ?? [];
    const n = brg ? barisan.length : detail.length;
    const lengkap = Math.max(n + 1, minRows);
    const rows: ReactNode[] = [];
    for (let i = 0; i < lengkap; i++) {
      if (brg) {
        const x = barisan[i];
        if (!x) {
          rows.push(
            <tr key={`e${i}`}>
              <td className="no">{i + 1}</td>
              <td className="kd">{i === n && (
                <GridKodeInput
                  inputRef={scanRef}
                  value={scan}
                  autoFocus
                  onChange={(e) => setScan(e.target.value)}
                  onSearch={() => setCariBarang(true)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onScan(); } }}
                />
              )}</td>
              <td /><td /><td /><td /><td />
            </tr>,
          );
          continue;
        }
        const kode = x.b.kodebarang;
        rows.push(
          <tr key={kode} className={selected === kode ? "cur" : ""} onMouseDown={() => setSelected(kode)}>
            <td className="no">{i + 1}</td>
            <td>{x.b.barcode || kode}</td>
            <td className="nm kd">
              <input
                data-slot="grid-input"
                aria-label="Nama barang"
                value={x.nama ?? x.b.namabarang}
                onChange={(e) => setBarisan((xs) => xs.map((y) => (y === x ? { ...y, nama: e.target.value } : y)))}
                onBlur={(e) => { if (!e.target.value.trim()) setBarisan((xs) => xs.map((y) => (y === x ? { ...y, nama: undefined } : y))); }}
              />
            </td>
            <td>{x.b.kodesatuan}</td>
            <td className="r"><NumInput jumlah label="Jumlah retur" className="r" value={x.jml} onChange={(v) => setBarisan((xs) => xs.map((y) => (y === x ? { ...y, jml: v } : y)))} /></td>
            <td className="r"><NumInput label="Harga" className="r" value={x.harga} onChange={(v) => setBarisan((xs) => xs.map((y) => (y === x ? { ...y, harga: v } : y)))} /></td>
            <td className="r">{rp(x.jml * x.harga)}</td>
          </tr>,
        );
      } else {
        const d = detail[i];
        if (!d) { rows.push(<tr key={`e${i}`}><td className="no">{i + 1}</td>{Array.from({ length: mode === "beli" ? 7 : 8 }, (_, k) => <td key={k} />)}</tr>); continue; }
        const no = Number(d.nourut);
        // Kemasan bisa diretur sebagian: kolom jumlah dan harganya mengikuti satuan yang dipilih.
        const kemasan = isiKemasan(d);
        const isi = dasar[no] ? kemasan : 1;
        const sisa = Number(d.sisa) * isi;
        const h = hitung(d);
        rows.push(
          <tr key={no} className={mode === "jual" && sisa <= 0 ? "warn" : ""}>
            <td className="no">{i + 1}</td>
            <td>{d.kodebarang}</td>
            <td className="nm">{d.namabarang}</td>
            <td className={kemasan > 1 && (mode === "beli" || sisa > 0) ? "kd" : undefined}>{kemasan > 1 && (mode === "beli" || sisa > 0) ? (
              <select data-slot="grid-input" aria-label="Satuan retur" title={`1 ${d.satuanjual} = ${qty(kemasan)} ${d.kodesatuan}. Pilih ${d.kodesatuan} untuk meretur sebagian.`} value={dasar[no] ? "dasar" : "jual"}
                onChange={(e) => {
                  const keDasar = e.target.value === "dasar";
                  setDasar((m) => ({ ...m, [no]: keDasar }));
                  setJmlRetur((m) => ({ ...m, [no]: 0 }));
                }}>
                <option value="jual">{d.satuanjual}</option>
                <option value="dasar">{d.kodesatuan}</option>
              </select>
            ) : d.satuanjual}</td>
            <td className="r">{qty(Number(d.jmljual) * isi)}</td>
            {mode === "jual" && <td className="r">{qty(Number(d.jmlretur) * isi)}</td>}
            <td className="r">{mode === "beli" || sisa > 0 ? (
              <NumInput label="Jumlah retur" className="r" value={jmlRetur[no] ?? 0} onChange={(v) => setJmlRetur((m) => ({ ...m, [no]: v }))} />
            ) : "-"}</td>
            <td className="r">{rp(h.harga)}</td>
            <td className="r">{rp(h.uang)}</td>
          </tr>,
        );
      }
    }
    const kolom = brg ? [5, 14, 39, 8, 10, 12, 12] : mode === "beli" ? [5, 14, 37, 8, 10, 10, 8, 8] : [5, 12, 31, 7, 9, 10, 10, 8, 8];
    const judul = brg
      ? ["No", "Kode / Barcode", "Nama Barang", "Satuan", "Jml. Retur", "Harga", "Subtotal"]
      : mode === "beli"
        ? ["No", "Kode / Barcode", "Nama Barang", "Satuan", "Jumlah", "Jml. Retur", "Hrg. Beli", "Subtotal"]
        : ["No", "Kode", "Nama Barang", "Satuan", "Jml. Jual", "Sudah Diretur", "Jml. Retur", "Harga", "Subtotal"];
    const kanan = brg ? [4, 5, 6] : mode === "beli" ? [4, 5, 6, 7] : [4, 5, 6, 7, 8];
    const gridCols: EntryGridCol[] = judul.map((label, i) => ({
      label,
      width: kolom[i],
      align: i === 0 || kanan.includes(i) ? "right" : "left",
    }));
    return (
      <EntryGrid
        cols={gridCols}
        colKey={mode}
        gridRef={gridRef}
        onScanDiSel={brg ? (kode) => void masukkanKode(kode) : undefined}
        onKeyDownCapture={(e) => {
          if (brg && e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.inputMode === "decimal") { e.preventDefault(); scanRef.current?.focus(); }
        }}
        onKeyDown={(e) => {
          if (e.key === "Delete" && brg && e.target === e.currentTarget) {
            setBarisan((xs) => xs.filter((x) => x.b.kodebarang !== selected));
            setSelected(null);
          }
        }}
      >
        {rows}
      </EntryGrid>
    );
  };

  const h = sumber?.header;
  const kontakKey = mode === "jual" ? "tPelangganNama" : "tPemasokNama";
  const kontakVal = mode === "jual"
    ? (h?.namakontak ?? manual.kontak?.namapelanggan ?? "")
    : brg
      ? (pemasok?.namapemasok ?? "Tunai")
      : (h?.namakontak ?? manual.kontak?.namapemasok ?? "");
  const salesVal = h?.namasales ?? manual.sales?.namakaryawan ?? "";

  // Enter pindah antar kolom kepala: Tanggal, Kasir, Pelanggan/Pemasok, Sales, Catatan, lalu tabel.
  const rantai = ["dtTglTrans", "tKasirNama", kontakKey, "tSalesNama", "tCatatan"];
  const enterKepala = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || ada || cariTrans || cariBarang || cariPemasok || cariLain) return;
    const nama = (e.target as HTMLElement).closest<HTMLElement>("[data-vb]")?.dataset.vb ?? "";
    const i = rantai.indexOf(nama);
    if (i < 0 || !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) return;
    e.preventDefault();
    if (i < rantai.length - 1) document.querySelector<HTMLElement>(`[data-vb="${rantai[i + 1]}"] input, [data-vb="${rantai[i + 1]}"] textarea`)?.focus();
    else document.querySelector<HTMLElement>(".tj-grid input, .tj-grid")?.focus();
  };

  return (
    <div className="flex size-full flex-col overflow-hidden bg-background font-sans text-foreground" data-form={FORM[mode]} onKeyDown={enterKepala}>
      <div className="grid grid-cols-2 items-end gap-3 border-b bg-background px-tepi pt-tepi-atas pb-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="flex flex-col gap-1" data-vb="tNoTrans">
          <Label className="block truncate text-xs leading-4 font-medium text-foreground">No. Retur</Label>
          <Input aria-label="No. Retur" readOnly tabIndex={-1} value={notrans} className="cursor-default border-transparent read-only:border-transparent bg-muted font-semibold text-foreground tabular-nums shadow-none focus-visible:ring-0" />
        </div>
        <div className="flex flex-col gap-1" data-vb="dtTglTrans">
          <Label className="flex items-center justify-between text-xs leading-4 font-medium text-foreground">
            <span>Tanggal</span>
            <span className="text-2xs font-normal text-muted-foreground/90">Alt+1</span>
          </Label>
          <InputTanggal aria-label="Tanggal" value={tgl} onChange={(e) => e.target.value && setTgl(e.target.value)} className="border-isian bg-background pr-1.5 text-foreground tabular-nums [&::-webkit-calendar-picker-indicator]:ml-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-datetime-edit]:p-0" />
        </div>
        <div className="flex flex-col gap-1" data-vb="tKasirNama">
          <Label className="flex items-center justify-between text-xs leading-4 font-medium text-foreground">
            <span>Kasir</span>
            <span className="text-2xs font-normal text-muted-foreground/90">Alt+2</span>
          </Label>
          <InputGroup className={kasirBisaDiganti ? "border-isian bg-background" : "border-transparent bg-muted"}>
            <InputGroupInput aria-label="Kasir" readOnly value={kasir.nama} className="cursor-default font-medium text-foreground" />
            {kasirBisaDiganti && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label="Pilih kasir" className="text-foreground/70 hover:bg-accent hover:text-primary" onClick={() => setCariLain("kasir")}>
                  <SearchIcon />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>
        <div className="flex flex-col gap-1" data-vb={kontakKey}>
          <Label className="flex items-center justify-between text-xs leading-4 font-medium text-foreground">
            <span>{mode === "jual" ? "Pelanggan" : "Supplier"}</span>
            <span className="text-2xs font-normal text-muted-foreground/90">Alt+3</span>
          </Label>
          <InputGroup className="border-isian bg-background">
            <InputGroupInput aria-label={mode === "jual" ? "Pelanggan" : "Supplier"} readOnly value={kontakVal} placeholder={mode === "jual" ? "Pilih pelanggan" : "Pilih supplier"} className="cursor-default font-medium text-foreground" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Pilih kontak" className="text-foreground/70 hover:bg-accent hover:text-primary" onClick={() => (mode === "jual" ? setCariLain("pelanggan") : setCariPemasok(true))}>
                <SearchIcon />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>
        <div className="flex flex-col gap-1" data-vb="tSalesNama">
          <Label className="flex items-center justify-between text-xs leading-4 font-medium text-foreground">
            <span>Sales</span>
            <span className="text-2xs font-normal text-muted-foreground/90">Alt+4</span>
          </Label>
          <InputGroup className="border-isian bg-background">
            <InputGroupInput aria-label="Sales" readOnly value={salesVal} placeholder="Tanpa sales" className="cursor-default text-foreground" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label="Pilih sales" className="text-foreground/70 hover:bg-accent hover:text-primary" onClick={() => setCariLain("sales")}>
                <SearchIcon />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>
        <div className="flex flex-col gap-1" data-vb="tCatatan">
          <Label className="flex items-center justify-between text-xs leading-4 font-medium text-foreground">
            <span>Catatan</span>
            <span className="text-2xs font-normal text-muted-foreground/90">Alt+5</span>
          </Label>
          <Input aria-label="Catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan retur (opsional)" className="border-isian bg-background text-foreground" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b bg-display px-tepi py-2 text-display-foreground">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex shrink-0 flex-col" data-vb="lblJmlItem">
            <span className="text-xs leading-4 font-medium text-display-foreground/80">Jml. Jenis Retur</span>
            <span className="angka text-2xl leading-none">{jenisItem}</span>
          </div>
          <div className="h-8 w-px bg-display-foreground/15" />
          <div className="flex min-w-0 flex-col" data-vb="Label2">
            <span className="text-xs leading-4 font-medium text-display-foreground/80">
              {brg ? "Retur Pembelian per Barang" : "Transaksi Asal"}
            </span>
            <span className="text-sm font-semibold text-display-foreground/90">
              {sumber
                ? `${sumber.header.notrans} (${tglID(sumber.header.tgltrans)}). Tekan Alt+T untuk ke tabel.`
                : brg
                  ? (selected ? `Stok Akhir: ${qty(barisan.find((x) => x.b.kodebarang === selected)?.b.stokakhir)}` : "Scan barcode atau ketik kode di tabel. F10 untuk mencari barang.")
                  : "Klik Cari Transaksi [F3] untuk memilih transaksi yang akan diretur"}
            </span>
          </div>
        </div>
        <div className="flex items-baseline gap-1.5" data-vb="lblTotal">
          <span className="text-sm font-medium text-display-foreground/70 lg:text-base">Rp</span>
          <span className="angka -my-1 text-4xl leading-none lg:text-5xl">{rp(total)}</span>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 bg-muted/20 px-tepi py-2.5" data-vb="dtDetil">
        {renderGrid()}
        <KartuDraf kartu={draf.kartu} nama={mode === "jual" ? "retur penjualan" : "retur pembelian"} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-bilah px-tepi py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="destructive" size="default" data-vb="cBatal" className="h-8 px-2.5 text-xs font-semibold" onClick={batal}>
            <span>Batal</span>
            <Kbd className="border border-destructive/35 bg-background text-destructive">F1</Kbd>
          </Button>
          {!brg ? (
            <Button type="button" variant={cariUtama ? "default" : "outline"} size="default" data-vb="cAmbilOrder" className={cariUtama ? "h-8 gap-1.5 px-2.5 text-xs font-semibold" : "h-8 px-2.5 text-xs font-medium"} onClick={() => setCariTrans(true)}>
              <span>Cari Transaksi</span>
              <Kbd className={cariUtama ? "border border-primary-foreground/45 bg-transparent text-primary-foreground" : "border border-border bg-muted text-foreground"}>F3</Kbd>
            </Button>
          ) : (
            <Button type="button" variant={cariUtama ? "default" : "outline"} size="default" className={cariUtama ? "h-8 gap-1.5 px-2.5 text-xs font-semibold" : "h-8 px-2.5 text-xs font-medium"} onClick={() => setCariBarang(true)}>
              <span>Cari Barang</span>
              <Kbd className={cariUtama ? "border border-primary-foreground/45 bg-transparent text-primary-foreground" : "border border-border bg-muted text-foreground"}>F10</Kbd>
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="default" data-vb="cTutup" className="h-8 px-2.5 text-xs font-medium" onClick={() => go("home")}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" variant={cariUtama ? "outline" : "default"} size="default" data-vb="cSimpan" className={cariUtama ? "h-8 gap-1.5 px-3.5 text-xs font-medium" : "h-8 gap-1.5 px-3.5 text-xs font-semibold"} onClick={() => void simpan()}>
            <span>Simpan</span>
            <Kbd className={cariUtama ? "border border-border bg-muted text-foreground" : "border border-primary-foreground/45 bg-transparent text-primary-foreground"}>F4</Kbd>
          </Button>
        </div>
      </div>

      {msg.node}
      {cariTrans && <CariTransaksi kode={mode === "jual" ? "TJ" : "TB"} onClose={() => setCariTrans(false)} onPick={(no) => void ambil(no)} />}
      {cariLain === "kasir" && <CariMaster table="mdkaryawan" onClose={() => setCariLain(null)} onPick={(r) => { setKasir({ kode: String(r.kodekaryawan), nama: String(r.namakaryawan) }); setCariLain(null); }} />}
      {cariLain === "pelanggan" && <CariMaster table="mdpelanggan" onClose={() => setCariLain(null)} onPick={(r) => { setManual((m) => ({ ...m, kontak: r })); setCariLain(null); }} />}
      {cariLain === "sales" && <CariMaster table="mdkaryawan" onClose={() => setCariLain(null)} onPick={(r) => { setManual((m) => ({ ...m, sales: r })); setCariLain(null); }} />}
      {bukti && <BuktiRetur data={bukti} setting={setting} onSelesai={() => setBukti(null)} />}
      {cariBarang && (
        <CariBarang initial={scan} showBeli onClose={() => { setCariBarang(false); scanRef.current?.focus(); }}
          onPick={(b) => { tambah(b); setCariBarang(false); }} />
      )}
      {cariPemasok && <PilihPemasok onClose={() => setCariPemasok(false)} onPick={(p) => { if (brg) setPemasok(p); else setManual((m) => ({ ...m, kontak: p })); setCariPemasok(false); }} />}
    </div>
  );
}

function PilihPemasok(props: { onPick: (p: Row) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let batal = false;
    const t = setTimeout(() => {
      api.masterList("mdpemasok", { search: q, limit: 100, onlyActive: true, sort: "namapemasok" })
        .then((r) => {
          if (batal) return;
          setRows(r.rows);
          setSel((cur) => (r.rows.some((x) => x.kodepemasok === cur) ? cur : r.rows[0]?.kodepemasok ?? null));
        })
        .catch(() => !batal && setRows([]));
    }, 150);
    return () => { batal = true; clearTimeout(t); };
  }, [q]);

  const ambil = (p?: Row) => {
    const x = p ?? rows.find((y) => y.kodepemasok === sel) ?? rows[0];
    if (x) props.onPick(x);
  };

  const cols: GridCol<Row>[] = [
    { title: "No", width: 42, align: "right", render: (_r, i) => i + 1 },
    { title: "Kode", width: 120, render: (r) => <span className="tabular-nums">{r.kodepemasok}</span>, sortValue: (r) => String(r.kodepemasok ?? "") },
    { title: "Nama Supplier", width: 280, render: (r) => r.namapemasok },
  ];

  return (
    <Modal
      title="Cari Supplier"
      onClose={props.onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={props.onClose}>Tutup <Kbd>Esc</Kbd></Button>
          <Button type="button" disabled={!sel} onClick={() => ambil()}>Pilih <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd></Button>
        </>
      }
    >
      <div ref={root} className="flex flex-col gap-2.5">
        <Input
          autoFocus
          aria-label="Cari supplier"
          placeholder="Ketik nama atau kode supplier"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); ambil(); }
            else if (e.key === "ArrowDown" && rows.length) {
              e.preventDefault();
              root.current?.querySelector<HTMLElement>('[data-slot="vbg"], .vbg')?.focus();
            }
          }}
        />
        <div className="relative h-75">
          <VbGrid cols={cols} rows={rows} rowKey={(r) => String(r.kodepemasok)} selected={sel} onSelect={setSel} onOpen={ambil} />
          {rows.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-8 bottom-0 grid place-items-center px-6 text-center text-sm text-muted-foreground">
              Supplier yang Anda cari tidak ditemukan.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Bukti retur untuk dicetak (kertas struk). Mencetak lalu selesai. */
function BuktiRetur({ data, setting, onSelesai }: { data: { header: Row; detail: Row[] }; setting: Row; onSelesai: () => void }) {
  const h = data.header;
  useEffect(() => {
    cetakStruk(buktiReturTeks(data, setting)).catch((e) => toast.error(errText(e))).finally(onSelesai);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="struk">
      <div className="center bold">{setting.namausaha}</div>
      <div className="center bold">{h.kode === "RJ" ? "BUKTI RETUR PENJUALAN" : "BUKTI RETUR PEMBELIAN"}</div>
      <hr />
      <div className="row"><span>{h.notrans}</span><span>{tglID(h.tgltrans)}</span></div>
      <div className="row"><span>{h.kode === "RJ" ? "Pelanggan" : "Supplier"}</span><span>{h.kode === "RJ" ? h.namapelanggan : h.namapemasok}</span></div>
      <div className="row"><span>Petugas</span><span>{h.namakasir}</span></div>
      <hr />
      {data.detail.map((d) => (
        <div key={d.nourut}>
          <div>{d.namabarang}</div>
          <div className="row"><span>{qty(d.jmljual)} {d.satuanjual} x {rp(d.hrgterjual)}</span><span>{rp(Number(d.jmljual) * Number(d.hrgterjual))}</span></div>
        </div>
      ))}
      <hr />
      <div className="row bold"><span>TOTAL</span><span>{rp(h.jmltrans)}</span></div>
    </div>,
    document.body,
  );
}
