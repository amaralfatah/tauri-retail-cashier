import type { CSSProperties } from "react";
import type { Row } from "../../api";
import { sekarang } from "../../format";
import { getLocal } from "../../pages/localSettings";
import { usePratinjau } from "../../pages/fotoBarang";
import { polaAngka } from "../../pages/kasirSettings";
import layoutLama from "./fakturLama.json";

/**
 * Faktur penjualan seperti Toko Pro lama saat Cara mencetak struk bukan "Direct" (Custom / Direct-Custom), atau kertasnya A4/A5.
 * Aplikasi lama mencetaknya lewat ActiveReports (FUN_0069fd30 case 0x1d, FUN_0069f0d0) dengan layout di folder `_report`:
 * Mini Printer 75mm-80mm → FakturMini1.rpx, 56mm-58mm → FakturMini2.rpx, A4 → Faktur.rpx, A5 → Faktur2.rpx.
 * Layout itu disalin apa adanya ke `fakturLama.json` (tools/rpx-faktur.mjs); posisi dan ukuran dalam twips (1/20 pt).
 */

type Kontrol = {
  jenis: string; nama: string; field?: string; teks?: string; format?: string; style?: Record<string, string>;
  l?: number; t?: number; w?: number; h?: number; x1?: number; y1?: number; x2?: number; y2?: number; gaya?: number; tebal?: number;
};
type Bagian = { jenis: string; tinggi: number; controls: Kontrol[] };
type Layout = { file: string; lebarKertas: number; tinggiKertas: number; lebarCetak: number; sections: Bagian[] };
type Ukuran = "80" | "58" | "A4" | "A5";

const LAYOUT = layoutLama as unknown as Record<Ukuran, Layout>;

/** Margin halaman (twips) yang diatur aplikasi lama sebelum mencetak: atas, bawah, kiri, kanan. */
const MARGIN: Record<Ukuran, [number, number, number, number]> = {
  "80": [200, 300, 200, 200], "58": [200, 300, 200, 200], A4: [500, 400, 500, 500], A5: [500, 400, 500, 500],
};

function ukuranFaktur(ukuran = getLocal("ukuranKertas")): Ukuran {
  if (/A4/i.test(ukuran)) return "A4";
  if (/A5/i.test(ukuran)) return "A5";
  if (/58/.test(ukuran)) return "58";
  return "80";
}

/**
 * Apakah struk penjualan dicetak sebagai faktur lama. Aplikasi lama hanya mencetak teks struk bila Cara mencetak struk
 * "Direct" dengan kertas Mini Printer (FrmTransJualBayar_cSimpan_Click, FrmTransJual_cCetakUlang_Click); selain itu faktur.
 */
export function pakaiFaktur(trans?: { header: Row } | null): boolean {
  if (trans && String(trans.header.kode ?? "TJ") !== "TJ") return false;
  return getLocal("jnsPrinter") !== "Direct" || /A4|A5/i.test(getLocal("ukuranKertas"));
}

const pt = (twips: number) => `${twips / 20}pt`;

const SATUAN = ["", "SATU ", "DUA ", "TIGA ", "EMPAT ", "LIMA ", "ENAM ", "TUJUH ", "DELAPAN ", "SEMBILAN "];
function ratusan(n: number): string {
  const r = Math.floor(n / 100), p = n % 100;
  let s = r === 0 ? "" : r === 1 ? "SERATUS " : `${SATUAN[r]}RATUS `;
  if (p === 10) s += "SEPULUH ";
  else if (p === 11) s += "SEBELAS ";
  else if (p > 11 && p < 20) s += `${SATUAN[p - 10]}BELAS `;
  else if (p >= 20) s += `${SATUAN[Math.floor(p / 10)]}PULUH ${SATUAN[p % 10]}`;
  else s += SATUAN[p];
  return s;
}

/** Terbilang huruf besar dengan akhiran "RUPIAH", seperti FUN_006a6e40 aplikasi lama (lblNilai di faktur A4/A5). */
export function terbilang(nilai: number): string {
  let n = Math.round(Math.abs(Number(nilai) || 0));
  const kelompok: [number, string][] = [[1e12, "TRILYUN "], [1e9, "MILYAR "], [1e6, "JUTA "], [1e3, "RIBU "]];
  let s = "";
  for (const [besar, nama] of kelompok) {
    const k = Math.floor(n / besar);
    n -= k * besar;
    if (k) s += besar === 1e3 && k === 1 ? "SERIBU " : ratusan(k) + nama;
  }
  return `${s}${ratusan(n)}RUPIAH `;
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const BULAN3 = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function tanggal(v: unknown): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** Format VB/ActiveReports (`###,##0.00`, `dd/mm/yyyy`, `dd Mmm Yyyy`, `d mmmm yyyy`) dengan pengaturan Indonesia. */
function format(nilai: unknown, pola?: string): string {
  if (nilai === null || nilai === undefined) return "";
  // Tanggal tanpa format tampil sebagai tanggal pendek Windows Indonesia (dd/mm/yyyy).
  if (!pola) return tanggal(nilai) ? format(nilai, "dd/mm/yyyy") : String(nilai);
  if (/#|0/.test(pola)) {
    if (typeof nilai === "string" && (nilai.trim() === "" || Number.isNaN(Number(nilai)))) return nilai;
    return polaAngka(pola, Number(nilai));
  }
  const d = tanggal(nilai);
  if (!d) return String(nilai);
  const dd = String(d.getDate()).padStart(2, "0"), mm = String(d.getMonth() + 1).padStart(2, "0");
  const p = pola.toLowerCase();
  if (p === "dd/mm/yyyy") return `${dd}/${mm}/${d.getFullYear()}`;
  if (p === "dd mmm yyyy") return `${dd} ${BULAN3[d.getMonth()]} ${d.getFullYear()}`;
  if (p === "d mmmm yyyy") return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
  return String(nilai);
}

/** Nama huruf aslinya lebih dulu; MS Serif adalah huruf bitmap yang tidak bisa dipakai browser, jadi diganti huruf serif. */
function hurufCss(nama?: string): string | undefined {
  if (!nama) return undefined;
  if (/^MS Serif$/i.test(nama)) return `"MS Serif", "Times New Roman", serif`;
  if (/Reference Sans Serif/i.test(nama)) return `"MS Reference Sans Serif", Verdana, sans-serif`;
  if (/Sans Serif|Arial/i.test(nama)) return `"${nama}", Arial, sans-serif`;
  return `"${nama}", serif`;
}

function gayaTeks(st: Record<string, string> = {}): CSSProperties {
  return {
    fontFamily: hurufCss(st["font-family"]),
    fontSize: st["font-size"],
    fontWeight: st["font-weight"] === "bold" ? 700 : 400,
    color: st.color ?? "#000",
    textAlign: (st["text-align"] as CSSProperties["textAlign"]) ?? "left",
    whiteSpace: st["white-space"] === "nowrap" ? "nowrap" : "pre-wrap",
  };
}

export function FakturLama({ trans, setting }: { trans: { header: Row; detail: Row[] }; setting: Row | null }) {
  const ukuran = ukuranFaktur();
  const lay = LAYOUT[ukuran];
  const [atas, bawah, kiri, kanan] = MARGIN[ukuran];
  const s = setting ?? {};
  const h = trans.header;
  const logoPath = getLocal("logo");
  const logo = usePratinjau(logoPath);
  // Gambar logo dibaca dulu sebelum dialog cetak dibuka (lihat tungguFaktur di Struk.tsx).
  const siap = !logoPath.trim() || logo !== null;

  const kini = sekarang();
  // Isi label yang diatur kode aplikasi lama (FUN_0069f0d0), bukan dari data transaksi.
  const label: Record<string, string> = {
    lblnama: String(s.namausaha ?? ""),
    lblalamat: `${s.alamat ?? ""}, ${s.kota ?? ""} - ${s.provinsi ?? ""}\r\nTlp/Fax : ${s.tlp ?? ""} / ${s.fax ?? ""}, Kode Pos ${s.kodepos ?? ""}\r\nWebsite : ${s.website ?? ""} Email ${s.email ?? ""}`,
    lblheader: `${s.header1 ?? ""}\r\n${s.header2 ?? ""}`,
    lblket: `${s.footer1 ?? ""}\r\n${s.footer2 ?? ""}`,
    lblnilai: terbilang(Number(h.totaltrans)),
    lbltgl: `Tgl. Cetak : ${String(kini.getDate()).padStart(2, "0")}/${String(kini.getMonth() + 1).padStart(2, "0")}/${kini.getFullYear()}`,
  };
  // Nama kolom query lama → data aplikasi ini.
  const nilaiKepala = (f: string): unknown => {
    if (f === "namakaryawan") return h.namakasir;
    return h[f];
  };
  const nilaiBaris = (d: Row, f: string): unknown => {
    if (f === "subtotal") return (Number(d.jmljual) || 0) * (Number(d.hrgterjual) || 0); // (td.jmljual*td.hrgterjual) as subtotal
    if (f in d) return d[f];
    if (f === "barcode") return "";
    return nilaiKepala(f);
  };

  const gambarKontrol = (k: Kontrol, i: number, nilai: (k: Kontrol) => unknown) => {
    if (k.jenis === "Line") {
      const x1 = k.x1 ?? 0, y1 = k.y1 ?? 0, x2 = k.x2 ?? 0, y2 = k.y2 ?? 0;
      const garis = `${k.tebal ?? 1}px ${k.gaya === 2 ? "dashed" : "solid"} #000`;
      const datar = y1 === y2;
      return (
        <div key={i} data-slot="faktur-garis" style={{
          position: "absolute", left: pt(Math.min(x1, x2)), top: pt(Math.min(y1, y2)),
          width: datar ? pt(Math.abs(x2 - x1)) : 0, height: datar ? 0 : pt(Math.abs(y2 - y1)),
          [datar ? "borderTop" : "borderLeft"]: garis,
        }} />
      );
    }
    const kotak: CSSProperties = { position: "absolute", left: pt(k.l ?? 0), top: pt(k.t ?? 0), width: pt(k.w ?? 0), height: pt(k.h ?? 0), overflow: "hidden" };
    if (k.jenis === "Shape") return <div key={i} data-slot="faktur-kotak" style={{ ...kotak, border: "1px solid #000" }} />;
    if (k.jenis === "Image") {
      return logo ? <img key={i} src={logo} alt="" data-slot="faktur-logo" style={{ ...kotak, objectFit: "contain" }} /> : null;
    }
    const isi = k.jenis === "Label" ? label[k.nama.toLowerCase()] ?? k.teks ?? "" : format(nilai(k), k.format);
    return <div key={i} data-slot="faktur-teks" style={{ ...kotak, lineHeight: 1.15, ...gayaTeks(k.style) }}>{isi}</div>;
  };

  const sisa = Number(h.sisa) || 0;
  const nilaiGrup = (k: Kontrol): unknown => {
    // Script GroupFooter1: Jatuh Tempo diganti "-" kalau tidak ada piutang.
    if (k.nama === "fJthTempo" && sisa >= 0) return "-";
    return k.field ? nilaiKepala(k.field) : "";
  };
  const bagian = (b: Bagian, key: string, nilai: (k: Kontrol) => unknown) =>
    b.tinggi > 0 ? (
      <tr key={key}><td style={{ padding: 0 }}>
        <div style={{ position: "relative", width: pt(lay.lebarCetak), height: pt(b.tinggi), overflow: "hidden" }}>
          {b.controls.map((k, i) => gambarKontrol(k, i, nilai))}
        </div>
      </td></tr>
    ) : null;

  const ambil = (jenis: string) => lay.sections.filter((b) => b.jenis === jenis);
  const [kepalaHal] = ambil("PageHeader");
  const [kakiHal] = ambil("PageFooter");
  const [kepalaGrup] = ambil("GroupHeader");
  const kakiGrup = ambil("GroupFooter");
  const [detail] = ambil("Detail");
  const halaman = ukuran === "A4" ? "A4" : `${lay.lebarKertas / 1440}in ${ukuran === "A5" ? `${lay.tinggiKertas / 1440}in` : "auto"}`;

  return (
    <div className="struk faktur-lama" data-siap={siap ? "1" : "0"} data-layout={lay.file} style={{ width: pt(lay.lebarCetak) }}>
      <style>{`@media print { @page { size: ${halaman}; margin: ${pt(atas)} ${pt(kanan)} ${pt(bawah)} ${pt(kiri)}; } }`}</style>
      {/* thead/tfoot diulang di setiap halaman, seperti PageHeader/PageFooter ActiveReports. */}
      <table style={{ borderCollapse: "collapse", borderSpacing: 0 }}>
        <thead>{kepalaHal && bagian(kepalaHal, "ph", () => "")}</thead>
        <tbody>
          {kepalaGrup && bagian(kepalaGrup, "gh", nilaiGrup)}
          {trans.detail.map((d, n) =>
            detail && bagian(detail, `d${n}`, (k) => (k.nama.toLowerCase() === "nomor" ? n + 1 : k.field ? nilaiBaris(d, k.field) : "")),
          )}
          {kakiGrup.map((b, i) => bagian(b, `gf${i}`, nilaiGrup))}
        </tbody>
        <tfoot>{kakiHal && bagian(kakiHal, "pf", () => "")}</tfoot>
      </table>
    </div>
  );
}
