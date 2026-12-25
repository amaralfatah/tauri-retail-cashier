import { CSSProperties, memo, ReactNode, RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Row } from "../../api";
import type { BarisExcel, SelExcel } from "../../api/berkas";
import { qty, rp, tglID, today } from "../../format";
import { usePratinjau } from "../fotoBarang";
import { getLocal } from "../localSettings";
import { Kind, kertasLaporan } from "./defs";

type Al = "l" | "r" | "c";
/** Isi asli sebuah sel untuk Excel: angka dengan formatnya, atau tanggal (yyyy-mm-dd). */
type Asli = { n: number; f: "rp" | "jml" | "kurung" } | { tgl: string };
interface C { __c: 1; v: ReactNode; span?: number; a?: Al; x?: Asli }
type Cell = ReactNode | C;
/** Laporan yang dibuka saat baris diklik dua kali: namamenu tujuan dan filter yang ditimpa. */
export interface Buka { menu: string; filter: Record<string, string> }
interface Def { cls: string; cells: Cell[]; buka?: Buka }
interface Col { w: number; a?: Al }
export interface Built { cols: Col[]; rows: Def[]; wide?: boolean }

const c = (v: ReactNode, span?: number, a?: Al): C => ({ __c: 1, v, span, a });
const isC = (x: Cell): x is C => typeof x === "object" && x !== null && (x as C).__c === 1;
const n = (x: unknown) => Number(x) || 0;
/** Perataan sel: sel yang melebar atau punya perataan sendiri memakai miliknya, selain itu mengikuti kolomnya. */
const rata = (cell: Cell, kolom?: Col): Al | undefined => (isC(cell) && (cell.span !== undefined || cell.a) ? cell.a : kolom?.a);
const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0);

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const bulanTahun = (iso: string) => `${BULAN[Number(iso.slice(5, 7)) - 1] ?? iso.slice(5, 7)} ${iso.slice(0, 4)}`;
const hari = (x: unknown) => String(x ?? "").slice(0, 10);

// Format kolom mengikuti OutputFormat di layout lama (analisis/ui/laporan_cetak.json).
const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tglPola = (iso: unknown, f: (d: string, m: number, y: string) => string) => {
  const s = String(iso ?? "");
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? f(m[3], Number(m[2]) - 1, m[1]) : s;
};
/** "dd Mmm yyyy": 28 Nov 2026 */
const tglBln = (iso: unknown) => tglPola(iso, (d, m, y) => `${d} ${BULAN_PENDEK[m] ?? m + 1} ${y}`);
/** "dd Mmmm yyyy": 28 November 2026 */
const tglBlnPanjang = (iso: unknown) => tglPola(iso, (d, m, y) => `${d} ${BULAN[m] ?? m + 1} ${y}`);
/** "dd/mm/yy": 28/11/26 */
const tglPendek = (iso: unknown) => tglPola(iso, (d, m, y) => `${d}/${String(m + 1).padStart(2, "0")}/${y.slice(2)}`);
const desimal2 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "###,##0.00": 2,00 */
const jml2 = (v: unknown) => desimal2.format(Number(v) || 0);
const angka = (v: unknown, teks: string, f: "rp" | "jml" | "kurung"): C => ({ __c: 1, v: teks, x: { n: Math.round(n(v) * 100) / 100, f } });
/** Sel uang, jumlah, dan tanggal: di layar dan kertas berupa teks, di Excel berupa angka dan tanggal asli. */
const sRp = (v: unknown) => angka(v, rp(v), "rp");
const sJml = (v: unknown) => angka(v, jml2(v), "jml");
const sTgl = (iso: unknown, teks = tglID(iso)): C => ({ __c: 1, v: teks, x: /^\d{4}-\d{2}-\d{2}/.test(String(iso ?? "")) ? { tgl: hari(iso) } : undefined });
/** Satu nota pada tanggalnya. */
const bukaNota = (menu: string, r: Row): Buka => ({ menu, filter: { notrans: String(r.notrans ?? ""), dari: hari(r.tgltrans), sampai: hari(r.tgltrans) } });
/** Satu tanggal ("yyyy-mm-dd") atau satu bulan ("yyyy-mm"). */
const bukaTanggal = (menu: string, k: string): Buka => {
  if (k.length === 10) return { menu, filter: { dari: k, sampai: k } };
  const akhir = new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)), 0).getDate();
  return { menu, filter: { dari: `${k}-01`, sampai: `${k}-${String(akhir).padStart(2, "0")}` } };
};

function groupBy<T>(rows: T[], key: (r: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r); const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); }
  return [...m.entries()];
}

/**
 * Kelompok menurut kode, urut kode, dengan namanya sebagai judul. Dua pelanggan yang bernama sama tetap dua kelompok,
 * dan kodenya ikut ditulis supaya bisa dibedakan.
 */
function groupKode(rows: Row[], kode: string, nama: string): { judul: string; ls: Row[] }[] {
  const g = groupBy(rows, (r) => String(r[kode] ?? r[nama] ?? "")).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const judul = g.map(([, ls]) => String(ls[0][nama] ?? ""));
  return g.map(([k, ls], i) => ({ judul: k && judul.filter((x) => x === judul[i]).length > 1 ? `${judul[i]} (${k})` : judul[i], ls }));
}

/** Baris dengan label di kiri dan angka di kolom-kolom terakhir. */
const tail = (ncol: number, label: string, vals: Cell[], cls = "sub"): Def => ({
  cls, cells: [c(label, ncol - vals.length, "r"), ...vals],
});

function infoRow(left: string, lv: ReactNode, right: string, rv: ReactNode, ncol: number, split: number): Def {
  return { cls: "info", cells: [c(<>{left} : {lv}</>, split), c(right ? <>{right} : {rv}</> : "", ncol - split)] };
}

/* ---- Penjualan / pembelian / laba rugi per nota ---- */
function perNota(rows: Row[], mode: "jual" | "beli" | "lr"): Built {
  const jual = mode !== "beli";
  const lr = mode === "lr";
  const cols: Col[] = lr
    ? [{ w: 5, a: "r" }, { w: 12 }, { w: 31 }, { w: 9 }, { w: 9, a: "r" }, { w: 11, a: "r" }, { w: 11, a: "r" }, { w: 12, a: "r" }]
    : [{ w: 5, a: "r" }, { w: 12 }, { w: 31 }, { w: 9 }, { w: 9, a: "r" }, { w: 16, a: "r" }, { w: 18, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  let grand = 0;
  const perNo = groupBy(rows, (r) => String(r.notrans));
  for (const [no, ls] of perNo) {
    const h = ls[0];
    const split = lr ? 5 : 4;
    out.push({ cls: "spasi", cells: [c("", N)] });
    // Susunan seperti layout lama: kiri No. Transaksi, Tanggal, Kasir; kanan Sales (hanya penjualan), Pelanggan/Supplier, Catatan.
    // Klik dua kali pada nomornya membuka nota itu saja (di sana ada tombol Batalkan Nota).
    const buka = !lr && perNo.length > 1 ? bukaNota(jual ? "mnLapPenjualanDetil" : "mnLapPembelianDetil", h) : undefined;
    out.push({ ...infoRow(lr && h.kode === "RJ" ? "No. Retur" : "No. Transaksi", no, jual ? "Sales" : "", h.namasales as string, N, split), buka });
    out.push(infoRow("Tanggal", tglBln(h.tgltrans), jual ? "Pelanggan" : "Supplier", (jual ? h.namapelanggan : h.namapemasok) as string, N, split));
    out.push(infoRow("Kasir", h.namakasir as string, "Catatan", h.catatan as string, N, split));
    out.push({ cls: "head", cells: lr
      ? ["No", "Kode", "Nama Barang", "Satuan", "Jml", "Hrg.Beli", "Hrg.Jual", "Laba/Rugi"]
      : ["No", "Kode", "Nama Barang", "Satuan", "Jml", "Harga", "Subtotal"] });
    ls.forEach((r, i) => out.push({ cls: "row", cells: lr
      ? [i + 1, r.kodebarang as string, r.namabarang as string, r.satuanjual as string, sJml(r.jmljual), sRp(r.hrgbelij), sRp(r.hrgterjual), sRp(r.keuntungansubtotal)]
      : [i + 1, r.kodebarang as string, r.namabarang as string, r.satuanjual as string, sJml(r.jmljual), sRp(r.hrgterjual), sRp(r.subtotal)] }));
    const total = sum(ls, (r) => n(r.subtotal));
    if (lr) {
      // Seperti aslinya: laba = jumlah laba tiap baris; retur bernilai negatif dan diskon nota tidak dikurangkan.
      const laba = sum(ls, (r) => n(r.keuntungansubtotal));
      grand += laba;
      out.push(tail(N, "Laba/Rugi per Transaksi :", [sRp(laba)]));
    } else {
      grand += n(h.totaltrans);
      out.push(tail(N, "Total :", [sRp(total)]));
      out.push(tail(N, "Diskon :", [sRp(h.diskonnilai)], "sub2"));
      out.push(tail(N, "Biaya :", [sRp(h.biaya)], "sub2"));
      out.push(tail(N, "Total Transaksi :", [sRp(h.totaltrans)], "sub2"));
      if (n(h.bayarlain2) > 0) out.push(tail(N, "Uang Muka :", [sRp(h.bayarlain2)], "sub2"));
      out.push(tail(N, jual ? "Bayar Tunai :" : "Jml. Bayar :", [sRp(h.jmlbayar)], "sub2"));
      if (n(h.bayarlain1) > 0) {
        out.push(tail(N, "Non Tunai :", [sRp(h.bayarlain1)], "sub2"));
        out.push({ cls: "info", cells: [c(`Pembayaran Non Tunai : Jenis : ${h.ketbayarlain1 ?? ""}  Kartu : ${h.kartu ?? ""}  Noref : ${h.norefkartu ?? ""}`, N)] });
      }
      out.push(tail(N, "Sisa/Kekurangan :", [sRp(h.sisa)], "sub2"));
    }
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, lr ? "Total Laba/Rugi :" : jual ? "Total Penjualan :" : "Total Pembelian :", [sRp(grand)], "tot"));
  return { cols, rows: out };
}

/* ---- Harian / per supplier ---- */
function harian(rows: Row[], jual: boolean): Built {
  const cols: Col[] = jual
    ? [{ w: 5, a: "r" }, { w: 19 }, { w: 30 }, { w: 14 }, { w: 15 }, { w: 17, a: "r" }]
    : [{ w: 5, a: "r" }, { w: 22 }, { w: 33 }, { w: 22 }, { w: 18, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const [tgl, ls] of groupBy(rows, (r) => String(r.tgltrans))) {
    out.push({ cls: "grp", cells: [c(`Tanggal : ${tglBln(tgl)}`, N)] });
    out.push({ cls: "head", cells: jual ? ["No", "No. Transaksi", "Pelanggan", "Kasir", "Sales", "Jml. Transaksi"] : ["No", "No. Transaksi", "Supplier", "Kasir", "Jml. Transaksi"] });
    ls.forEach((r, i) => out.push({ cls: "row", buka: bukaNota(jual ? "mnLapPenjualanDetil" : "mnLapPembelianDetil", r), cells: jual
      ? [i + 1, r.notrans as string, r.namapelanggan as string, r.namakasir as string, r.namasales as string, sRp(r.totaltrans)]
      : [i + 1, r.notrans as string, r.namapemasok as string, r.namakasir as string, sRp(r.totaltrans)] }));
    out.push(tail(N, "Total per Hari :", [sRp(sum(ls, (r) => n(r.totaltrans)))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Transaksi :", [sRp(sum(rows, (r) => n(r.totaltrans)))], "tot"));
  return { cols, rows: out };
}

function perSupplier(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 25 }, { w: 20 }, { w: 30 }, { w: 20, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const { judul, ls } of groupKode(rows, "kodepemasok", "namapemasok")) {
    out.push({ cls: "grp", cells: [c(`Supplier : ${judul}`, N)] });
    out.push({ cls: "head", cells: ["No", "No. Transaksi", "Tanggal", "Kasir", "Jml. Transaksi"] });
    ls.forEach((r, i) => out.push({ cls: "row", buka: bukaNota("mnLapPembelianDetil", r), cells: [i + 1, r.notrans as string, sTgl(r.tgltrans), r.namakasir as string, sRp(r.totaltrans)] }));
    out.push(tail(N, "Total per Supplier :", [sRp(sum(ls, (r) => n(r.totaltrans)))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Transaksi :", [sRp(sum(rows, (r) => n(r.totaltrans)))], "tot"));
  return { cols, rows: out };
}

/* ---- Bulanan (jumlah per tanggal) dan laba rugi harian/bulanan ---- */
function bulanan(rows: Row[], field: string, lr: "harian" | "bulanan" | null, totalLabel: string, subLabel: string, tujuan?: string): Built {
  const cols: Col[] = [{ w: 6, a: "r" }, { w: 44 }, { w: 50, a: "r" }];
  const N = 3;
  const out: Def[] = [];
  const bulanan = lr === "bulanan";
  const grpKey = (r: Row) => String(r.tgltrans).slice(0, bulanan ? 4 : 7);
  for (const [g, ls] of groupBy(rows, grpKey)) {
    out.push({ cls: "grp", cells: [c(bulanan ? `Tahun : ${g}` : `${lr ? "Bulan" : "Bulan"} : ${bulanTahun(g + "-01")}`, N)] });
    out.push({ cls: "head", cells: ["No", "Tanggal", lr ? "Laba/Rugi" : "Jml. Transaksi"] });
    const per = groupBy(ls, (r) => String(r.tgltrans).slice(0, bulanan ? 7 : 10));
    per.forEach(([k, xs], i) => out.push({ cls: "row", buka: tujuan ? bukaTanggal(tujuan, k) : undefined, cells: [i + 1, bulanan ? bulanTahun(k) : sTgl(k, lr ? tglBln(k) : tglBlnPanjang(k)), sRp(sum(xs, (r) => n(r[field])))] }));
    out.push(tail(N, `${subLabel} :`, [sRp(sum(ls, (r) => n(r[field])))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, `${totalLabel} :`, [sRp(sum(rows, (r) => n(r[field])))], "tot"));
  return { cols, rows: out };
}

/* ---- Per barang ---- */
function perBarang(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 16 }, { w: 10 }, { w: 16 }, { w: 10 }, { w: 11, a: "r" }, { w: 6 }, { w: 12, a: "r" }, { w: 14, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const [kode, ls] of groupBy(rows, (r) => String(r.kodebarang))) {
    out.push({ cls: "grp", cells: [c(`Kode Barang : ${kode}    Barcode : ${ls[0].barcode ?? ""}    Nama Barang : ${ls[0].namabarang ?? ""}`, N)] });
    out.push({ cls: "head", cells: ["No", "No. Transaksi", "Tgl", "Pelanggan", "Sales", "Jml", "", "Harga", "Subtotal"] });
    ls.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.notrans as string, sTgl(r.tgltrans, tglPendek(r.tgltrans)), r.namapelanggan as string, r.namasales as string, sJml(r.jmljual), r.satuanjual as string, sRp(r.hrgterjual), sRp(r.subtotal)] }));
    out.push(tail(N, "Total per Barang :", [sRp(sum(ls, (r) => n(r.subtotal)))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Penjualan :", [sRp(sum(rows, (r) => n(r.subtotal)))], "tot"));
  return { cols, rows: out };
}

/* ---- Piutang / hutang ---- */
function utang(rows: Row[], piutang: boolean): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 22 }, { w: 15 }, { w: 19, a: "r" }, { w: 19, a: "r" }, { w: 20, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const { judul, ls } of groupKode(rows, "kodekontak", "nama")) {
    out.push({ cls: "grp", cells: [c(`${piutang ? "Pelanggan" : "Supplier"} : ${judul}`, N)] });
    out.push({ cls: "head", cells: ["No", "No. Transaksi", "Jatuh Tempo", piutang ? "Jml. Piutang" : "Jml. Hutang", "Jml. Terbayar", "Kekurangan"] });
    ls.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.noreftrans as string, sTgl(r.jthtempo), sRp(r.jmlpiutang), sRp(r.jmlterbayar), sRp(r.kekurangan)] }));
    out.push({ cls: "sub", cells: [c(`Total per ${piutang ? "Pelanggan" : "Supplier"} :`, 3, "r"), sRp(sum(ls, (r) => n(r.jmlpiutang))), sRp(sum(ls, (r) => n(r.jmlterbayar))), sRp(sum(ls, (r) => n(r.kekurangan)))] });
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push({ cls: "tot", cells: [c(`Total ${piutang ? "Piutang" : "Hutang"} :`, 3, "r"), sRp(sum(rows, (r) => n(r.jmlpiutang))), sRp(sum(rows, (r) => n(r.jmlterbayar))), sRp(sum(rows, (r) => n(r.kekurangan)))] });
  return { cols, rows: out };
}

/* ---- Kas ---- */
function kas(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 14 }, { w: 10 }, { w: 15 }, { w: 22 }, { w: 11, a: "r" }, { w: 11, a: "r" }, { w: 12, a: "r" }];
  const N = cols.length;
  const out: Def[] = [{ cls: "head", cells: ["No", "No. Kas", "Tgl.", "No. Ref", "Keterangan", "Masuk", "Keluar", "Saldo Akhir"] }];
  rows.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.nokas as string, sTgl(r.tglkas, tglPendek(r.tglkas)), (r.noreftrans as string) ?? "", (r.keterangan as string) ?? "", sRp(r.masuk), sRp(r.keluar), sRp(r.saldo)] }));
  const masuk = sum(rows, (r) => n(r.masuk));
  const keluar = sum(rows, (r) => n(r.keluar));
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Masuk :", [sRp(masuk)], "sub"));
  out.push(tail(N, "Total Keluar :", [sRp(keluar)], "sub2"));
  out.push(tail(N, "Kas Per Periode :", [sRp(masuk - keluar)], "tot"));
  return { cols, rows: out };
}

/* ---- Stok ---- */
export interface StokCtx { kelompok: Map<string, string>; kategori: Map<string, string> }

function stok(rows: Row[], ctx: StokCtx, detil: boolean): Built {
  const cols: Col[] = detil
    ? [{ w: 3, a: "r" }, { w: 7 }, { w: 9 }, { w: 16 }, { w: 5 }, { w: 5, a: "r" }, { w: 5, a: "r" }, { w: 5, a: "r" }, { w: 5, a: "r" }, { w: 6, a: "r" }, { w: 7, a: "r" }, { w: 4, a: "r" }, { w: 6, a: "r" }, { w: 7, a: "r" }, { w: 8, a: "r" }, { w: 8, a: "r" }]
    : [{ w: 5, a: "r" }, { w: 15 }, { w: 31 }, { w: 9 }, { w: 8, a: "r" }, { w: 8, a: "r" }, { w: 8, a: "r" }, { w: 8, a: "r" }, { w: 8, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  const nilaiBeli = (r: Row) => n(r.stokakhir) * n(r.hrgbeli);
  const nilaiJual = (r: Row) => n(r.stokakhir) * n(r.hrgjual);
  const totals = (ls: Row[]) => [sJml(sum(ls, (r) => n(r.stokakhir))), sRp(sum(ls, nilaiBeli)), sRp(sum(ls, nilaiJual))];
  for (const [kel, lk] of groupBy(rows, (r) => String(r.kodekelompok ?? ""))) {
    out.push({ cls: "grp", cells: [c(`Kelompok : ${ctx.kelompok.get(kel) ?? ""}${kel ? ` (${kel})` : ""}`, N)] });
    for (const [kat, ls] of groupBy(lk, (r) => String(r.kodekategori ?? ""))) {
      out.push({ cls: "grp", cells: [c(`Kategori : ${ctx.kategori.get(kat) ?? ""}${kat ? ` (${kat})` : ""}`, N)] });
      out.push({ cls: "head", cells: detil
        ? ["No", "Kode", "Barcode", "Nama Barang", "Satuan", "Awal", "Masuk", "Keluar", "Opname", "Akhir", "Hrg. Beli", "Margin", "Margin Nilai", "Hrg. Jual", "Nilai Beli", "Nilai Jual"]
        : ["No", "Kode", "Nama Barang", "Satuan", "Awal", "Masuk", "Keluar", "Opname", "Akhir"] });
      ls.forEach((r, i) => {
        const hb = n(r.hrgbeli), hj = n(r.hrgjual);
        out.push({ cls: "row", cells: detil
          ? [i + 1, r.kodebarang as string, (r.barcode as string) ?? "", r.namabarang as string, r.kodesatuan as string, sJml(r.stokawal), sJml(r.stokmasuk), sJml(r.stokkeluar), sJml(r.stokopname), sJml(r.stokakhir),
            sRp(hb), r.marginpersen != null ? sJml(r.marginpersen) : hb ? sJml(((hj - hb) / hb) * 100) : sJml(0), sRp(r.marginnilai ?? hj - hb), sRp(hj), sRp(nilaiBeli(r)), sRp(nilaiJual(r))]
          : [i + 1, r.kodebarang as string, r.namabarang as string, r.kodesatuan as string, sJml(r.stokawal), sJml(r.stokmasuk), sJml(r.stokkeluar), sJml(r.stokopname), sJml(r.stokakhir)] });
      });
      if (detil) out.push({ cls: "sub", cells: [c("Total per Kategori :", 9, "r"), ...totals(ls).slice(0, 1), c("", 4), ...totals(ls).slice(1)] });
    }
    if (detil) out.push({ cls: "sub2", cells: [c("Total per Kelompok :", 9, "r"), ...totals(lk).slice(0, 1), c("", 4), ...totals(lk).slice(1)] });
  }
  if (detil) {
    out.push({ cls: "spasi", cells: [c("", N)] });
    out.push({ cls: "tot", cells: [c("Grand Total :", 9, "r"), ...totals(rows).slice(0, 1), c("", 4), ...totals(rows).slice(1)] });
  }
  return { cols, rows: out, wide: detil };
}

function batasStok(rows: Row[], max: boolean): Built {
  const cols: Col[] = [{ w: 6, a: "r" }, { w: 18 }, { w: 40 }, { w: 10 }, { w: 12, a: "r" }, { w: 14, a: "r" }];
  const out: Def[] = [{ cls: "head", cells: ["No", "Kode", "Nama Barang", "Satuan", "Jml. Stok", max ? "Maksimum" : "Minimal"] }];
  rows.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.kodebarang as string, r.namabarang as string, r.kodesatuan as string, sJml(r.stokakhir), sJml(max ? r.stokmax : r.stokmin)] }));
  return { cols, rows: out };
}

/* ---- Order dan retur (per nota, tanpa rincian pembayaran) ---- */
function orderRetur(rows: Row[], kind: "order_jual" | "order_beli" | "retur_jual" | "retur_beli"): Built {
  const jual = kind === "order_jual" || kind === "retur_jual";
  const order = kind.startsWith("order");
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 12 }, { w: 31 }, { w: 9 }, { w: 9, a: "r" }, { w: 16, a: "r" }, { w: 18, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const [no, ls] of groupBy(rows, (r) => String(r.notrans))) {
    const h = ls[0];
    out.push({ cls: "spasi", cells: [c("", N)] });
    out.push(infoRow("No. Transaksi", no, "Kasir", h.namakasir as string, N, 4));
    out.push(infoRow("Tanggal", tglBln(h.tgllap), jual ? "Pelanggan" : "Supplier", (jual ? h.namapelanggan : h.namapemasok) as string, N, 4));
    out.push(infoRow(jual && order ? "Sales" : "Catatan", jual && order ? (h.namasales as string) : (h.catatan as string), order ? "Status" : "", order ? (n(h.status) === 1 ? "Sudah diambil" : "Belum diambil") : "", N, 4));
    if (jual && order) out.push(infoRow("Catatan", h.catatan as string, "", "", N, 4));
    out.push({ cls: "head", cells: ["No", "Kode", "Nama Barang", "Satuan", "Jml", "Harga", "Subtotal"] });
    ls.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.kodebarang as string, r.namabarang as string, r.satuanjual as string, sJml(r.jmljual), sRp(r.hrgterjual), sRp(r.subtotal)] }));
    out.push(tail(N, "Total :", [sRp(sum(ls, (r) => n(r.subtotal)))]));
    if (jual && order) out.push(tail(N, "Uang Muka :", [sRp(h.jmlbayar)], "sub2"));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, order ? "Total Order :" : "Total Retur :", [sRp(sum(rows, (r) => n(r.subtotal)))], "tot"));
  return { cols, rows: out };
}

/* ---- Penjualan per sales ---- */
function perSales(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 19 }, { w: 15 }, { w: 30 }, { w: 14 }, { w: 17, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const { judul, ls } of groupKode(rows, "kodesales", "namasales")) {
    out.push({ cls: "grp", cells: [c(`Sales : ${judul}`, N)] });
    out.push({ cls: "head", cells: ["No", "No. Transaksi", "Tanggal", "Pelanggan", "Kasir", "Jml. Transaksi"] });
    ls.forEach((r, i) => out.push({ cls: "row", buka: bukaNota("mnLapPenjualanDetil", r), cells: [i + 1, r.notrans as string, sTgl(r.tgltrans), r.namapelanggan as string, r.namakasir as string, sRp(r.totaltrans)] }));
    out.push(tail(N, "Total per Sales :", [sRp(sum(ls, (r) => n(r.totaltrans)))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Transaksi :", [sRp(sum(rows, (r) => n(r.totaltrans)))], "tot"));
  return { cols, rows: out };
}

/* ---- Pelunasan piutang / hutang ---- */
function pelunasan(rows: Row[], piutang: boolean): Built {
  const cols: Col[] = [{ w: 6, a: "r" }, { w: 22 }, { w: 40 }, { w: 32, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const [no, ls] of groupBy(rows, (r) => String(r.nopiutang))) {
    const h = ls[0];
    out.push({ cls: "spasi", cells: [c("", N)] });
    out.push({ cls: "info", cells: [c(<>No. Transaksi : {h.noreftrans as string}</>, 2), c(<>{piutang ? "Pelanggan" : "Supplier"} : {(piutang ? h.namapelanggan : h.namapemasok) as string}</>, 2)] });
    out.push({ cls: "info", cells: [c(<>{piutang ? "Jml. Piutang" : "Jml. Hutang"} : {rp(h.jmlpiutang)}</>, 2), c(<>Jml. Terbayar : {rp(h.jmlterbayar)}   Kekurangan : {rp(h.kekurangan)}</>, 2)] });
    out.push({ cls: "head", cells: ["No", "Tgl. Bayar", "Nama Petugas", "Jml. Bayar"] });
    ls.filter((r) => r.tglbayar).forEach((r, i) => out.push({ cls: "row", cells: [i + 1, sTgl(r.tglbayar), r.namakaryawan as string, sRp(r.jmlbayar)] }));
    out.push(tail(N, `Total ${no} :`, [sRp(sum(ls, (r) => n(r.jmlbayar)))]));
  }
  out.push({ cls: "spasi", cells: [c("", N)] });
  out.push(tail(N, "Total Pembayaran :", [sRp(sum(rows, (r) => n(r.jmlbayar)))], "tot"));
  return { cols, rows: out };
}

/* ---- Barang terlaris dan omset tertinggi ---- */
function peringkat(rows: Row[], omset: boolean): Built {
  const cols: Col[] = [{ w: 6, a: "r" }, { w: 20 }, { w: 40 }, { w: 12 }, { w: 22, a: "r" }];
  const N = cols.length;
  const out: Def[] = [{ cls: "head", cells: ["No", "Kode", "Nama Barang", "Satuan", omset ? "Total Penjualan" : "Jumlah Terjual"] }];
  rows.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.kodebarang as string, r.namabarang as string, r.kodesatuan as string, sJml(omset ? r.jmlomset : r.jmltotal)] }));
  if (omset) {
    out.push({ cls: "spasi", cells: [c("", N)] });
    out.push({ cls: "tot", cells: [c("Total :", 4, "r"), sRp(sum(rows, (r) => n(r.jmlomset)))] });
  }
  return { cols, rows: out };
}

/* ---- Stok opname ---- */
function opname(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 16 }, { w: 39 }, { w: 10 }, { w: 10, a: "r" }, { w: 10, a: "r" }, { w: 10, a: "r" }];
  const N = cols.length;
  const out: Def[] = [];
  for (const [no, ls] of groupBy(rows, (r) => String(r.notrans))) {
    const h = ls[0];
    out.push({ cls: "spasi", cells: [c("", N)] });
    out.push(infoRow("No. Transaksi", no, "Petugas", h.namakasir as string, N, 4));
    out.push(infoRow("Tanggal", tglBln(h.tgllap), "Catatan", (h.catatan as string) ?? "", N, 4));
    out.push({ cls: "head", cells: ["No", "Kode", "Nama Barang", "Satuan", "Jml. Asli", "Jml. Opname", "Stok Akhir"] });
    ls.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, r.kodebarang as string, r.namabarang as string, r.kodesatuan as string, sJml(r.stokasal), sJml(r.selisih), sJml(n(r.stokasal) + n(r.selisih))] }));
  }
  return { cols, rows: out };
}

/* ---- Laba Rugi Komparatif (ARLabaRugiKomperatif) ---- */
const rpKurung = (x: number) => (x < 0 ? `(${rp(-x)})` : rp(x));

function komparatif(rows: Row[]): Built {
  const cols: Col[] = [{ w: 46 }, { w: 18, a: "r" }, { w: 18, a: "r" }, { w: 18, a: "r" }];
  const N = cols.length;
  const out: Def[] = [{ cls: "head", cells: ["", "Periode Bulan Lalu", "Mutasi Bulan Ini", "Periode Bulan Ini"] }];
  // Tiap kategori kas menjadi satu angka per kolom: masuk dikurangi keluar.
  const ambil = (kat: string): [number, number, number] => {
    const r = rows.find((x) => String(x.kategori).toLowerCase() === kat);
    return r ? [n(r.lalu_masuk) - n(r.lalu_keluar), n(r.mutasi_masuk) - n(r.mutasi_keluar), n(r.semua_masuk) - n(r.semua_keluar)] : [0, 0, 0];
  };
  const plus = (...xs: [number, number, number][]): [number, number, number] => [0, 1, 2].map((i) => xs.reduce((s, x) => s + x[i], 0)) as [number, number, number];
  const baris = (cls: string, label: string, v?: [number, number, number]) => out.push({ cls, cells: [label, ...(v ? v.map((x) => angka(x, rpKurung(x), "kurung")) : ["", "", ""])] });
  const jual = ambil("penjualan barang dagang"), returJual = ambil("retur penjualan");
  const hpp = ambil("harga pokok penjualan"), returBeli = ambil("retur pembelian");
  const biaya = ambil("biaya operasional"), gaji = ambil("biaya gaji, upah, dll"), luar = ambil("pendapatan diluar usaha");
  const bersih = plus(jual, returJual), kotor = plus(bersih, hpp, returBeli), usaha = plus(kotor, biaya, gaji), pajak = plus(usaha, luar);
  baris("grp", "PENDAPATAN");
  baris("row", "PENDAPATAN OPERASIONAL");
  baris("row", "   Penjualan Barang Dagang", jual);
  baris("row", "   Retur Penjualan", returJual);
  baris("sub", "PENDAPATAN BERSIH", bersih);
  baris("grp", "HARGA POKOK PENJUALAN");
  baris("row", "   Harga Pokok Penjualan", hpp);
  baris("row", "   Retur Pembelian", returBeli);
  baris("sub", "LABA KOTOR", kotor);
  baris("grp", "BIAYA UMUM DAN ADMINISTRASI");
  baris("row", "   Biaya Operasional", biaya);
  baris("row", "   Biaya Gaji, Upah dan Lain-Lain", gaji);
  baris("sub", "LABA BERSIH DARI BIAYA OPERASIONAL", usaha);
  baris("grp", "PENDAPATAN NON OPERASIONAL");
  baris("row", "   Pendapatan Diluar Usaha", luar);
  baris("tot", "LABA BERSIH SEBELUM PAJAK", pajak);
  void N;
  return { cols, rows: out };
}

/* ---- Nota yang dibatalkan lewat tombol Batalkan Nota ---- */
function notaBatal(rows: Row[]): Built {
  const cols: Col[] = [{ w: 5, a: "r" }, { w: 17 }, { w: 15 }, { w: 45 }, { w: 18 }];
  const out: Def[] = [{ cls: "head", cells: ["No", "Dibatalkan", "No. Transaksi", "Keterangan", "Oleh"] }];
  rows.forEach((r, i) => out.push({ cls: "row", cells: [i + 1, `${tglID(r.tgl)} ${String(r.jam ?? "").slice(0, 5)}`, r.notrans as string, r.keterangan as string, r.namakaryawan as string] }));
  return { cols, rows: out };
}

export function build(kind: Kind, rows: Row[], ctx: StokCtx): Built {
  switch (kind) {
    case "jual_detil": return perNota(rows, "jual");
    case "beli_detil": return perNota(rows, "beli");
    case "lr_trans": return perNota(rows, "lr");
    case "jual_harian": return harian(rows, true);
    case "beli_harian": return harian(rows, false);
    case "beli_supplier": return perSupplier(rows);
    case "jual_bulanan": return bulanan(rows, "totaltrans", null, "Total Transaksi", "Total per Bulan", "mnLapPenjualanHarian");
    case "beli_bulanan": return bulanan(rows, "totaltrans", null, "Total Transaksi", "Total per Bulan", "mnLapPembelianHarian");
    case "lr_harian": return bulanan(rows, "laba", "harian", "Total Laba/Rugi", "Laba/Rugi per Bulan", "mnLapLRPerTrans");
    case "lr_bulanan": return bulanan(rows, "laba", "bulanan", "Total Laba/Rugi", "Laba/Rugi per Tahun", "mnLapLRHarian");
    case "jual_barang": return perBarang(rows);
    case "piutang": return utang(rows, true);
    case "hutang": return utang(rows, false);
    case "kas": return kas(rows);
    case "lr_komparatif": return komparatif(rows);
    case "stok": return stok(rows, ctx, false);
    case "stok_detil": return stok(rows, ctx, true);
    case "stok_max": return batasStok(rows, true);
    case "stok_min": return batasStok(rows, false);
    case "order_jual": case "order_beli": case "retur_jual": case "retur_beli": return orderRetur(rows, kind);
    case "jual_sales": return perSales(rows);
    case "pelunasan_piutang": return pelunasan(rows, true);
    case "pelunasan_hutang": return pelunasan(rows, false);
    case "terlaris": return peringkat(rows, false);
    case "omset": return peringkat(rows, true);
    case "opname": return opname(rows);
    case "nota_batal": return notaBatal(rows);
  }
}

/** Baris yang tidak boleh jadi baris terakhir di sebuah halaman (harus ikut baris sesudahnya). */
const IKUT_BERIKUT = new Set(["info", "head", "grp", "spasi"]);
const PX_MM = 96 / 25.4;
/** Ruang untuk nomor halaman di bawah isi. */
const TINGGI_FOOTER = 22;

interface Halaman { baris: number[]; ulang?: number }

/** Baris judul kolom terakhir sebelum baris `awal` dalam kelompok yang sama; diulang di awal halaman lanjutan. */
function judulKolom(rows: Def[], awal: number): number | undefined {
  // Hanya lanjutan tabel yang memakai judul kolom lama; blok baru (info, spasi, judul sendiri) tidak.
  if (!["row", "sub", "sub2"].includes(rows[awal]?.cls)) return undefined;
  for (let i = awal - 1; i >= 0; i--) {
    const k = rows[i].cls;
    if (k === "head") return i;
    if (k === "info" || k === "tot") return undefined;
  }
  return undefined;
}

/** Bagi baris ke halaman menurut tinggi tiap baris (px) dan ruang yang tersedia. */
export function bagiHalaman(rows: Def[], tinggi: number[], ruang: number): Halaman[] {
  if (rows.length === 0) return [{ baris: [] }];
  const hasil: Halaman[] = [];
  let cur: number[] = [];
  let ulang: number | undefined;
  let pakai = 0;
  const mulai = (awal: number[], pertama: number) => {
    cur = awal;
    ulang = judulKolom(rows, pertama);
    pakai = (ulang !== undefined ? tinggi[ulang] : 0) + awal.reduce((s, i) => s + tinggi[i], 0);
  };
  for (let i = 0; i < rows.length; i++) {
    if (cur.length && pakai + tinggi[i] > ruang) {
      let potong = cur.length;
      while (potong > 1 && IKUT_BERIKUT.has(rows[cur[potong - 1]].cls)) potong--;
      hasil.push({ baris: cur.slice(0, potong), ulang });
      const sisa = cur.slice(potong);
      mulai(sisa, sisa.length ? sisa[0] : i);
    }
    if (cur.length === 0) mulai([], i);
    cur.push(i);
    pakai += tinggi[i];
  }
  if (cur.length) hasil.push({ baris: cur, ulang });
  return hasil;
}

function Sel(props: { r: Def; cols: Col[] }) {
  let at = 0;
  return (
    <>
      {props.r.cells.map((cell, j) => {
        const al = rata(cell, props.cols[at]);
        at += isC(cell) ? cell.span ?? 1 : 1;
        return <td key={j} colSpan={isC(cell) ? cell.span : undefined} className={al === "r" ? "r" : al === "c" ? "c" : ""}>{isC(cell) ? cell.v : cell}</td>;
      })}
    </>
  );
}
const Kolom = (props: { cols: Col[] }) => <colgroup>{props.cols.map((k, i) => <col key={i} style={{ width: `${k.w}%` }} />)}</colgroup>;

function Tabel(props: { built: Built; baris: number[]; ulang?: number }) {
  const { built } = props;
  const urut = props.ulang !== undefined ? [props.ulang, ...props.baris] : props.baris;
  return (
    <table className="lap-t">
      <Kolom cols={built.cols} />
      <tbody>{urut.map((idx, n) => <tr key={`${idx}-${n}`} className={built.rows[idx].cls}><Sel r={built.rows[idx]} cols={built.cols} /></tr>)}</tbody>
    </table>
  );
}

/** Jarak dari tepi layar (px) yang sudah digambar lebih dulu, supaya gulungan biasa tidak pernah memperlihatkan bagian kosong. */
const JARAK_GAMBAR = 1200;

/**
 * Nomor elemen `[data-potong]` yang ada di dekat layar. Laporan setahun bisa berisi puluhan ribu baris;
 * kalau semuanya digambar sekaligus, layarnya macet. Yang jauh cukup diganti ruang kosong setinggi isinya.
 */
function useDekat(wadah: RefObject<HTMLElement | null>, jumlah: number, saatKeluar?: (i: number, tinggi: number) => void): Set<number> {
  const [dekat, setDekat] = useState<Set<number>>(() => new Set([0]));
  const keluar = useRef(saatKeluar);
  keluar.current = saatKeluar;
  useEffect(() => {
    const el = wadah.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      const ubah = es.map((e) => ({ i: Number((e.target as HTMLElement).dataset.potong), ada: e.isIntersecting, tinggi: e.boundingClientRect.height }));
      ubah.forEach((u) => { if (!u.ada) keluar.current?.(u.i, u.tinggi); });
      setDekat((lama) => {
        if (ubah.every((u) => lama.has(u.i) === u.ada)) return lama;
        const baru = new Set(lama);
        ubah.forEach((u) => (u.ada ? baru.add(u.i) : baru.delete(u.i)));
        return baru;
      });
    }, { root: el.closest(".lap-scroll"), rootMargin: `${JARAK_GAMBAR}px 0px` });
    el.querySelectorAll("[data-potong]").forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, [wadah, jumlah]);
  return dekat;
}

/** Baris per potongan tabel di layar. */
const ISI_POTONG = 100;
/** Perkiraan tinggi satu baris sebelum potongannya pernah digambar. */
const TINGGI_BARIS = 31;

interface AksiBaris { bolehBuka: (b: Buka) => boolean; onBuka: (b: Buka) => void; onPilih: (i: number) => void; onGeser: (dari: number, arah: 1 | -1) => void }

/** Satu potongan tabel di layar. Dibungkus `memo` supaya menggulir atau memilih baris tidak menggambar ulang potongan lain. */
const Potongan = memo(function Potongan(props: { built: Built; no: number; gambar: boolean; tinggi: number; pilih: number | null; aksi: RefObject<AksiBaris> }) {
  const { built, no, aksi } = props;
  const awal = no * ISI_POTONG;
  if (!props.gambar) {
    return <tbody data-potong={no} aria-hidden="true"><tr className="lap-ganjal"><td colSpan={built.cols.length} style={{ height: props.tinggi, padding: 0, border: 0 }} /></tr></tbody>;
  }
  return (
    <tbody data-potong={no}>
      {built.rows.slice(awal, awal + ISI_POTONG).map((r, i) => {
        const idx = awal + i;
        const bisa = r.buka && aksi.current.bolehBuka(r.buka) ? r.buka : undefined;
        return (
          <tr
            key={idx}
            className={r.cls}
            data-baris={idx}
            data-buka={bisa ? "1" : undefined}
            aria-selected={bisa ? props.pilih === idx : undefined}
            tabIndex={bisa ? 0 : undefined}
            title={bisa ? "Klik dua kali untuk melihat rinciannya" : undefined}
            onClick={bisa ? () => aksi.current.onPilih(idx) : undefined}
            onFocus={bisa ? () => aksi.current.onPilih(idx) : undefined}
            onDoubleClick={bisa ? () => aksi.current.onBuka(bisa) : undefined}
            onKeyDown={bisa ? (e) => {
              if (e.key === "Enter") { e.preventDefault(); aksi.current.onBuka(bisa); }
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); aksi.current.onGeser(idx, e.key === "ArrowDown" ? 1 : -1); }
            } : undefined}
          >
            <Sel r={r} cols={built.cols} />
          </tr>
        );
      })}
    </tbody>
  );
});

/**
 * Isi laporan di layar: baris dan kolom sama dengan kertas cetak, tetapi digambar sebagai tabel aplikasi.
 * Baris yang bisa ditelusuri (`buka`) dibuka dengan klik dua kali atau Enter. Hanya potongan di dekat layar yang digambar.
 */
export function TabelLayar(props: { built: Built; kosong: boolean; bolehBuka: (b: Buka) => boolean; onBuka: (b: Buka) => void }) {
  const { built } = props;
  const [pilih, setPilih] = useState<number | null>(null);
  const tabel = useRef<HTMLTableElement>(null);
  const tinggi = useRef(new Map<number, number>());
  const tuju = useRef<number | null>(null);
  const jumlah = Math.ceil(built.rows.length / ISI_POTONG);
  const dekat = useDekat(tabel, jumlah, (i, t) => { if (digambar.current.has(i)) tinggi.current.set(i, t); });
  // Potongan berisi baris terpilih tetap digambar, supaya panah dan Enter tetap jalan setelah tabelnya digulir jauh.
  const potongPilih = pilih === null ? -1 : Math.floor(pilih / ISI_POTONG);
  const digambar = useRef(new Set<number>());
  const tinggiDari = (i: number) => tinggi.current.get(i) ?? Math.min(ISI_POTONG, built.rows.length - i * ISI_POTONG) * TINGGI_BARIS;

  // Potongan di atas layar yang tinggi aslinya berbeda dari perkiraan tidak boleh menggeser baris yang sedang dibaca.
  useLayoutEffect(() => {
    const el = tabel.current;
    const gulir = el?.closest<HTMLElement>(".lap-scroll");
    let geser = 0;
    el?.querySelectorAll<HTMLElement>("tbody[data-potong]").forEach((x) => {
      const i = Number(x.dataset.potong);
      const ada = !x.querySelector(".lap-ganjal");
      if (ada && !digambar.current.has(i)) {
        const kotak = x.getBoundingClientRect();
        const kira = tinggiDari(i);
        tinggi.current.set(i, kotak.height);
        if (gulir && kotak.top + kira <= gulir.getBoundingClientRect().top + 1) geser += kotak.height - kira;
        digambar.current.add(i);
      } else if (!ada) digambar.current.delete(i);
    });
    if (gulir && Math.abs(geser) > 0.5) gulir.scrollTop += geser;
  }, [dekat, potongPilih, built]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (tuju.current === null) return;
    tabel.current?.querySelector<HTMLElement>(`tr[data-baris="${tuju.current}"]`)?.focus();
    tuju.current = null;
  }, [pilih]);

  const aksi = useRef<AksiBaris>(null as unknown as AksiBaris);
  aksi.current = {
    bolehBuka: props.bolehBuka,
    onBuka: props.onBuka,
    onPilih: setPilih,
    onGeser: (dari, arah) => {
      for (let i = dari + arah; i >= 0 && i < built.rows.length; i += arah) {
        const b = built.rows[i].buka;
        if (b && props.bolehBuka(b)) { tuju.current = i; setPilih(i); return; }
      }
    },
  };

  if (props.kosong) {
    return <div className="lap-layar-kosong">Tidak ada data untuk pilihan ini. Coba ubah tanggal atau filter.</div>;
  }
  return (
    <table ref={tabel} className="lap-layar" data-slot="lap-layar" aria-rowcount={built.rows.length}>
      <Kolom cols={built.cols} />
      {Array.from({ length: jumlah }, (_, i) => (
        <Potongan key={i} built={built} no={i} gambar={dekat.has(i) || i === potongPilih} tinggi={tinggiDari(i)} pilih={i === potongPilih ? pilih : null} aksi={aksi} />
      ))}
    </table>
  );
}

/* ---- Ringkasan angka di atas tabel (rumus sama dengan baris total laporan) ---- */
export interface Angka { label: string; nilai: string }
export interface Ringkasan { lain: Angka[]; utama: Angka }

const jmlBeda = (rows: Row[], k: string) => new Set(rows.map((r) => String(r[k] ?? ""))).size;
const uang = (x: number) => `Rp ${rp(x)}`;
/** Jumlah totaltrans tiap nota sekali saja (baris detil berisi satu baris per barang). */
const totalNota = (rows: Row[]) => sum(groupBy(rows, (r) => String(r.notrans)).map(([, ls]) => ls[0]), (r) => n(r.totaltrans));

export function ringkasan(kind: Kind, rows: Row[]): Ringkasan | null {
  const nota = { label: "Jumlah Nota", nilai: rp(jmlBeda(rows, "notrans")) };
  switch (kind) {
    case "jual_detil": case "beli_detil":
      return { lain: [nota], utama: { label: kind === "jual_detil" ? "Total Penjualan" : "Total Pembelian", nilai: uang(totalNota(rows)) } };
    case "jual_harian": case "jual_bulanan": case "jual_sales": case "beli_harian": case "beli_bulanan": case "beli_supplier": {
      const total = sum(rows, (r) => n(r.totaltrans));
      const jml = jmlBeda(rows, "notrans");
      return {
        lain: [nota, { label: "Rata-rata per Nota", nilai: uang(jml ? Math.round(total / jml) : 0) }],
        utama: { label: kind.startsWith("jual") ? "Total Penjualan" : "Total Pembelian", nilai: uang(total) },
      };
    }
    case "lr_trans":
      return { lain: [nota], utama: { label: "Total Laba/Rugi", nilai: uang(sum(rows, (r) => n(r.keuntungansubtotal))) } };
    case "lr_harian": case "lr_bulanan":
      return { lain: [nota], utama: { label: "Total Laba/Rugi", nilai: uang(sum(rows, (r) => n(r.laba))) } };
    case "jual_barang":
      return { lain: [{ label: "Jumlah Barang", nilai: rp(jmlBeda(rows, "kodebarang")) }, nota], utama: { label: "Total Penjualan", nilai: uang(sum(rows, (r) => n(r.subtotal))) } };
    case "piutang": case "hutang": {
      const p = kind === "piutang";
      return {
        lain: [{ label: p ? "Jml. Piutang" : "Jml. Hutang", nilai: uang(sum(rows, (r) => n(r.jmlpiutang))) }, { label: "Jml. Terbayar", nilai: uang(sum(rows, (r) => n(r.jmlterbayar))) }],
        utama: { label: p ? "Sisa Piutang" : "Sisa Hutang", nilai: uang(sum(rows, (r) => n(r.kekurangan))) },
      };
    }
    case "pelunasan_piutang": case "pelunasan_hutang":
      return { lain: [{ label: "Jumlah Nota", nilai: rp(jmlBeda(rows, "nopiutang")) }], utama: { label: "Total Pembayaran", nilai: uang(sum(rows, (r) => n(r.jmlbayar))) } };
    case "order_jual": case "order_beli": case "retur_jual": case "retur_beli":
      return { lain: [nota], utama: { label: kind.startsWith("order") ? "Total Order" : "Total Retur", nilai: uang(sum(rows, (r) => n(r.subtotal))) } };
    case "stok":
      return { lain: [{ label: "Total Stok", nilai: qty(sum(rows, (r) => n(r.stokakhir))) }], utama: { label: "Jumlah Barang", nilai: rp(rows.length) } };
    case "stok_detil":
      return {
        lain: [{ label: "Jumlah Barang", nilai: rp(rows.length) }, { label: "Nilai Beli", nilai: uang(sum(rows, (r) => n(r.stokakhir) * n(r.hrgbeli))) }],
        utama: { label: "Nilai Jual", nilai: uang(sum(rows, (r) => n(r.stokakhir) * n(r.hrgjual))) },
      };
    case "nota_batal":
      return { lain: [], utama: { label: "Jumlah Nota", nilai: rp(rows.length) } };
    case "stok_max": case "stok_min":
      return { lain: [], utama: { label: "Jumlah Barang", nilai: rp(rows.length) } };
    case "terlaris":
      return { lain: [{ label: "Jumlah Terjual", nilai: qty(sum(rows, (r) => n(r.jmltotal))) }], utama: { label: "Jumlah Barang", nilai: rp(rows.length) } };
    case "omset":
      return { lain: [{ label: "Jumlah Barang", nilai: rp(rows.length) }], utama: { label: "Total Penjualan", nilai: uang(sum(rows, (r) => n(r.jmlomset))) } };
    case "opname":
      return { lain: [{ label: "Jumlah Barang", nilai: rp(rows.length) }], utama: { label: "Jumlah Nota", nilai: rp(jmlBeda(rows, "notrans")) } };
    default:
      return null;
  }
}

/** Baris yang diukur sekali jalan. Diukur bertahap supaya layar tidak macet di laporan yang panjang. */
const ISI_UKUR = 1500;
/** Logo yang gagal dibaca tidak pernah termuat; jangan menunggunya selamanya. */
const TUNGGU_LOGO = 3000;

/**
 * Kertas laporan: kop toko, judul, periode, isi, dan nomor halaman. Isi dibagi ke halaman seukuran kertas
 * (A4, tegak atau mendatar sesuai laporan). Kop dan judul kolom diulang di tiap halaman.
 *
 * Di layar hanya halaman di dekat layar yang diisi. Saat mencetak (`semua`) seluruh halaman diisi.
 * `onSiap` dipanggil setelah halaman dibagi, seluruh halaman terisi, dan logo (kalau ada) sudah termuat dan ikut diukur.
 * Cetak menunggu ini, supaya hasilnya lengkap dan sama dengan Pratinjau Cetak.
 */
export function Kertas(props: { kind: Kind; title: string; periode: string; setting: Row; built: Built; kosong: boolean; semua: boolean; onUbahFilter?: () => void; onSiap?: () => void }) {
  const { setting: s, built, kind } = props;
  const k = kertasLaporan(kind);
  const lebarIsi = k.lebar - 2 * k.margin;
  const tinggiIsi = (k.tinggi - 2 * k.margin) * PX_MM;
  // Kop seperti aslinya (FUN_0069f0d0): "alamat, kota - provinsi", "Tlp/Fax : ... , Kode Pos ...", "Website : ... Email ...".
  const baris2 = [s.tlp || s.fax ? `Tlp/Fax : ${s.tlp ?? ""} / ${s.fax ?? ""}` : "", s.kodepos ? `Kode Pos ${s.kodepos}` : ""].filter(Boolean).join(", ");
  const baris3 = [s.website ? `Website : ${s.website}` : "", s.email ? `Email ${s.email}` : ""].filter(Boolean).join("  ");
  const alamat = [[[s.alamat, s.kota].filter(Boolean).join(", "), s.provinsi].filter(Boolean).join(" - "), baris2, baris3].filter(Boolean).join("\n");
  const logoSrc = usePratinjau(getLocal("logo"));
  const [logoSiap, setLogoSiap] = useState(0);
  const [logoLewat, setLogoLewat] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);
  const ukur = useRef<HTMLDivElement>(null);
  const [tinggiKop, setTinggiKop] = useState<number | null>(null);
  const [ukuran, setUkuran] = useState<{ built: Built; tinggi: number[] }>({ built, tinggi: [] });
  const tinggi = ukuran.built === built ? ukuran.tinggi : [];
  const selesai = props.kosong || tinggi.length >= built.rows.length;

  // Ukur tinggi tiap baris pada lebar yang sama dengan kertas. Tabel ukurnya dilepas begitu selesai.
  useLayoutEffect(() => {
    if (selesai) return;
    const hs = Array.from(ukur.current?.querySelectorAll<HTMLElement>("tr") ?? []).map((t) => t.getBoundingClientRect().height);
    const lanjut = () => setUkuran({ built, tinggi: [...tinggi, ...hs] });
    if (built.rows.length <= ISI_UKUR) { lanjut(); return; }
    const t = window.setTimeout(lanjut);
    return () => window.clearTimeout(t);
  }, [built, tinggi.length, selesai]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    setTinggiKop(ukur.current?.querySelector<HTMLElement>(".lap-kop")?.getBoundingClientRect().height ?? 0);
  }, [props.title, props.periode, props.kosong, s, logoSrc, logoSiap]);

  const halaman = useMemo<Halaman[] | null>(() => {
    if (props.kosong) return [{ baris: [] }];
    if (!selesai || tinggiKop === null) return null;
    return bagiHalaman(built.rows, tinggi, Math.max(60, tinggiIsi - TINGGI_FOOTER - tinggiKop - 12));
  }, [built, props.kosong, selesai, tinggiKop, tinggiIsi]); // eslint-disable-line react-hooks/exhaustive-deps
  const dekat = useDekat(wadah, halaman?.length ?? 0);

  const adaLogo = getLocal("logo").trim() !== "";
  const tungguLogo = !props.kosong && adaLogo && logoSiap === 0 && !logoLewat;
  useEffect(() => {
    if (!tungguLogo) return;
    const t = window.setTimeout(() => setLogoLewat(true), TUNGGU_LOGO);
    return () => window.clearTimeout(t);
  }, [tungguLogo]);
  const onSiap = useRef(props.onSiap);
  onSiap.current = props.onSiap;
  useEffect(() => {
    if (!halaman || !props.semua || tungguLogo) return;
    const r = requestAnimationFrame(() => onSiap.current?.());
    return () => cancelAnimationFrame(r);
  }, [halaman, tungguLogo, props.semua]);

  const kop = (ukurMode = false) => (
    <div className="lap-kop">
      <div className="lap-cetak">Tgl. Cetak : {tglID(today())}</div>
      {logoSrc && <img src={logoSrc} alt="" className="lap-logo" onLoad={ukurMode ? () => setLogoSiap((v) => v + 1) : undefined} />}
      <div className="lap-nama">{s.namausaha}</div>
      <div className="lap-alamat">{alamat}</div>
      <div className="lap-judul">{props.title}</div>
      <div className="lap-periode">{props.periode}</div>
    </div>
  );
  const gaya = { "--lap-w": `${lebarIsi}mm`, "--lap-h": `${tinggiIsi / PX_MM}mm`, "--lap-m": `${k.margin}mm` } as CSSProperties;
  return (
    <div className="lap-kertas" style={gaya} ref={wadah}>
      <style>{`@media print { @page { size: ${k.ukuran} ${k.arah}; margin: ${k.margin}mm; } }`}</style>
      {!props.kosong && (
        <div className="lap-page lap-ukur" ref={ukur} aria-hidden="true">
          {kop(true)}
          {!selesai && <Tabel built={built} baris={built.rows.slice(tinggi.length, tinggi.length + ISI_UKUR).map((_, i) => tinggi.length + i)} />}
        </div>
      )}
      {!halaman && <div className="lap-layar-kosong">Menyiapkan halaman…</div>}
      {halaman?.map((h, n) => (
        <div key={n} className="lap-page" data-potong={n}>
          {!props.semua && !dekat.has(n) ? null : <>
          {kop()}
          {props.kosong
            ? (
              <div className="lap-kosong">
                <p>Tidak ada data untuk pilihan ini. Coba ubah tanggal atau filter.</p>
                {props.onUbahFilter && <Button type="button" variant="outline" size="sm" className="no-print mt-3 bg-background" onClick={props.onUbahFilter}>Ubah Filter</Button>}
              </div>
            )
            : <Tabel built={built} baris={h.baris} ulang={h.ulang} />}
          <div className="lap-hal">Halaman : {n + 1}</div>
          </>}
        </div>
      ))}
    </div>
  );
}

/* ---- Bahan ekspor (Text, Excel, HTML, RTF) ---- */
const teksDari = (x: ReactNode): string => {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(teksDari).join("");
  const anak = (x as { props?: { children?: ReactNode } }).props?.children;
  return anak === undefined ? "" : teksDari(anak);
};

/** Baris kop laporan sebagai teks: nama usaha, alamat, judul, periode. */
export function kopTeks(s: Row, title: string, periode: string): string[] {
  const l2 = [s.tlp || s.fax ? `Tlp/Fax : ${s.tlp ?? ""} / ${s.fax ?? ""}` : "", s.kodepos ? `Kode Pos ${s.kodepos}` : ""].filter(Boolean).join(", ");
  const l3 = [s.website ? `Website : ${s.website}` : "", s.email ? `Email ${s.email}` : ""].filter(Boolean).join("  ");
  const l1 = [[s.alamat, s.kota].filter(Boolean).join(", "), s.provinsi].filter(Boolean).join(" - ");
  return [String(s.namausaha ?? ""), l1, l2, l3, title, ...periode.split("\n"), `Tgl. Cetak : ${tglID(today())}`].filter(Boolean);
}

/** Isi laporan sebagai tabel teks: tiap sel dilebarkan sesuai jumlah kolom yang dicakup. */
export function gridLaporan(built: Built): string[][] {
  return built.rows.map((r) => r.cells.flatMap((cell) => {
    const span = isC(cell) ? cell.span ?? 1 : 1;
    return [teksDari(isC(cell) ? cell.v : cell), ...Array(Math.max(0, span - 1)).fill("")];
  }));
}

/** Baris yang ditulis tebal di Excel, sama seperti di kertas. */
const TEBAL = new Set(["head", "grp", "sub", "sub2", "tot"]);

/**
 * Isi laporan untuk Excel: uang, jumlah, dan tanggal sebagai angka dan tanggal asli, selain itu teks (kode barang "00250" tetap utuh).
 * Label total ditulis rata kanan tepat di kiri angkanya. Baris kosong tidak ikut.
 */
export function excelLaporan(built: Built): { lebar: number[]; baris: BarisExcel[] } {
  const lebar = built.cols.map(() => 5);
  const baris: BarisExcel[] = [];
  for (const r of built.rows) {
    const sel: SelExcel[] = [];
    let isi = false;
    for (const cell of r.cells) {
      const at = sel.length;
      const span = isC(cell) ? cell.span ?? 1 : 1;
      const v = isC(cell) ? cell.v : cell;
      const teks = teksDari(v).trim();
      // Judul kolom angka dan label total rata kanan, menempel ke angkanya.
      const kanan = rata(cell, built.cols[at]) === "r";
      const x: SelExcel = isC(cell) && cell.x ? cell.x : typeof v === "number" ? { n: v, f: "rp" } : !teks ? null : kanan ? { kanan: teks } : teks;
      const kosong: null[] = Array(span - 1).fill(null);
      sel.push(...(kanan ? [...kosong, x] : [x, ...kosong]));
      if (teks) isi = true;
      if (span === 1) lebar[at] = Math.max(lebar[at], Math.min(60, teks.length + 2));
    }
    if (isi) baris.push({ tebal: TEBAL.has(r.cls), sel });
  }
  return { lebar, baris };
}
