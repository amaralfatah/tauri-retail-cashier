import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, errText, type MasterTable, type Row } from "../api";
import { useApp } from "../appContext";
import { num } from "../format";
import { KEYS, kodeBarangBerikut, kodeUrut, loadAll, useList } from "../pages/masterLib";
import { ModalFrame, useMsgBox } from "../vb/VbGrid";

/** Barcode pabrik: hanya angka, minimal 8 digit. Kode buatan toko sendiri biasanya lebih pendek atau berhuruf. */
const miripBarcode = (t: string) => /^\d{8,}$/.test(t);
const s = (v: unknown) => String(v ?? "");
const rapi = (t: string) => (t.trim() ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(num(t)) : "");

/** Data master yang wajib ada sebelum barang bisa disimpan. Toko baru belum punya isinya, jadi dibuatkan "Umum". */
const UMUM: { table: MasterTable; awalan: string; lebar: number }[] = [
  { table: "mdkelompok", awalan: "", lebar: 2 },
  { table: "mdkategori", awalan: "", lebar: 3 },
  { table: "mdpemasok", awalan: "S", lebar: 3 },
];

interface Awal { teks: string; /** Teks ini kode/barcode hasil scan, atau nama yang diketik di pencarian. */ sebagai: "kode" | "nama" }

/**
 * Daftarkan barang baru tanpa meninggalkan nota yang sedang diisi. Yang perlu diketik hanya nama dan harga; sisanya diisi
 * dari barang yang terakhir didaftarkan dan bisa diganti. Data lengkap (foto, harga khusus, stok minimum) tetap di Data Barang.
 */
export function BarangCepat(props: { awal: Awal; pemasok?: string; onClose: () => void; onJadi: (kode: string) => void }) {
  const msg = useMsgBox();
  const teks = props.awal.teks.trim();
  // Yang diketik di kolom kode tanpa satu pun angka hampir pasti nama barang ("kacang mede").
  const dariKode = props.awal.sebagai === "kode" && /\d/.test(teks);
  const barcodeAwal = dariKode && miripBarcode(teks) ? teks : "";
  const [v, setV] = useState({
    nama: dariKode ? "" : teks, barcode: barcodeAwal, kode: dariKode && !barcodeAwal ? teks : "",
    satuan: "", beli: "", jual: "", kelompok: "", kategori: "", pemasok: props.pemasok ?? "",
  });
  /** Kode diketik sendiri, jadi tidak diganti saat kelompok atau kategori berubah. */
  const [kodeManual, setKodeManual] = useState(dariKode && !barcodeAwal);
  const [semua, setSemua] = useState<Row[] | null>(null);
  const kel = useList("mdkelompok");
  const kat = useList("mdkategori");
  const sat = useList("mdsatuan");
  const pem = useList("mdpemasok");
  const sibuk = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const set = (k: keyof typeof v, val: string) => setV((x) => ({ ...x, [k]: val }));

  // Pilihan bawaan mengikuti barang yang terakhir didaftarkan.
  useEffect(() => { loadAll("mdbarang", {}).then(setSemua).catch(() => setSemua([])); }, []);
  const terakhir = semua?.reduce<Row | null>((a, b) => (!a || Number(b.bid) > Number(a.bid) ? b : a), null) ?? null;
  useEffect(() => {
    if (!semua) return;
    const pilih = (kini: string, rows: Row[], kolom: string) => {
      if (kini) return kini;
      const lama = s(terakhir?.[kolom]);
      return rows.some((r) => s(r[kolom]) === lama) ? lama : s(rows[0]?.[kolom]);
    };
    setV((x) => ({
      ...x,
      satuan: pilih(x.satuan, sat.rows, "kodesatuan"), kelompok: pilih(x.kelompok, kel.rows, "kodekelompok"),
      kategori: pilih(x.kategori, kat.rows, "kodekategori"), pemasok: pilih(x.pemasok, pem.rows, "kodepemasok"),
    }));
  }, [semua, sat.rows, kel.rows, kat.rows, pem.rows]); // eslint-disable-line react-hooks/exhaustive-deps

  // Kode mengikuti kebiasaan toko: kalau barang terakhir memakai barcode sebagai kode, begitu juga barang ini.
  const pakaiBarcode = !!terakhir && !!s(terakhir.barcode) && s(terakhir.kodebarang) === s(terakhir.barcode);
  const kodeOtomatis = semua ? (pakaiBarcode && v.barcode.trim() ? v.barcode.trim() : kodeBarangBerikut(semua, v.kelompok + v.kategori)) : "";
  const kode = kodeManual ? v.kode : kodeOtomatis;

  const katList = kat.rows.filter((r) => !v.kelompok || !s(r.kodekelompok) || s(r.kodekelompok) === v.kelompok);
  const gantiKelompok = (k: string) => {
    const cocok = kat.rows.filter((r) => !s(r.kodekelompok) || s(r.kodekelompok) === k);
    setV((x) => ({ ...x, kelompok: k, kategori: cocok.some((r) => s(r.kodekategori) === x.kategori) ? x.kategori : s(cocok[0]?.kodekategori) }));
  };

  /** Buat "Umum" di tabel yang masih kosong, lalu kembalikan kodenya. */
  const pastikan = async (table: MasterTable, dipilih: string, tambahan: Row = {}): Promise<string> => {
    if (dipilih) return dipilih;
    const { awalan, lebar } = UMUM.find((u) => u.table === table)!;
    const { key, name } = KEYS[table];
    const rows = await loadAll(table, {});
    const ada = rows.find((r) => s(r[name]).toUpperCase() === "UMUM" && (!tambahan.kodekelompok || s(r.kodekelompok) === tambahan.kodekelompok));
    if (ada) return s(ada[key]);
    const baru = kodeUrut(rows.map((r) => r[key]), awalan, lebar);
    await api.masterSave(table, { [key]: baru, [name]: "Umum", ...tambahan }, null);
    return baru;
  };

  const simpan = async () => {
    if (sibuk.current) return;
    const nama = v.nama.trim();
    if (!nama) return msg.alert("Nama barang belum diisi.", "Informasi");
    if (!kode.trim()) return msg.alert("Kode barang belum diisi.", "Informasi");
    if (!v.satuan) return msg.alert("Satuan belum dipilih.", "Informasi");
    sibuk.current = true;
    try {
      const kodekelompok = await pastikan("mdkelompok", v.kelompok);
      const kodekategori = await pastikan("mdkategori", v.kategori, { kodekelompok });
      const kodepemasok = await pastikan("mdpemasok", v.pemasok, { aktif: 1 });
      const hrgbeli = Math.round(num(v.beli)), hrgjual = Math.round(num(v.jual));
      await api.masterSave("mdbarang", {
        kodebarang: kode.trim(), namabarang: nama, barcode: v.barcode.trim(), jenis: "Barang", aktif: 1,
        kodekelompok, kodekategori, kodepemasok, kodesatuan: v.satuan, hrgbeli, hrgjual,
        marginnilai: hrgjual - hrgbeli, marginpersen: hrgbeli > 0 ? Math.round(((hrgjual - hrgbeli) / hrgbeli) * 10000) / 100 : 0,
        stokawal: 0, stokmin: 0, stokmax: 0,
      }, null);
      props.onJadi(kode.trim());
    } catch (e) {
      msg.alert(errText(e), "Informasi");
    } finally {
      sibuk.current = false;
    }
  };

  // Enter pindah ke kolom berikutnya, dan dari Harga Jual ke tombol Simpan, seperti form lain.
  const enter = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || msg.node) return;
    const t = e.target as HTMLElement;
    if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)) return;
    e.preventDefault();
    const urut = [...(root.current?.querySelectorAll<HTMLElement>("input, select") ?? [])];
    const next = t.dataset.akhir ? null : urut[urut.indexOf(t) + 1];
    (next ?? document.querySelector<HTMLElement>('[data-vb="cSimpanCepat"]'))?.focus();
    if (next instanceof HTMLInputElement) next.select();
  };

  const kolom = (id: string, label: ReactNode, isi: ReactNode, lebar = "") => (
    <div className={`flex min-w-0 flex-col gap-1 ${lebar}`}>
      <Label htmlFor={`bc-${id}`} className="text-xs text-foreground">{label}</Label>
      {isi}
    </div>
  );
  const pilihan = (id: string, nilai: string, ganti: (v: string) => void, rows: Row[], key: string, name: string) => (
    <NativeSelect id={`bc-${id}`} size="sm" className="w-full min-w-0" value={nilai} onChange={(e) => ganti(e.target.value)}>
      {rows.length === 0 && <NativeSelectOption value="">Umum</NativeSelectOption>}
      {rows.map((r) => <NativeSelectOption key={s(r[key])} value={s(r[key])}>{s(r[name]) || s(r[key])}</NativeSelectOption>)}
    </NativeSelect>
  );
  const harga = (id: "beli" | "jual", akhir = false) => (
    <Input id={`bc-${id}`} inputMode="numeric" data-akhir={akhir ? "1" : undefined} className="h-8 text-right text-sm tabular-nums" value={v[id]} placeholder="0"
      onChange={(e) => set(id, e.target.value)} onBlur={() => set(id, rapi(v[id]))} />
  );
  const bintang = <span className="text-destructive" aria-label="wajib diisi">*</span>;

  return (
    <ModalFrame title="Daftarkan Barang Baru" width={560} onClose={props.onClose}
      footer={
        <>
          <Button type="button" variant="outline" className="h-8 text-xs" onClick={props.onClose}>Tutup <Kbd>Esc</Kbd></Button>
          <Button type="button" className="h-8 px-4 text-xs font-semibold" data-vb="cSimpanCepat" disabled={!semua} onClick={() => void simpan()}>Simpan</Button>
        </>
      }>
      <div ref={root} className="flex flex-col gap-4" onKeyDown={enter}>
        <div className="grid grid-cols-3 gap-x-3 gap-y-2.5">
          {kolom("nama", <>Nama Barang {bintang}</>, <Input id="bc-nama" autoFocus className="h-8 text-sm" value={v.nama} onChange={(e) => set("nama", e.target.value)} />, "col-span-3")}
          {kolom("satuan", <>Satuan {bintang}</>, pilihan("satuan", v.satuan, (x) => set("satuan", x), sat.rows, "kodesatuan", "kodesatuan"))}
          {kolom("beli", "Harga Beli", harga("beli"))}
          {kolom("jual", "Harga Jual", harga("jual", true))}
        </div>
        <div className="rounded-md border border-border bg-muted p-3">
          <p className="mb-2.5 text-xs text-muted-foreground">Bagian ini sudah kami isi. Ganti kalau tidak cocok.</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            {kolom("barcode", "Barcode", <Input id="bc-barcode" className="h-8 bg-card text-sm" value={v.barcode} onChange={(e) => set("barcode", e.target.value)} />)}
            {kolom("kode", "Kode Barang", <Input id="bc-kode" className="h-8 bg-card text-sm" value={kode} onChange={(e) => { setKodeManual(true); set("kode", e.target.value); }} />)}
            {kolom("kelompok", "Kelompok", pilihan("kelompok", v.kelompok, gantiKelompok, kel.rows, "kodekelompok", "namakelompok"))}
            {kolom("kategori", "Kategori", pilihan("kategori", v.kategori, (x) => set("kategori", x), katList, "kodekategori", "namakategori"))}
            {kolom("pemasok", "Supplier", pilihan("pemasok", v.pemasok, (x) => set("pemasok", x), pem.rows, "kodepemasok", "namapemasok"), "col-span-2")}
          </div>
        </div>
      </div>
      {msg.node}
    </ModalFrame>
  );
}

/**
 * Tawaran mendaftarkan barang dari layar isian. `boleh` false untuk Kasir dan pengguna tanpa hak ke Data Barang.
 * `onJadi` menerima barang yang baru dibuat; `kunci` dikembalikan apa adanya (mis. baris yang kodenya sedang diganti).
 */
export function useBarangCepat<K = undefined>(p: { pemasok?: string; onJadi: (b: Row, kunci?: K) => void; onTutup?: () => void }) {
  const { user, ditolak } = useApp();
  const [awal, setAwal] = useState<(Awal & { kunci?: K }) | null>(null);
  const boleh = user.level.toUpperCase() !== "KASIR" && !ditolak?.has("mnMDDataBarang");
  const tutup = () => { setAwal(null); p.onTutup?.(); };
  return {
    boleh,
    terbuka: !!awal,
    buka: (teks: string, sebagai: Awal["sebagai"], kunci?: K) => setAwal({ teks, sebagai, kunci }),
    node: awal && (
      <BarangCepat awal={awal} pemasok={p.pemasok} onClose={tutup}
        onJadi={async (kode) => {
          const b = await api.barangFind(kode).catch(() => null);
          const kunci = awal.kunci;
          setAwal(null);
          if (b) p.onJadi(b, kunci);
        }} />
    ),
  };
}
export const TEKS_DAFTARKAN = "Daftarkan barang ini";
