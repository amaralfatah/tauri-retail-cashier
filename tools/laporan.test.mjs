// Isi laporan: urutan kolom dan kelompok seperti Toko Pro, angka asli di Excel, dan teks filter. Jalankan: npm run tes:laporan
import test from "node:test";
import assert from "node:assert/strict";
import { muat } from "./muat.mjs";

const { bagiHalaman, build, excelLaporan, gridLaporan, kopTeks } = await muat("/src/pages/laporan/Preview.tsx");
const { filterAktif, teksFilter, urutStok } = await muat("/src/pages/laporan/saring.ts");
const { LAPORAN } = await muat("/src/pages/laporan/defs.ts");

const ctx = { kelompok: new Map(), kategori: new Map() };
const judul = (kind, rows) => gridLaporan({ ...build(kind, rows, ctx), rows: build(kind, rows, ctx).rows.filter((r) => r.cls === "head") })[0];
const barang = { kodebarang: "00250", namabarang: "Sabun", kodesatuan: "PCS", satuanjual: "PCS", stokakhir: 12, stokmax: 10, stokmin: 20, hrgbeli: 8000, hrgjual: 10000, jmlomset: 5, jmltotal: 5, stokasal: 12, selisih: -2 };
const nota = { notrans: "TJ1", tgltrans: "2026-12-25", totaltrans: 95000, subtotal: 95000, jmljual: 10, hrgterjual: 9500, namapelanggan: "Bu Rina", namakasir: "Dewi", namasales: "Andi", kodesales: "E2", ...barang };

test("urutan kolom sama dengan kertas Toko Pro", () => {
  const harap = {
    jual_detil: "No,Kode,Nama Barang,Satuan,Jml,Harga,Subtotal",
    lr_trans: "No,Kode,Nama Barang,Satuan,Jml,Hrg.Beli,Hrg.Jual,Laba/Rugi",
    jual_harian: "No,No. Transaksi,Pelanggan,Kasir,Sales,Jml. Transaksi",
    jual_sales: "No,No. Transaksi,Tanggal,Pelanggan,Kasir,Jml. Transaksi",
    jual_barang: "No,No. Transaksi,Tgl,Pelanggan,Sales,Jml,,Harga,Subtotal",
    kas: "No,No. Kas,Tgl.,No. Ref,Keterangan,Masuk,Keluar,Saldo Akhir",
    stok_max: "No,Kode,Nama Barang,Satuan,Jml. Stok,Maksimum",
    stok_min: "No,Kode,Nama Barang,Satuan,Jml. Stok,Minimal",
    terlaris: "No,Kode,Nama Barang,Satuan,Jumlah Terjual",
    omset: "No,Kode,Nama Barang,Satuan,Total Penjualan",
    opname: "No,Kode,Nama Barang,Satuan,Jml. Asli,Jml. Opname,Stok Akhir",
    stok_detil: "No,Kode,Barcode,Nama Barang,Satuan,Awal,Masuk,Keluar,Opname,Akhir,Hrg. Beli,Margin,Margin Nilai,Hrg. Jual,Nilai Beli,Nilai Jual",
  };
  for (const [kind, h] of Object.entries(harap)) assert.equal(judul(kind, [nota]).join(","), h, kind);
});

test("setiap baris laporan mengisi tepat jumlah kolomnya", () => {
  for (const { kind } of Object.values(LAPORAN)) {
    const b = build(kind, [{ ...nota, nopiutang: "PS1", tglbayar: "2026-12-25", tgl: "2026-12-25" }], ctx);
    b.rows.forEach((r, i) => assert.equal(r.cells.reduce((s, c) => s + (c?.__c ? c.span ?? 1 : 1), 0), b.cols.length, `${kind} baris ${i} (${r.cls})`));
    assert.doesNotMatch(JSON.stringify(gridLaporan(b)), /\[object Object\]|undefined|NaN/, kind);
  }
});

test("stok opname: asli, selisih, lalu stok akhir", () => {
  const b = build("opname", [barang], ctx);
  assert.deepEqual(gridLaporan({ ...b, rows: b.rows.filter((r) => r.cls === "row") })[0].slice(4), ["12,00", "-2,00", "10,00"]);
});

test("dua pelanggan bernama sama tidak digabung, dan urut kode", () => {
  const p = (kodekontak, nama, jmlpiutang) => ({ kodekontak, nama, noreftrans: kodekontak, jthtempo: "2026-12-30", jmlpiutang, jmlterbayar: 0, kekurangan: jmlpiutang });
  const b = build("piutang", [p("C3", "Agus", 1), p("C2", "Bu Rina", 2), p("C1", "Bu Rina", 3)], ctx);
  const kelompok = gridLaporan({ ...b, rows: b.rows.filter((r) => r.cls === "grp") }).map((r) => r[0]);
  assert.deepEqual(kelompok, ["Pelanggan : Bu Rina (C1)", "Pelanggan : Bu Rina (C2)", "Pelanggan : Agus"]);
});

test("laporan stok urut kelompok, kategori, lalu kode", () => {
  const s = (kodekelompok, kodekategori, kodebarang, namabarang) => ({ kodekelompok, kodekategori, kodebarang, namabarang });
  const r = [s("02", "1", "A", "a"), s("01", "2", "B", "b"), s("01", "1", "D", "a"), s("01", "1", "C", "z")].sort(urutStok);
  assert.equal(r.map((x) => x.kodebarang).join(""), "CDBA");
});

test("Excel: uang, jumlah, dan tanggal asli; kode tetap teks", () => {
  const { baris, lebar } = excelLaporan(build("jual_barang", [nota], ctx));
  const isi = baris.find((b) => !b.tebal);
  assert.deepEqual(isi.sel, [{ n: 1, f: "rp" }, "TJ1", { tgl: "2026-12-25" }, "Bu Rina", "Andi", { n: 10, f: "jml" }, "PCS", { n: 9500, f: "rp" }, { n: 95000, f: "rp" }]);
  const total = baris.at(-1);
  assert.equal(total.tebal, true);
  assert.deepEqual(total.sel.slice(-2), [{ kanan: "Total Penjualan :" }, { n: 95000, f: "rp" }], "label total menempel di kiri angkanya");
  assert.ok(baris.every((b) => b.sel.length === lebar.length));
  const stok = excelLaporan(build("terlaris", [barang], ctx)).baris.find((b) => !b.tebal);
  assert.equal(stok.sel[1], "00250");
});

test("Excel: rugi tetap angka minus", () => {
  const { baris } = excelLaporan(build("lr_trans", [{ ...nota, keuntungansubtotal: -1500 }], ctx));
  assert.deepEqual(baris.find((b) => !b.tebal && typeof b.sel[0] === "object" && b.sel[0]?.n === 1).sel.at(-1), { n: -1500, f: "rp" });
});

test("filter yang dipakai ditulis dengan namanya, juga di kop kertas", () => {
  const nama = (k, kode) => (k === "pelanggan" && kode === "C1" ? "Bu Rina" : "");
  const a = filterAktif("jual_harian", { dari: "2026-12-01", sampai: "2026-12-25", kasir: "E9", pelanggan: "C1", sales: "", carabayar: "Kredit" }, nama);
  assert.deepEqual(a.map((x) => `${x.label}=${x.nilai}`), ["Pelanggan=Bu Rina", "Kasir=E9", "Cara Bayar=Kredit"]);
  assert.equal(teksFilter(a), "Filter : Pelanggan Bu Rina, Kasir E9, Cara Bayar Kredit");
  assert.equal(teksFilter([]), "");
  assert.equal(filterAktif("opname", { kasir: "E1" }, nama)[0].label, "Petugas");
  assert.deepEqual(kopTeks({ namausaha: "Toko" }, "Judul", `Tanggal : x\n${teksFilter(a)}`).slice(0, 4), ["Toko", "Judul", "Tanggal : x", teksFilter(a)]);
});

test("pembagian halaman memuat semua baris tepat sekali", () => {
  const b = build("jual_detil", Array.from({ length: 3000 }, (_, i) => ({ ...nota, notrans: `TJ${Math.floor(i / 4)}` })), ctx);
  const h = bagiHalaman(b.rows, b.rows.map(() => 17), 900);
  assert.deepEqual(h.flatMap((x) => x.baris), b.rows.map((_, i) => i));
});
