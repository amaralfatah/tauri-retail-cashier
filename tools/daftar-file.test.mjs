// Hasil Export dan Cetak daftar (src/pages/daftarFile.tsx), dan isian yang dikirim saat master data diubah (`ubahan` di src/pages/MasterEdit.tsx). Jalankan: npm run tes:daftar
import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { muat } from "./muat.mjs";

const { buatCsv, bagiKelompok } = await muat("/src/pages/daftarFile.tsx");
const { ubahan } = await muat("/src/pages/MasterEdit.tsx");
const csv = { pemisah: ";", bom: false, lewatiKosong: true };

test("isi sel yang diberi tanda tetap ikut ke file", () => {
  const cols = [{ title: "Kode", width: 1, render: (r) => r.kode }, { title: "Stok Akhir", width: 1, render: (r) => createElement("span", { title: "x" }, r.stok) }];
  assert.equal(buatCsv(cols, [{ kode: "A1", stok: "3" }], csv), "Kode;Stok Akhir\r\nA1;3\r\n");
});

test("jumlah dan periode ditulis di bawah daftar, tidak menggeser judul kolom", () => {
  const cols = ["a", "b", "c"].map((k) => ({ title: k, width: 1, render: (r) => r[k] }));
  const isi = buatCsv(cols, [{ a: 1, b: 2, c: 3 }], csv, { periode: "1 Des sampai 2 Des", total: [["Total Masuk", 12500], ["Catatan", "x"]] });
  assert.equal(isi, "a;b;c\r\n1;2;3\r\nTotal Masuk;12.500;\r\nCatatan;x;\r\nPeriode;1 Des sampai 2 Des;\r\n");
});

test("judul kelompok hanya diulang saat berubah", () => {
  const rows = [["01", "001"], ["01", "001"], ["01", "002"], ["02", "002"]].map(([k, g]) => ({ k, g }));
  const b = bagiKelompok(rows, (r) => [r.k, r.g]);
  assert.deepEqual(b.map((x) => [x.judul, x.rows.length]), [[[[0, "01"], [1, "001"]], 2], [[[1, "002"]], 1], [[[0, "02"], [1, "002"]], 1]]);
  assert.deepEqual(bagiKelompok(rows), [{ judul: [], rows }]);
});

test("hanya isian yang diubah yang dikirim, dan harga selalu bersama marginnya", () => {
  const harga = ["hrgbeli", "marginpersen", "hrgjual"];
  const dasar = { kodebarang: "A1", rak: null, stokmin: null, hrgbeli: 100, marginpersen: 20, hrgjual: 120 };
  const isian = { kodebarang: "A1", rak: "", stokmin: 0, hrgbeli: 100, marginpersen: 20, hrgjual: 120 };
  assert.deepEqual(ubahan(isian, dasar, "kodebarang", [harga]), { data: { kodebarang: "A1" }, asal: {} });
  assert.deepEqual(ubahan({ ...isian, rak: "R1" }, dasar, "kodebarang", [harga]), { data: { kodebarang: "A1", rak: "R1" }, asal: { rak: null } });
  assert.deepEqual(ubahan({ ...isian, hrgjual: 130 }, dasar, "kodebarang", [harga]), {
    data: { kodebarang: "A1", hrgbeli: 100, marginpersen: 20, hrgjual: 130 }, asal: { hrgbeli: 100, marginpersen: 20, hrgjual: 120 },
  });
});
