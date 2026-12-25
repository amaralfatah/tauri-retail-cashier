// Lebar kolom tabel isian di jendela sempit (src/lib/lebarKolom.ts). Jalankan: npm run tes:kolom
import test from "node:test";
import assert from "node:assert/strict";

const { lebarSempit } = await import("../src/lib/lebarKolom.ts");
const jumlah = (xs) => Math.round(xs.reduce((a, b) => a + b, 0));

test("jendela lebar: lebar kolom tidak disentuh", () => {
  assert.equal(lebarSempit([10, 60, 30], [40, 100, 60], 1300), null);
  assert.equal(lebarSempit([10, 60, 30], [40, 100, 60], 0), null, "tabel yang belum tampil dibiarkan");
});

test("judul yang terpotong dilebarkan, kekurangannya dari kolom paling longgar", () => {
  const h = lebarSempit([5, 75, 20], [40, 100, 60], 600);
  assert.deepEqual(h.map(Math.round), [40, 440, 120]);
  assert.equal(jumlah(h), 600, "tabel tetap pas selebar jendela");
});

test("tidak cukup untuk semua judul: tabel lebih lebar dari jendela, nama barang tidak habis", () => {
  const h = lebarSempit([10, 40, 25, 25], [100, 100, 200, 200], 500);
  assert.ok(jumlah(h) > 500);
  assert.ok(h[1] >= 180 && h[2] >= 200 && h[3] >= 200);
});

test("persen yang jumlahnya lebih dari 100 tidak membuat tabel melebihi jendela", () => {
  const h = lebarSempit([5, 80, 25], [40, 100, 60], 600);
  assert.equal(jumlah(h), 600);
});
