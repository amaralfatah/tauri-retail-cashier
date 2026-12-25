// Angka yang diketik kasir (src/format.ts): titik dan koma dibaca sama di semua kotak. Jalankan: npm run tes:angka
import test from "node:test";
import assert from "node:assert/strict";

const { bacaAngka, pisahJumlah, teksAngka } = await import("../src/format.ts");

test("titik dibaca ribuan hanya kalau susunannya ribuan, selain itu desimal", () => {
  for (const [teks, angka] of [
    ["1.500", 1500], ["12.500", 12500], ["1.250.000", 1250000], ["-1.500", -1500],
    ["1.5", 1.5], ["1.25", 1.25], ["0.250", 0.25], [".5", 0.5], ["1500.250", 1500.25], ["1.5000", 1.5],
  ]) assert.equal(bacaAngka(teks), angka, teks);
});

test("koma selalu desimal", () => {
  for (const [teks, angka] of [["1,5", 1.5], ["1,500", 1.5], ["0,250", 0.25], ["1.500,5", 1500.5], ["1.250.000,75", 1250000.75]]) assert.equal(bacaAngka(teks), angka, teks);
});

test("sambil mengetik, angkanya tidak pernah meloncat ke 0", () => {
  const sambil = (teks) => [...teks].map((_, i) => bacaAngka(teks.slice(0, i + 1)));
  assert.deepEqual(sambil("1.500"), [1, 1, 1.5, 1.5, 1500]);
  assert.deepEqual(sambil("1.234.567"), [1, 1, 1.2, 1.23, 1234, 1234, 12345, 123456, 1234567]);
  assert.deepEqual(sambil("2,75"), [2, 2, 2.7, 2.75]);
});

test("kotak scan: jumlah di depan bintang dibaca sama dengan kolom Jml", () => {
  for (const [teks, jml] of [["3*A001", 3], ["1.5*A001", 1.5], ["1,5*A001", 1.5], ["1.500*A001", 1500], ["0.250*A001", 0.25], ["1.500,5*A001", 1500.5], ["1.250.000*A001", 1250000], [".5*A001", 0.5]]) {
    assert.deepEqual(pisahJumlah(teks), { jml, kode: "A001" }, teks);
  }
  for (const teks of ["8991002105423", "A001", "*A001", "3*", "1.2.3*A001", "1,5,5*A001", "A*1"]) assert.deepEqual(pisahJumlah(teks), { jml: 1, kode: teks }, teks);
  assert.deepEqual(pisahJumlah("2*A*1"), { jml: 2, kode: "A*1" });
});

test("bukan angka menjadi 0", () => {
  for (const teks of ["", " ", ".", ",", "-", "abc"]) assert.equal(bacaAngka(teks), 0, `"${teks}"`);
  assert.equal(bacaAngka(" 3 "), 3);
});

test("isi kotak saat dimasuki terbaca kembali sebagai angka yang sama", () => {
  assert.deepEqual([teksAngka(1.5), teksAngka(1500), teksAngka(0)], ["1,5", "1500", "0"]);
  for (const n of [1.125, 0.25, 12.375, 1500, 1500.5, -2.5, 0]) assert.equal(bacaAngka(teksAngka(n)), n, String(n));
});
