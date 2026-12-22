import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputTanggal } from "@/components/InputTanggal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import { api, errText, Row } from "../api";
import { useApp } from "../appContext";
import { Alert, Modal } from "../components/Modal";
import { berkasApi } from "../api/berkas";
import { alatApi } from "../api/keuangan";
import { ToolItem, useMsgBox, useTopEscape, VbToolbar } from "../vb/VbGrid";
import { cetakLaporan } from "../components/Struk";
import { rp, today, tglID } from "../format";
import { FilterWindow, matchFilter } from "./MasterFilter";
import { loadAll, useList } from "./masterLib";
import { ingatRincian, jenisDari, KASIR_BOLEH, LAPORAN, SUSUNAN, TAB_LAMA, lewatBatas, selisihBatas } from "./laporan/defs";
import { FormatEkspor, MENU_EKSPOR, OpsiText, OpsiTextDialog, simpanEkspor } from "./laporan/Ekspor";
import { LapFilterDialog, LapFilterVal } from "./laporan/Filter";
import { build, Buka, gridLaporan, Kertas, kopTeks, ringkasan, StokCtx, TabelLayar } from "./laporan/Preview";
import "./laporan/laporan.css";

/** Nilai `initial` adalah namamenu asli (mis. mnLapPenjualanHarian); tab lama dipetakan ke menu yang setara. */
export type Tab = string;

const adaStok = (kind: string) => kind.startsWith("stok");
/** Dialog filter yang punya kolom Kasir. */
const FORM_KASIR = new Set(["FrmFilterPenjualan", "FrmFilterPembelian", "FrmFilterPenjualanPiutang", "FrmFilterPembelianHutang", "FrmFilterLabaRugi"]);
/** Jenis filter: laporan stok memakai filter Data Barang, yang lain memakai dialog filter laporannya. */
const jenisFilter = (menu: string) => (adaStok(LAPORAN[menu].kind) ? "stok" : LAPORAN[menu].form);

/** Posisi layar: laporan (namamenu) dan filternya. Dipakai juga untuk tombol Kembali setelah menelusuri baris. */
interface Posisi { menu: string; filter: LapFilterVal }

export function Laporan(props: { initial?: Tab }) {
  const { user, setting, go, ditolak, setJudul } = useApp();
  const kasir = user.level === "Kasir";
  const msg = useMsgBox();

  /** Laporan boleh dibuka: tidak dimatikan di Hak Akses, dan kasir hanya laporan penjualan dan stok. */
  const boleh = useCallback((menu: string) => {
    const d = LAPORAN[menu];
    return !!d && !ditolak?.has(menu) && (!kasir || KASIR_BOLEH.has(d.kind));
  }, [ditolak, kasir]);

  const diminta = props.initial && LAPORAN[props.initial] ? props.initial : TAB_LAMA[props.initial ?? ""] ?? props.initial ?? "";
  const pertama = SUSUNAN.flatMap((k) => k.laporan).flatMap((j) => j.rincian).find((r) => boleh(r.menu))?.menu ?? "";
  const ditolakAwal = !!diminta && (!LAPORAN[diminta] || !boleh(diminta));

  const [pos, setPos] = useState<Posisi>({ menu: diminta && !ditolakAwal ? diminta : pertama, filter: { dari: today(), sampai: today() } });
  const [riwayat, setRiwayat] = useState<Posisi[]>([]);
  const [versi, setVersi] = useState(0);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const [barang, setBarang] = useState<Row[]>([]);
  const [ctx, setCtx] = useState<StokCtx>({ kelompok: new Map(), kategori: new Map() });
  const [pratinjau, setPratinjau] = useState(false);
  const [cetakNanti, setCetakNanti] = useState(false);
  const [kertasSiap, setKertasSiap] = useState(false);
  const sedangCetak = useRef(false);
  const [dlgFilter, setDlgFilter] = useState(false);
  const [dlgText, setDlgText] = useState<string | null>(null);
  const [batalkan, setBatalkan] = useState<Row | null>(null);
  const permintaan = useRef(0);

  const def = LAPORAN[pos.menu];
  const jenis = def ? jenisDari(pos.menu) : undefined;
  const stok = !!def && adaStok(def.kind);
  const tanpaFilter = def?.kind === "lr_komparatif"; // Laba Rugi Komparatif selalu per hari ini, tanpa filter
  const rincian = jenis?.rincian.filter((r) => boleh(r.menu)) ?? [];
  const label = jenis?.rincian.find((r) => r.menu === pos.menu)?.label ?? "";
  const pakaiKasir = !!def && FORM_KASIR.has(def.form);
  const karyawan = useList(pakaiKasir ? "mdkaryawan" : null).rows;

  // Nama layar di status bar mengikuti laporan yang sedang tampil.
  useEffect(() => {
    if (jenis) setJudul?.(jenis.rincian.length > 1 ? `Laporan ${jenis.judul} · ${label}` : `Laporan ${jenis.judul}`);
  }, [jenis, label, setJudul]);

  // Nama kelompok dan kategori untuk laporan stok.
  useEffect(() => {
    if (!stok) return;
    Promise.all([loadAll("mdkelompok", {}), loadAll("mdkategori", {})])
      .then(([kel, kat]) => setCtx({
        kelompok: new Map(kel.map((r) => [String(r.kodekelompok), String(r.namakelompok)])),
        kategori: new Map(kat.map((r) => [String(r.kodekategori), String(r.namakategori)])),
      }))
      .catch((e) => setErr(errText(e)));
  }, [stok]);

  // Data dimuat ulang setiap laporan atau filter berubah; tidak ada tombol Tampilkan.
  useEffect(() => {
    if (!def || ditolakAwal) return;
    const f = tanpaFilter ? { dari: today(), sampai: today() } : pos.filter;
    if (!stok && (!f.dari || !f.sampai)) return; // tanggal sedang diketik
    const id = ++permintaan.current;
    setRows(null);
    setErr("");
    (async () => {
      let r: Row[];
      if (stok) {
        const semua = await loadAll("mdbarang", {});
        if (id === permintaan.current) setBarang(semua);
        r = semua.filter((x) => matchFilter("mdbarang", f, x)).filter((x) => lewatBatas(def.kind, x));
        // Stok maksimum dan minimum: urutan asli (selisih stok terhadap batas); lainnya per kelompok, kategori, nama.
        const urut = (a: Row, b: Row) => String(a.namabarang).localeCompare(String(b.namabarang));
        if (def.kind === "stok_max") r.sort((a, b) => selisihBatas(def.kind, b) - selisihBatas(def.kind, a));
        else if (def.kind === "stok_min") r.sort((a, b) => selisihBatas(def.kind, a) - selisihBatas(def.kind, b));
        else r.sort((a, b) => String(a.kodekelompok ?? "").localeCompare(String(b.kodekelompok ?? "")) || String(a.kodekategori ?? "").localeCompare(String(b.kodekategori ?? "")) || urut(a, b));
      } else {
        const x = await api.laporanData(def.jenis!, f);
        r = Array.isArray(x) ? x : [];
      }
      if (id === permintaan.current) setRows(r);
    })().catch((e) => {
      if (id !== permintaan.current) return;
      setErr(errText(e));
      setRows([]);
    });
  }, [pos, versi]); // eslint-disable-line react-hooks/exhaustive-deps

  const built = useMemo(() => (def && rows ? build(def.kind, rows, ctx) : null), [def, rows, ctx]);
  const ring = useMemo(() => (def && rows ? ringkasan(def.kind, rows) : null), [def, rows]);

  /** Pindah laporan atau rincian. Filter yang sama jenisnya ikut terbawa; no. transaksi hasil penelusuran dilepas. */
  const pindah = (menu: string) => {
    if (!def || menu === pos.menu) return;
    const baru = LAPORAN[menu];
    const f: LapFilterVal = { dari: pos.filter.dari, sampai: pos.filter.sampai };
    if (jenisFilter(menu) === jenisFilter(pos.menu)) Object.assign(f, pos.filter, { notrans: "" });
    else if (pos.filter.kasir && FORM_KASIR.has(def.form) && FORM_KASIR.has(baru.form)) f.kasir = pos.filter.kasir;
    setRiwayat([]);
    setPratinjau(false);
    setPos({ menu, filter: f });
    // Pilihan Anda diingat, supaya menu header membuka laporan ini di rincian yang sama (hasil telusur tidak diingat).
    const j = jenisDari(menu);
    if (j) ingatRincian(j.id, menu);
  };
  const pindahJenis = (id: string) => {
    const j = SUSUNAN.flatMap((k) => k.laporan).find((x) => x.id === id);
    const pilihan = j?.rincian.filter((r) => boleh(r.menu)) ?? [];
    const tujuan = pilihan.find((r) => r.label === label) ?? pilihan[0];
    if (tujuan) pindah(tujuan.menu);
  };
  /** Klik dua kali pada baris: buka rinciannya, posisi sekarang disimpan untuk tombol Kembali. */
  const buka = (b: Buka) => {
    if (!boleh(b.menu)) return;
    const sama = jenisFilter(b.menu) === jenisFilter(pos.menu);
    setRiwayat((r) => [...r, pos]);
    setPratinjau(false);
    setPos({ menu: b.menu, filter: { ...(sama ? pos.filter : { dari: pos.filter.dari, sampai: pos.filter.sampai }), ...b.filter } });
  };
  const kembali = () => {
    const p = riwayat[riwayat.length - 1];
    if (!p) return;
    setRiwayat((r) => r.slice(0, -1));
    setPratinjau(false);
    setPos(p);
  };
  const setFilter = (k: string, v: string) => setPos((p) => ({ ...p, filter: { ...p.filter, [k]: v } }));
  const muatUlang = () => setVersi((v) => v + 1);

  // Cetak memakai kertas pratinjau: dari tampilan tabel, layar pindah ke Pratinjau Cetak dan tetap di sana.
  // Jangan kembali ke tabel sesudahnya: api.cetak() selesai sebelum dialog cetak ditutup (macOS dan Windows),
  // dan dialog mencetak apa yang tampil saat itu, jadi yang tercetak malah tabel layar.
  // Dialog baru dibuka setelah kertasnya siap (halaman dibagi, logo termuat).
  const gantiPratinjau = (v: boolean) => { setKertasSiap(false); setPratinjau(v); };
  const cetak = () => {
    if (!built || sedangCetak.current) return;
    if (!pratinjau) gantiPratinjau(true);
    setCetakNanti(true);
  };
  useEffect(() => {
    if (!cetakNanti || !kertasSiap || sedangCetak.current) return;
    sedangCetak.current = true;
    cetakLaporan()
      .catch((e) => setErr(errText(e)))
      .finally(() => {
        sedangCetak.current = false;
        setCetakNanti(false);
      });
  }, [cetakNanti, kertasSiap]);
  // Logo yang gagal dibaca tidak pernah memberi tanda siap; jangan menunggu selamanya.
  useEffect(() => {
    if (!cetakNanti) return;
    const t = window.setTimeout(() => setKertasSiap(true), 3000);
    return () => window.clearTimeout(t);
  }, [cetakNanti]);

  useTopEscape(() => go("home"));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F5") { e.preventDefault(); muatUlang(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") { e.preventDefault(); cetak(); }
      else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); kembali(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const labelTgl = def && ["piutang", "hutang", "pelunasan_piutang", "pelunasan_hutang"].includes(def.kind) ? "Jatuh Tempo" : "Tanggal";
  const periode = stok || tanpaFilter ? `Per tanggal : ${tglID(today())}` : `${labelTgl === "Jatuh Tempo" ? "Tgl. Jatuh Tempo" : "Tanggal"} : ${tglID(pos.filter.dari)} s.d ${tglID(pos.filter.sampai)}`;

  /** Ekspor ke Text, Excel, RTF, PDF, atau HTML. */
  const ekspor = async (format: FormatEkspor) => {
    if (!built || !rows || !def) return;
    try {
      if (format === "pdf") {
        // Belum ada pembuat PDF di aplikasi; dialog cetak sistem punya pilihan simpan sebagai PDF.
        msg.alert("Di dialog cetak, pilih \"Simpan sebagai PDF\" untuk menyimpan laporan ini sebagai file PDF.");
        cetak();
        return;
      }
      if (format === "text") { setDlgText(await berkasApi.eksporNama(def.title, "txt")); return; }
      const f = await simpanEkspor(format, def.title, kopTeks(setting, def.title, periode), gridLaporan(built));
      msg.alert(`File tersimpan di ${f}.`);
    } catch (e) { msg.alert(errText(e)); }
  };
  const simpanText = async (path: string, o: OpsiText) => {
    if (!built || !def) return;
    try {
      const f = await simpanEkspor("text", def.title, kopTeks(setting, def.title, periode), gridLaporan(built), path, o);
      setDlgText(null);
      msg.alert(`File tersimpan di ${f}.`);
    } catch (e) { msg.alert(errText(e)); }
  };

  if (!def || !jenis || ditolakAwal) {
    const teks = diminta && !LAPORAN[diminta]
      ? "Laporan ini belum tersedia di versi ini."
      : diminta && kasir && LAPORAN[diminta] && !KASIR_BOLEH.has(LAPORAN[diminta].kind)
        ? "Laporan ini hanya bisa dibuka oleh pengguna selain kasir."
        : "Anda tidak punya hak akses ke laporan ini. Hubungi pemilik toko untuk meminta akses.";
    return (
      <Modal title="Informasi" onClose={() => go("home")} footer={<Button autoFocus onClick={() => go("home")}>Tutup</Button>}>
        <p>{teks}</p>
      </Modal>
    );
  }

  const ada = rows !== null && !!built;
  // Satu nota sedang dibuka (hasil klik dua kali): Manager bisa membatalkannya di sini.
  const nota = user.level === "Manager" && (def.kind === "jual_detil" || def.kind === "beli_detil") && pos.filter.notrans
    ? rows?.find((r) => r.notrans === pos.filter.notrans) : undefined;
  const notaBatal = (no: string) => {
    setBatalkan(null);
    if (riwayat.length) kembali(); else setFilter("notrans", "");
    muatUlang();
    msg.alert(`Nota ${no} sudah dibatalkan. Stok dan kasnya sudah disesuaikan. Kalau ada yang masih perlu dicatat, buat nota baru.`);
  };
  const items: ToolItem[] = [
    ...(riwayat.length ? [{ caption: "Kembali", kbd: "Alt+←", onClick: kembali }] : []),
    { caption: "Cetak", primary: true, kbd: "Ctrl+P", onClick: cetak, sepBefore: riwayat.length > 0 },
    { caption: pratinjau ? "Tampilan Tabel" : "Pratinjau Cetak", onClick: () => gantiPratinjau(!pratinjau) },
    ...(!def.form ? [] : [{ caption: "Filter", onClick: () => setDlgFilter(true), sepBefore: true }]),
    { caption: "Refresh", kbd: "F5", onClick: muatUlang, sepBefore: !def.form },
    { caption: "Export", onClick: () => undefined, sepBefore: true, menu: MENU_EKSPOR.map(([k, t]) => ({ label: t, onClick: () => void ekspor(k) })) },
    ...(nota ? [{ caption: "Batalkan Nota", onClick: () => setBatalkan(nota), sepBefore: true, bahaya: true }] : []),
    { caption: "Tutup", onClick: () => go("home") },
  ];

  return (
    <div className="vb-modern flex h-full min-h-0 flex-col bg-background font-sans text-foreground" data-form="Laporan">
      {msg.node}
      {batalkan && <BatalkanNota nota={batalkan} onClose={() => setBatalkan(null)} onSelesai={notaBatal} />}
      {dlgText !== null && <OpsiTextDialog nama={dlgText} onClose={() => setDlgText(null)} onSimpan={simpanText} />}
      <div className="no-print" data-vb="tbMenu">
        <VbToolbar items={items} />
      </div>

      <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-muted/40 px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <Label htmlFor="lap-jenis" className="text-xs font-semibold text-foreground">Laporan</Label>
          <NativeSelect id="lap-jenis" value={jenis.id} onChange={(e) => pindahJenis(e.target.value)} className="w-44">
            {SUSUNAN.map((k) => {
              const ls = k.laporan.filter((j) => j.rincian.some((r) => boleh(r.menu)));
              return ls.length ? (
                <NativeSelectOptGroup key={k.judul} label={k.judul}>
                  {ls.map((j) => <NativeSelectOption key={j.id} value={j.id}>{j.judul}</NativeSelectOption>)}
                </NativeSelectOptGroup>
              ) : null;
            })}
          </NativeSelect>
        </div>
        {rincian.length > 1 && (
          <div className="flex items-center gap-1.5">
            <Label htmlFor="lap-rincian" className="text-xs font-semibold text-foreground">Rincian</Label>
            <NativeSelect id="lap-rincian" value={pos.menu} onChange={(e) => pindah(e.target.value)} className="w-52">
              {rincian.map((r) => <NativeSelectOption key={r.menu} value={r.menu}>{r.label}</NativeSelectOption>)}
            </NativeSelect>
          </div>
        )}
        {!stok && !tanpaFilter && (
          <div className="flex items-center gap-1.5">
            <Label htmlFor="lap-dari" className="text-xs font-semibold text-foreground">{labelTgl}</Label>
            <InputTanggal id="lap-dari" className="h-8 w-36 text-xs tabular-nums" value={pos.filter.dari ?? ""} onChange={(e) => setFilter("dari", e.target.value)} />
            <span className="text-foreground">s/d</span>
            <InputTanggal aria-label="Sampai tanggal" className="h-8 w-36 text-xs tabular-nums" value={pos.filter.sampai ?? ""} onChange={(e) => setFilter("sampai", e.target.value)} />
          </div>
        )}
        {pakaiKasir && (
          <div className="flex items-center gap-1.5">
            <Label htmlFor="lap-kasir" className="text-xs font-semibold text-foreground">Kasir</Label>
            <NativeSelect id="lap-kasir" value={pos.filter.kasir ?? ""} onChange={(e) => setFilter("kasir", e.target.value)} className="w-40">
              <NativeSelectOption value="">Semua Kasir</NativeSelectOption>
              {karyawan.map((r) => <NativeSelectOption key={String(r.kodekaryawan)} value={String(r.kodekaryawan)}>{String(r.namakaryawan ?? r.kodekaryawan)}</NativeSelectOption>)}
            </NativeSelect>
          </div>
        )}
        {pos.filter.notrans && (
          <span className="flex items-center gap-1.5 text-foreground">
            <span className="font-semibold">No. Transaksi</span>
            <span className="flex h-8 items-center gap-1 rounded-md border border-isian bg-card pr-1 pl-2 font-medium tabular-nums">
              {pos.filter.notrans}
              <Button type="button" variant="ghost" size="icon-xs" aria-label="Tampilkan semua nota" title="Tampilkan semua nota" onClick={() => setFilter("notrans", "")}>
                <XIcon />
              </Button>
            </span>
          </span>
        )}
      </div>

      {ring && (
        <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-border bg-display px-4 py-2 text-display-foreground">
          <div className="flex flex-wrap items-center gap-5">
            {ring.lain.map((a, i) => (
              <div key={a.label} className="flex items-center gap-5">
                {i > 0 && <div className="h-7 w-px bg-display-foreground/15" />}
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-display-foreground/65">{a.label}</span>
                  <span className="text-base font-bold text-display-foreground tabular-nums">{rows === null ? "…" : a.nilai}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-display-foreground/70">{ring.utama.label}</span>
            <span className="text-xl font-bold tabular-nums">{rows === null ? "…" : ring.utama.nilai}</span>
          </div>
        </div>
      )}

      <div className={`lap-wrap flex min-h-0 flex-1 flex-col ${pratinjau ? "bg-muted/60" : ""}`}>
        <div className="lap-scroll min-h-0 flex-1 overflow-auto p-2.5">
          {err && <Alert>{err}</Alert>}
          {rows === null && !err && <div className="lap-layar-kosong">Memuat laporan…</div>}
          {ada && (pratinjau
            ? <Kertas kind={def.kind} title={def.title} periode={periode} setting={setting} built={built} kosong={rows.length === 0} onUbahFilter={!def.form ? undefined : () => setDlgFilter(true)} onSiap={() => setKertasSiap(true)} />
            : (
              <div className="lap-layar-wrap">
                <TabelLayar key={`${pos.menu}|${JSON.stringify(pos.filter)}|${versi}`} built={built} kosong={rows.length === 0} bolehBuka={(b) => boleh(b.menu)} onBuka={buka} />
              </div>
            ))}
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-x-4 border-t border-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground">
        <span>
          {rows === null
            ? "Memuat laporan…"
            : ring
              ? [...ring.lain, ring.utama].map((a) => `${a.label} : ${a.nilai}`).join("  |  ")
              : `${rows.length} baris`}
        </span>
        <span className="text-muted-foreground tabular-nums">{riwayat.length > 0 ? "Klik Kembali untuk ke laporan sebelumnya  ·  " : ""}{periode}</span>
      </div>

      {dlgFilter && stok && (
        <FilterWindow table="mdbarang" judul={def.title} rows={barang} value={pos.filter} onApply={(f) => { setDlgFilter(false); setPos((p) => ({ ...p, filter: f })); }} onClose={() => setDlgFilter(false)} />
      )}
      {dlgFilter && !stok && !!def.form && (
        <LapFilterDialog form={def.form} judul={def.title} value={pos.filter} onApply={(f) => { setDlgFilter(false); setPos((p) => ({ ...p, filter: f })); }} onClose={() => setDlgFilter(false)} />
      )}
    </div>
  );
}

/** Konfirmasi membatalkan satu nota. Alasannya wajib, karena itu satu-satunya jejak setelah notanya tidak ada lagi. */
function BatalkanNota(props: { nota: Row; onClose: () => void; onSelesai: (notrans: string) => void }) {
  const { nota } = props;
  const no = String(nota.notrans);
  const [alasan, setAlasan] = useState("");
  const [err, setErr] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const batalkan = async () => {
    if (sibuk) return;
    setSibuk(true);
    setErr("");
    try {
      await alatApi.batalkanNota(no, alasan.trim());
      props.onSelesai(no);
    } catch (e) {
      setErr(errText(e));
      setSibuk(false);
    }
  };
  return (
    <Modal title="Batalkan Nota" onClose={props.onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={props.onClose}>Tidak</Button>
          <Button type="button" variant="destructive" disabled={!alasan.trim() || sibuk} onClick={() => void batalkan()}>Ya, batalkan nota</Button>
        </>
      }>
      <div className="flex flex-col gap-3">
        <div className="rounded-md border border-border bg-muted px-3 py-2">
          <div className="font-semibold tabular-nums">{no} · Rp {rp(nota.totaltrans)}</div>
          <div className="text-xs text-muted-foreground">{tglID(nota.tgltrans)} · {String(nota.namapelanggan ?? nota.namapemasok ?? "")} · Kasir {String(nota.namakasir ?? "")}</div>
        </div>
        <p>Stok, kas, dan piutang atau hutangnya kembali seperti sebelum nota ini dibuat. Nota yang sudah dibatalkan tidak bisa dimunculkan lagi.</p>
        <div className="flex flex-col gap-1">
          <Label htmlFor="batal-alasan" className="text-xs text-foreground">Alasan</Label>
          <Input id="batal-alasan" autoFocus value={alasan} maxLength={200} placeholder="Contoh: salah jumlah barang" onChange={(e) => setAlasan(e.target.value)} />
        </div>
        {err && <Alert>{err}</Alert>}
      </div>
    </Modal>
  );
}
