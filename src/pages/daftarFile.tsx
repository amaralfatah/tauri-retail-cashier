import { Fragment, ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { errText } from "../api";
import { berkasApi } from "../api/berkas";
import { useApp } from "../appContext";
import { cetakLaporan } from "../components/Struk";
import { rp, tglID, today } from "../format";
import { GridCol, isiTeks, ModalFrame, useMsgBox } from "../vb/VbGrid";
import "./daftarFile.css";

/** Teks isi sel daftar, termasuk yang dibungkus tanda (mis. Stok Akhir yang menipis). */
export const teks = (v: ReactNode): string => isiTeks(v) ?? "";

export interface OpsiCsv { pemisah: string; bom: boolean; lewatiKosong: boolean }

/** Tambahan untuk hasil Export dan Cetak. Tanpa ini hasilnya sama dengan daftar di layar. */
export interface OpsiDaftar<T> {
  /** Rentang waktu isi daftar, mis. "1 Des 2026 sampai 25 Des 2026". Dicetak di bawah judul, dan ditulis di bawah daftar pada file. */
  periode?: string;
  /** Baris jumlah di bawah daftar: nama dan nilainya. Angka ditulis sebagai uang. */
  total?: [string, number | string][];
  /** Kolom file Export, kalau berbeda dari kolom di layar. */
  kolomExport?: GridCol<T>[];
  /** Susunan hasil Cetak, kalau berbeda dari kolom di layar. */
  cetak?: {
    kolom: GridCol<T>[];
    /** Judul kelompok sebuah baris, dari yang terluar. Baris harus sudah urut menurut kelompoknya; nomor baris mulai lagi dari 1 di tiap kelompok. */
    kelompok?: (r: T) => string[];
    urut?: (rows: T[]) => T[];
  };
}

const nilaiTotal = (v: number | string) => (typeof v === "number" ? rp(v) : v);

/** Baris di bawah daftar pada file Export: jumlah, lalu rentang waktunya. Baris pertama file tetap judul kolom. */
function barisAkhir<T>(opsi: OpsiDaftar<T> | undefined, lebar: number): string[][] {
  const isi: [string, string][] = (opsi?.total ?? []).map(([n, v]) => [n, nilaiTotal(v)]);
  if (opsi?.periode) isi.push(["Periode", opsi.periode]);
  return isi.map((b) => [...b, ...Array<string>(Math.max(0, lebar - 2)).fill("")]);
}

/** Baris daftar dibagi menurut judul kelompoknya. `judul` hanya berisi judul yang berubah dari bagian sebelumnya. */
export function bagiKelompok<T>(rows: T[], kelompok?: (r: T) => string[]): { judul: [number, string][]; rows: T[] }[] {
  if (!kelompok) return [{ judul: [], rows }];
  const hasil: { judul: [number, string][]; rows: T[] }[] = [];
  let dulu: string[] = [];
  for (const r of rows) {
    const kini = kelompok(r);
    const beda = kini.findIndex((x, i) => x !== dulu[i]);
    if (!hasil.length || beda >= 0) hasil.push({ judul: kini.map((x, i): [number, string] => [i, x]).slice(Math.max(0, beda)), rows: [] });
    hasil[hasil.length - 1].rows.push(r);
    dulu = kini;
  }
  return hasil;
}

/** Isi file CSV dari kolom dan baris daftar. Dipisah titik koma supaya langsung terbaca di Excel berbahasa Indonesia. */
export function buatCsv<T>(cols: GridCol<T>[], rows: T[], o: OpsiCsv, opsi?: OpsiDaftar<T>): string {
  const sep = o.pemisah === "\\t" ? "\t" : o.pemisah || ";";
  const esc = (s: string) => (s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const baris = rows.map((r, i) => cols.map((c) => teks(c.render(r, i)).trim()));
  const isi = o.lewatiKosong ? baris.filter((b) => b.some((x) => x !== "")) : baris;
  const semua = [cols.map((c) => c.title), ...isi, ...barisAkhir(opsi, cols.length)].map((b) => b.map(esc).join(sep));
  return (o.bom ? "﻿" : "") + semua.join("\r\n") + "\r\n";
}

type Msg = ReturnType<typeof useMsgBox>;

/**
 * Tombol Export dan Cetak untuk daftar bergaya ListView. Export menyimpan daftar yang sedang tampil
 * (sesudah filter) sebagai CSV, atau Excel kalau `excel` (nama lembarnya) diisi; Cetak mencetak daftar yang sama sebagai laporan sederhana.
 * `opsi` menambah rentang waktu dan jumlah, atau mengganti susunan kolomnya.
 * Taruh `node` di dalam tampilan halaman.
 */
export function useDaftarFile<T>(judul: string, cols: GridCol<T>[], rows: T[], msg: Msg, excel?: string, opsi?: OpsiDaftar<T>) {
  const kolomFile = opsi?.kolomExport ?? cols;
  const kolomCetak = opsi?.cetak?.kolom ?? cols;
  const { setting } = useApp();
  const [dlg, setDlg] = useState<string | null>(null);
  const [lembar, setLembar] = useState<T[] | null>(null);

  const ekspor = async () => {
    if (!rows.length) return msg.alert("Belum ada data yang bisa diekspor.");
    try {
      const nama = await berkasApi.eksporNama(judul, excel ? "xlsx" : "csv");
      if (!excel) return setDlg(nama);
      // Aslinya daftar dikirim ke lembar Excel; di sini disimpan sebagai file .xlsx di folder Documents.
      const baris = rows.map((r, i) => kolomFile.map((c) => teks(c.render(r, i)).trim()));
      const f = await berkasApi.simpanXlsx(nama.replace(/\.csv$/i, ".xlsx"), excel, kolomFile.map((c) => c.title), kolomFile.map((c) => c.align === "right"),
        [...baris, ...barisAkhir(opsi, kolomFile.length)]);
      msg.alert(`File tersimpan di ${f}.`);
    } catch (e) { msg.alert(errText(e)); }
  };
  const cetak = async () => {
    if (!rows.length) return msg.alert("Belum ada data yang bisa dicetak.");
    setLembar(opsi?.cetak?.urut?.(rows) ?? rows);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
    try { await cetakLaporan(); } catch (e) { msg.alert(errText(e)); }
  };

  const total = kolomCetak.reduce((s, c) => s + c.width, 0);
  const s = setting;
  const alamat = [s.alamat, s.kota].filter(Boolean).join(", ") + (s.tlp ? `\nTelp. ${s.tlp}` : "");
  const node = (
    <>
      {dlg !== null && (
        <EksporDialog nama={dlg} onClose={() => setDlg(null)}
          onSimpan={async (path, o) => {
            try {
              const f = await berkasApi.simpanFile(path, buatCsv(kolomFile, rows, o, opsi));
              setDlg(null);
              msg.alert(`File tersimpan di ${f}.`);
            } catch (e) { msg.alert(errText(e)); }
          }} />
      )}
      {lembar && createPortal(
        <div className="daftar-cetak">
          <div className="dc-nama">{s.namausaha}</div>
          <div className="dc-alamat">{alamat}</div>
          <div className="dc-judul">{judul}</div>
          {opsi?.periode && <div>Periode {opsi.periode}</div>}
          <div className="dc-tgl">Dicetak {tglID(today())}</div>
          <table>
            <colgroup>{kolomCetak.map((c, i) => <col key={i} style={{ width: `${(c.width / total) * 100}%` }} />)}</colgroup>
            <thead><tr>{kolomCetak.map((c, i) => <th key={i} className={c.align === "right" ? "r" : ""}>{c.title}</th>)}</tr></thead>
            <tbody>
              {bagiKelompok(lembar, opsi?.cetak?.kelompok).map((b, n) => (
                <Fragment key={n}>
                  {b.judul.map(([tingkat, nama]) => (
                    <tr key={`j${tingkat}`} className="dc-kelompok"><td colSpan={kolomCetak.length} style={{ paddingLeft: 3 + tingkat * 12 }}>{nama}</td></tr>
                  ))}
                  {b.rows.map((r, i) => (
                    <tr key={i}>{kolomCetak.map((c, j) => <td key={j} className={c.align === "right" ? "r" : ""}>{teks(c.render(r, i))}</td>)}</tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
          {opsi?.total?.length ? (
            <div className="dc-total">{opsi.total.map(([n, v]) => <div key={n}><span>{n}</span><span>{nilaiTotal(v)}</span></div>)}</div>
          ) : null}
          <div className="dc-jumlah">Jumlah data : {lembar.length}</div>
        </div>,
        document.body,
      )}
    </>
  );
  return { ekspor, cetak, node };
}

/** FrmOpsiTextEkspor ("Ekspor File Text"): nama file, pemisah kolom, dan pilihan isi. */
function EksporDialog(props: { nama: string; onClose: () => void; onSimpan: (path: string, o: OpsiCsv) => void }) {
  const [path, setPath] = useState(props.nama);
  const [pemisah, setPemisah] = useState(";");
  const [bom, setBom] = useState(true);
  const [kosong, setKosong] = useState(true);
  return (
    <ModalFrame
      title="Ekspor File Text / CSV"
      width={460}
      onClose={props.onClose}
      footer={
        <>
          <Button type="button" variant="outline" className="h-8 text-xs" data-vb="btnCancel" onClick={props.onClose}>
            Batal <Kbd>Esc</Kbd>
          </Button>
          <Button
            type="button"
            className="h-8 text-xs"
            data-vb="btnOK"
            onClick={() => props.onSimpan(path, { pemisah, bom, lewatiKosong: kosong })}
          >
            Simpan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="csv-path" className="text-xs">Lokasi File</Label>
          <Input id="csv-path" data-vb="txtFileName" className="h-8 text-xs" value={path} onChange={(e) => setPath(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="csv-sep" className="text-xs">Pemisah Kolom</Label>
          <Input id="csv-sep" data-vb="txtFieldDelimiter" className="h-8 w-28 text-xs" value={pemisah} onChange={(e) => setPemisah(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <Label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-normal">
            <Checkbox data-vb="chkUnicaode" checked={bom} onCheckedChange={(c) => setBom(Boolean(c))} />
            <span>Simpan sebagai Unicode (UTF-8 BOM)</span>
          </Label>
          <Label className="flex w-fit cursor-pointer items-center gap-2 text-xs font-normal">
            <Checkbox data-vb="chkSuppressBlank" checked={kosong} onCheckedChange={(c) => setKosong(Boolean(c))} />
            <span>Lewati baris kosong</span>
          </Label>
        </div>
      </div>
    </ModalFrame>
  );
}
