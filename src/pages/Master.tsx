import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IkonMenu } from "@/components/IkonMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, errText, MasterTable, Row } from "../api";
import { useApp } from "../appContext";
import { rp } from "../format";
import { formCaption } from "../vb/VbForm";
import { BELUM_ADA, GridCol, ToolItem, useMsgBox, useTopEscape, VbGrid, VbToolbar } from "../vb/VbGrid";
import { BarangEdit, PartyEdit, SimpleEdit } from "./MasterEdit";
import { FilterVal, FilterWindow, matchFilter } from "./MasterFilter";
import { OpsiDaftar, useDaftarFile } from "./daftarFile";
import { ImportFoto } from "./fotoBarang";
import { PoinMember } from "./Poin";
import { RiwayatStok } from "./RiwayatStok";
import { getLocal } from "./localSettings";
import { GridKosong, KEYS, loadAll, q2, statusText, teksKosong, useList } from "./masterLib";

type Col = GridCol<Row>;
const no: Col = { title: "No", width: 42, align: "right", render: (_, i) => i + 1 };
const t = (title: string, width: number, key: string): Col => ({ title, width, render: (r) => r[key] });
const money = (title: string, width: number, key: string): Col => ({ title, width, align: "right", render: (r) => rp(r[key]) });
const stok = (title: string, key: string): Col => ({ title, width: 92, align: "right", render: (r) => q2(r[key]) });
const stokMenipis = (r: Row) => Number(r.stokmin) > 0 && Number(r.stokakhir) <= Number(r.stokmin);
/** Stok Akhir: kotak merah muda kalau stok sudah menyentuh stok minimum (stok minimum > 0), angka merah saja kalau stoknya minus tanpa stok minimum. */
const stokAkhir: Col = {
  title: "Stok Akhir", width: 92, align: "right",
  render: (r) => {
    const minus = Number(r.stokakhir) < 0;
    if (stokMenipis(r)) {
      const isi = minus ? `Stok minus ${q2(Math.abs(Number(r.stokakhir)))}` : `Stok tinggal ${q2(r.stokakhir)}`;
      return <span className="rounded-sm bg-destructive/12 px-1.5 font-semibold text-destructive" title={`${isi}, batas minimum ${q2(r.stokmin)}`}>{q2(r.stokakhir)}</span>;
    }
    return minus
      ? <span className="text-destructive" title="Barang yang keluar lebih banyak daripada yang tercatat masuk. Betulkan lewat Stok Opname.">{q2(r.stokakhir)}</span>
      : q2(r.stokakhir);
  },
};
const status: Col = { title: "Status", width: 75, render: statusText };

/** Angka polos untuk file Excel (koma desimal), supaya terbaca sebagai angka dan bisa diimpor lagi. */
const angkaFile = (v: unknown) => String(Number(v) || 0).replace(".", ",");
const isi = (title: string, key: string): Col => ({ title, width: 80, render: (r) => String(r[key] ?? "") });
const nilai = (title: string, key: string): Col => ({ title, width: 80, align: "right", render: (r) => angkaFile(r[key]) });

/**
 * Kolom Export Data Barang: judul dan urutannya sama dengan lembar "Barang" di template Toko Pro lama, jadi hasilnya bisa langsung dipakai di Import Excel.
 * STOKAWAL berisi stok saat ini. `src-tauri/src/tests_sistem.rs` menguji susunan yang sama; ubah keduanya bersama.
 */
const KOLOM_EXPORT: Col[] = [
  isi("KODE", "kodebarang"), isi("NAMA", "namabarang"), isi("BARCODE", "barcode"), isi("KELOMPOK", "kodekelompok"), isi("KATEGORI", "kodekategori"), isi("SUPPLIER", "kodepemasok"),
  isi("SATUAN", "kodesatuan"), isi("RAK", "rak"), nilai("HRGBELI", "hrgbeli"), nilai("HRGJUAL", "hrgjual"), nilai("STOKAWAL", "stokakhir"), nilai("STOKMIN", "stokmin"), nilai("STOKMAX", "stokmax"),
  ...[1, 2, 3, 4, 5].map((n) => nilai(`HRG LEVEL${n}`, `hrglevel${n}`)),
];

/** Kolom Cetak Data Barang, seperti laporan Daftar Barang di Toko Pro lama: tanpa harga beli, supaya aman dibawa ke rak. */
const KOLOM_CETAK: Col[] = [
  { ...no, width: 30 }, t("Kode", 95, "kodebarang"), t("Nama Barang", 230, "namabarang"), t("Satuan", 55, "kodesatuan"),
  { ...stok("Stok Awal", "stokawal"), width: 62 }, { ...stok("Masuk", "stokmasuk"), width: 62 }, { ...stok("Keluar", "stokkeluar"), width: 62 },
  { ...stok("Opname", "stokopname"), width: 62 }, { ...stok("Stok Akhir", "stokakhir"), width: 62 },
];

interface MdCfg { form: string; title: string; cols: Col[]; actions: string[]; cari: string[]; placeholder: string; labelCari: string }
const CFG: Record<string, MdCfg> = {
  mdbarang: {
    form: "FrmMDBarang", title: "barang", cari: ["namabarang", "kodebarang", "barcode"], placeholder: "Cari nama, kode, atau barcode…", labelCari: "Cari barang",
    actions: ["Baru", "Edit", "Hapus", "Filter", "Refresh", "Export", "Cetak", "Import Foto", "Riwayat Stok", "Tutup"],
    cols: [no, t("Jenis", 60, "jenis"), t("Kode Brg.", 95, "kodebarang"), t("Barcode", 110, "barcode"), t("Nama Barang", 222, "namabarang"), t("Satuan", 65, "kodesatuan"),
      money("Hrg. Beli", 95, "hrgbeli"), money("Hrg. Jual", 95, "hrgjual"), stok("Stok Awal", "stokawal"), stok("Stok Masuk", "stokmasuk"), stok("Stok Keluar", "stokkeluar"),
      { ...stok("Stok Opname", "stokopname"), width: 100 }, stokAkhir, status],
  },
  mdkelompok: {
    form: "FrmDataKelompok", title: "kelompok", cari: ["namakelompok", "kodekelompok"], placeholder: "Cari nama atau kode kelompok…", labelCari: "Cari kelompok",
    actions: ["Baru", "Edit", "Hapus", "Refresh", "Export", "Cetak", "Tutup"],
    cols: [no, t("Kode", 110, "kodekelompok"), t("Nama Kelompok", 360, "namakelompok")],
  },
  mdkategori: {
    form: "FrmDataKategori", title: "kategori", cari: ["namakategori", "kodekategori", "kodekelompok"], placeholder: "Cari nama atau kode kategori…", labelCari: "Cari kategori",
    actions: ["Baru", "Edit", "Hapus", "Refresh", "Export", "Cetak", "Tutup"],
    cols: [no, t("Kode", 95, "kodekategori"), t("Kelompok", 180, "kodekelompok"), t("Nama Kategori", 320, "namakategori")],
  },
  mdsatuan: {
    form: "FrmDataSatuan", title: "satuan", cari: ["namasatuan", "kodesatuan"], placeholder: "Cari nama atau kode satuan…", labelCari: "Cari satuan",
    actions: ["Baru", "Edit", "Hapus", "Refresh", "Export", "Cetak", "Tutup"],
    cols: [no, t("Kode", 110, "kodesatuan"), t("Nama Satuan", 360, "namasatuan")],
  },
  mdpelanggan: {
    form: "FrmMDPelanggan", title: "pelanggan", cari: ["namapelanggan", "kodepelanggan", "tlp1", "tlp2"], placeholder: "Cari nama, kode, atau telepon…", labelCari: "Cari pelanggan",
    actions: ["Baru", "Edit", "Hapus", "Filter", "Refresh", "Export", "Cetak", "Cek Poin", "Tutup"],
    cols: [no, t("Kode", 95, "kodepelanggan"), t("Nama Pelanggan", 210, "namapelanggan"), t("Alamat", 220, "alamat"), t("Kota", 105, "kota"), t("Provinsi", 105, "provinsi"),
      t("Telp 1", 105, "tlp1"), t("Telp 2", 105, "tlp2"), t("Email", 150, "email"), { title: "Masa Aktif", width: 92, render: (r) => String(r.masaaktif ?? "").slice(0, 10) },
      t("Level", 75, "level"), status],
  },
  mdpemasok: {
    form: "FrmMDPemasok", title: "supplier", cari: ["namapemasok", "kodepemasok", "namakontak", "tlp1", "tlp2"], placeholder: "Cari nama, kode, kontak, atau telepon…", labelCari: "Cari supplier",
    actions: ["Baru", "Edit", "Hapus", "Filter", "Refresh", "Export", "Cetak", "Tutup"],
    cols: [no, t("Kode", 95, "kodepemasok"), t("Nama Supplier", 210, "namapemasok"), t("Kontak", 145, "namakontak"), t("Alamat", 220, "alamat"), t("Kota", 105, "kota"),
      t("Provinsi", 105, "provinsi"), t("Telp 1", 105, "tlp1"), t("Telp 2", 105, "tlp2"), t("Fax", 95, "fax"), t("Email", 150, "email"), status],
  },
  mdkaryawan: {
    form: "FrmMDKaryawan", title: "karyawan", cari: ["namakaryawan", "kodekaryawan", "jabatan", "tlp1"], placeholder: "Cari nama, kode, atau jabatan…", labelCari: "Cari karyawan",
    actions: ["Baru", "Edit", "Hapus", "Filter", "Refresh", "Export", "Cetak", "Tutup"],
    cols: [no, t("Kode", 95, "kodekaryawan"), t("Nama Karyawan", 210, "namakaryawan"), t("Alamat", 220, "alamat"), t("Kota", 105, "kota"), t("Provinsi", 105, "provinsi"),
      t("Telp 1", 105, "tlp1"), t("Telp 2", 105, "tlp2"), t("Email", 150, "email"), t("Jabatan", 125, "jabatan"), status],
  },
};

/** Pilihan urut Data Barang (cmbUrut aslinya); tanpa pilihan: jenis, kode, nama. */
const URUT: [string, string][] = [["Jenis", "jenis"], ["Kode Barang", "kodebarang"], ["Nama Barang", "namabarang"], ["Stok Akhir", "stokakhir"]];
const URUT_AWAL = "jenis,kodebarang,namabarang";

type SimpleTable = "mdkelompok" | "mdkategori" | "mdsatuan";
const isSimpleTable = (t: MasterTable): t is SimpleTable =>
  t === "mdkelompok" || t === "mdkategori" || t === "mdsatuan";

/** `menipis`: dibuka dari kotak Stok menipis di Home, jadi hanya barang itu yang tampil. */
export function Master(props: { initial?: MasterTable; menipis?: boolean }) {
  const { user } = useApp();
  const tab = props.initial ?? "mdbarang";
  if (user.level === "Kasir") return <div className="vbm-area" />;
  return <MdList table={tab} menipisAwal={tab === "mdbarang" && !!props.menipis} />;
}

function MdList({ table, menipisAwal }: { table: MasterTable; menipisAwal: boolean }) {
  const cfg = CFG[table];
  const isSimple = isSimpleTable(table);
  const { go } = useApp();
  const msg = useMsgBox();
  const { key, name } = KEYS[table];

  const [all, setAll] = useState<Row[]>([]);
  // Pengaturan per komputer "Tampilkan semua barang begitu Data Barang atau Cari Barang dibuka": kalau mati, daftarnya baru diambil saat Anda mencari,
  // menyaring, atau klik Muat Ulang. Sebelum itu cukup `jumlah`-nya, supaya layar kosong tidak dikira datanya hilang.
  const langsung = table !== "mdbarang" || getLocal("tampilkanSemuaBarang") === "1";
  const [diminta, setDiminta] = useState(langsung || menipisAwal);
  const [memuat, setMemuat] = useState(langsung || menipisAwal);
  const [menipis, setMenipis] = useState(menipisAwal);
  const [dimuat, setDimuat] = useState(false);
  const [jumlah, setJumlah] = useState<number | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [kel, setKel] = useState("");
  const [kat, setKat] = useState("");
  const [urut, setUrut] = useState("");
  const [filter, setFilter] = useState<FilterVal>({});
  const [showFilter, setShowFilter] = useState(false);
  const [edit, setEdit] = useState<{ row: Row; isNew: boolean } | null>(null);
  const [poinKode, setPoinKode] = useState<string | null>(null);
  const [importFoto, setImportFoto] = useState(false);
  const [riwayat, setRiwayat] = useState<string | null>(null);
  const kelompok = useList(table === "mdbarang" || table === "mdkategori" ? "mdkelompok" : null).rows;
  const kategori = useList(table === "mdbarang" ? "mdkategori" : null).rows;

  const kelMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const k of kelompok) m.set(String(k.kodekelompok ?? ""), String(k.namakelompok ?? ""));
    return m;
  }, [kelompok]);

  const cols = useMemo<Col[]>(() => {
    if (table !== "mdkategori") return cfg.cols;
    return [
      no,
      t("Kode", 95, "kodekategori"),
      {
        title: "Kelompok",
        width: 190,
        render: (r) => kelMap.get(String(r.kodekelompok ?? "")) || String(r.kodekelompok ?? ""),
      },
      t("Nama Kategori", 320, "namakategori"),
    ];
  }, [table, cfg.cols, kelMap]);

  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    setMemuat(true);
    const sort = urut ? URUT.find((u) => u[0] === urut)![1] : table === "mdbarang" ? URUT_AWAL : isSimple ? key : `${key},${name}`;
    loadAll(table, table === "mdbarang" ? { kelompok: kel, kategori: kat, sort } : { sort })
      .then((r) => { if (n === seq.current) { setAll(r); setDimuat(true); } })
      .catch((e) => { if (n === seq.current) setDiminta(false); msg.alert(errText(e)); })
      .finally(() => { if (n === seq.current) setMemuat(false); });
  }, [table, kel, kat, urut, key, name, isSimple]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (diminta) return load();
    api.masterList(table, { limit: 1 }).then((r) => setJumlah(r.total)).catch(() => undefined);
  }, [diminta, load, table]);

  // Kotak cari cepat: menyaring daftar yang sudah dimuat sambil mengetik.
  const [cari, setCari] = useState("");
  const [cariTunda, setCariTunda] = useState("");
  const cariRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setCariTunda(cari.trim().toLowerCase()), 200);
    return () => window.clearTimeout(id);
  }, [cari]);
  useEffect(() => { if (cariTunda || kel || kat || urut) setDiminta(true); }, [cariTunda, kel, kat, urut]);

  const modalOpen = !!(edit || showFilter || poinKode || importFoto || riwayat);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        cariRef.current?.focus();
        cariRef.current?.select();
      } else if (!modalOpen && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setEdit({
          row: table === "mdbarang" ? { jenis: "Barang", aktif: 1 } : table === "mdkategori" && kel ? { kodekelompok: kel } : isSimple ? {} : { aktif: 1 },
          isNew: true,
        });
      } else if (!modalOpen && e.key === "F5") {
        e.preventDefault();
        load();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [table, modalOpen, kel, isSimple, load]);

  const rows = useMemo(
    () => all.filter((r) => {
      if (table === "mdkategori" && kel && String(r.kodekelompok ?? "") !== kel) return false;
      if (!matchFilter(table, filter, r)) return false;
      // Sama dengan angka di Home (`hitung_ringkas`): barang yang masih aktif dan stoknya sampai batas minimum.
      if (menipis && !(Number(r.aktif ?? 1) === 1 && stokMenipis(r))) return false;
      if (!cariTunda) return true;
      if (cfg.cari.some((k) => String(r[k] ?? "").toLowerCase().includes(cariTunda))) return true;
      if (table === "mdkategori" && (kelMap.get(String(r.kodekelompok ?? "")) ?? "").toLowerCase().includes(cariTunda)) return true;
      return false;
    }),
    [all, filter, table, cariTunda, cfg, kel, kelMap, menipis],
  );
  const current = rows.find((r) => r[key] === sel);
  // Esc: kalau kotak cari berisi, kosongkan dulu; kalau tidak, tutup layar ini.
  useTopEscape(() => { if (cari) { setCari(""); setCariTunda(""); } else go("home"); });

  const openEdit = (r?: Row) => {
    // Tanpa baris terpilih Edit diam saja, seperti aslinya.
    if (!r) return;
    setEdit({ row: r, isNew: false });
  };
  const hapusRow = (target?: Row) => {
    const row = target ?? current;
    if (!row) return;
    msg.confirm(`Hapus ${cfg.title} ${row[name] || row[key]}? Data yang sudah dihapus tidak bisa dikembalikan.`, async () => {
      try {
        await api.masterDelete(table, row[key]);
        setSel(null);
        load();
        msg.kabar("Data sudah dihapus.", "Informasi");
      } catch (e) {
        msg.alert(errText(e));
      }
    }, `Hapus ${cfg.title}`, undefined, true);
  };
  const cekPoin = () => {
    if (!current) return msg.alert("Pilih dulu pelanggan yang akan dicek poinnya.");
    setPoinKode(current[key]);
  };
  const cetakBarang = useMemo<OpsiDaftar<Row>>(() => {
    const katMap = new Map(kategori.map((k) => [String(k.kodekategori ?? ""), String(k.namakategori ?? "")]));
    const nama = (kode: unknown, peta: Map<string, string>, kosong: string) => peta.get(String(kode ?? "")) || String(kode ?? "").trim() || kosong;
    const urutan = (r: Row) => [r.kodekelompok, r.kodekategori].map((x) => String(x ?? ""));
    return {
      kolomExport: KOLOM_EXPORT,
      cetak: {
        kolom: KOLOM_CETAK,
        kelompok: (r) => [`Kelompok: ${nama(r.kodekelompok, kelMap, "Tanpa kelompok")}`, `Kategori: ${nama(r.kodekategori, katMap, "Tanpa kategori")}`],
        // Di dalam satu kategori urutannya tetap seperti di layar.
        urut: (rs) => [...rs].sort((a, b) => { const [x, y] = [urutan(a), urutan(b)]; return x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]); }),
      },
    };
  }, [kelMap, kategori]);
  const file = useDaftarFile(formCaption(cfg.form), cols, rows, msg, cfg.title[0].toUpperCase() + cfg.title.slice(1), table === "mdbarang" ? cetakBarang : undefined);
  const belum = () => msg.alert(BELUM_ADA);

  const openNew = () => setEdit({
    row: table === "mdbarang" ? { jenis: "Barang", aktif: 1 } : table === "mdkategori" && kel ? { kodekelompok: kel } : isSimple ? {} : { aktif: 1 },
    isNew: true,
  });

  const handlers: Record<string, () => void> = {
    "Baru": openNew,
    "Edit": () => openEdit(current),
    "Hapus": () => hapusRow(current),
    "Filter": () => setShowFilter(true),
    "Refresh": () => load(),
    "Export": () => void file.ekspor(), "Cetak": () => void file.cetak(),
    "Import Foto": () => setImportFoto(true),
    "Cek Poin": cekPoin,
    "Riwayat Stok": () => (current ? setRiwayat(current[key]) : msg.alert("Pilih dulu barang yang ingin Anda lihat riwayat stoknya.")),
    "Tutup": () => go("home"),
  };
  const sepBefore = new Set(cfg.actions.includes("Filter") ? ["Filter", "Export", "Tutup"] : ["Refresh", "Export", "Tutup"]);
  const toolItems: ToolItem[] = cfg.actions.map((c) => ({ caption: c, onClick: handlers[c] ?? belum, sepBefore: sepBefore.has(c) }));

  // Pilihan kelompok tidak mempersempit daftar kategori (di EXE asli tidak ada kode yang melakukannya).
  const katList = kategori;
  const isFiltered = Boolean(cariTunda || kel || kat || menipis || Object.values(filter).some(Boolean));

  const kotakCari = (
    <div className="ml-auto flex items-center gap-1.5" data-vb="tCari">
      <Input
        ref={cariRef}
        type="search"
        value={cari}
        onChange={(e) => setCari(e.target.value)}
        placeholder={cfg.placeholder}
        aria-label={cfg.labelCari}
        className="h-8 w-56 xl:w-64"
      />
      <Kbd className="border border-border bg-card text-foreground">Ctrl+F</Kbd>
    </div>
  );

  return (
    <div className="vb-modern flex h-full min-h-0 flex-col bg-background font-sans text-foreground" data-form={cfg.form}>
      <div data-vb="tbMenu">
        <VbToolbar items={toolItems} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-muted/40 px-tepi py-2.5 text-xs">
        {(table === "mdbarang" || table === "mdkategori") && (
          <div className="flex items-center gap-1.5" data-vb="cKelompokNama">
            <Label className="text-xs font-semibold text-foreground">Kelompok</Label>
            <NativeSelect aria-label="Kelompok" value={kel} onChange={(e) => setKel(e.target.value)} className="w-40 xl:w-48">
              <NativeSelectOption value="">Semua Kelompok</NativeSelectOption>
              {kelompok.map((k) => <NativeSelectOption key={k.kodekelompok} value={k.kodekelompok}>{k.namakelompok}</NativeSelectOption>)}
            </NativeSelect>
          </div>
        )}
        {table === "mdbarang" && (
          <>
            <div className="flex items-center gap-1.5" data-vb="cKategoriNama">
              <Label className="text-xs font-semibold text-foreground">Kategori</Label>
              <NativeSelect aria-label="Kategori" value={kat} onChange={(e) => setKat(e.target.value)} className="w-40 xl:w-48">
                <NativeSelectOption value="">Semua Kategori</NativeSelectOption>
                {katList.map((k) => <NativeSelectOption key={k.kodekategori} value={k.kodekategori}>{k.namakategori}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <div className="flex items-center gap-1.5" data-vb="cmbUrut">
              <Label className="text-xs font-semibold text-foreground">Urutkan</Label>
              <NativeSelect aria-label="Urutkan" value={urut} onChange={(e) => setUrut(e.target.value)} className="w-36 xl:w-40">
                <NativeSelectOption value="">Urutan standar</NativeSelectOption>
                {URUT.map((u) => <NativeSelectOption key={u[0]} value={u[0]}>{u[0]}</NativeSelectOption>)}
              </NativeSelect>
            </div>
          </>
        )}
        {kotakCari}
      </div>
      {menipis && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-garis bg-background px-tepi py-2 text-xs" data-slot="saring-menipis">
          <IkonMenu nama="peringatan" className="size-5 shrink-0 text-warning-ikon" />
          <p className="font-semibold">Yang tampil hanya barang yang stoknya menipis.</p>
          <Button type="button" variant="outline" className="h-8 text-xs" onClick={() => setMenipis(false)}>Tampilkan Semua Barang</Button>
        </div>
      )}
      <div className="min-h-0 flex-1 px-tepi py-3" data-vb="lsData">
        <GridKosong kosong={rows.length === 0} teks={teksKosong(cfg.title, { dimuat: dimuat && !memuat, diminta: diminta || memuat, jumlah, disaring: isFiltered })}>
          <VbGrid
            cols={cols}
            rows={rows}
            rowKey={(r) => r[key]}
            selected={sel}
            onSelect={setSel}
            onOpen={openEdit}
            onDelete={hapusRow}
            dari={all.length}
            ket="Enter mengubah, Del menghapus, Ctrl+C menyalin"
          />
        </GridKosong>
      </div>
      {msg.node}
      {file.node}
      {poinKode && <PoinMember kode={poinKode} onClose={() => { setPoinKode(null); load(); }} />}
      {riwayat && <RiwayatStok kodebarang={riwayat} onClose={() => setRiwayat(null)} />}
      {importFoto && <ImportFoto barang={current} onClose={() => setImportFoto(false)} />}
      {showFilter && (
        <FilterWindow table={table} rows={all} value={filter} onClose={() => setShowFilter(false)}
          onApply={(f) => { setFilter(f); setShowFilter(false); load(); }} />
      )}
      {edit && table === "mdbarang" && (
        <BarangEdit row={edit.row} isNew={edit.isNew} onClose={() => setEdit(null)} onChanged={(k) => { setSel(k); load(); }} />
      )}
      {edit && isSimple && (
        <SimpleEdit table={table} row={edit.row} isNew={edit.isNew} rows={all} onClose={() => setEdit(null)} onChanged={(k) => { setSel(k); load(); }} />
      )}
      {edit && table !== "mdbarang" && !isSimple && (
        <PartyEdit table={table} row={edit.row} isNew={edit.isNew} rows={all} onClose={() => setEdit(null)} onChanged={(k) => { setSel(k); load(); }} />
      )}
    </div>
  );
}
