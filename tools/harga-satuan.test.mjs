// Harga per satuan, termasuk harga warung (HRW, BANDIT, BND10) dari Toko Pro lama (src/format.ts). Jalankan: npm run tes:harga
import test from "node:test";
import assert from "node:assert/strict";

const { unitsOf, indeksSatuan, hargaJual } = await import("../src/format.ts");
const rokok = {
  kodesatuan: "BKS", hrgjual: 30000, hrgbeli: 26000, hrglevel1: 29500,
  satuan1: "HRW", konversi1: 1, hrgsatuan1: 28500, hrgmultisatuan1: 28500,
  satuan2: "BANDIT", konversi2: 0, hrgsatuan2: 0, hrgmultisatuan2: 28000,
  satuan3: "SLOP", konversi3: 10, hrgsatuan3: 28000, hrgmultisatuan3: 280000,
  satuan4: " ", konversi4: 0, satuan5: "LSN", konversi5: 0,
};
const unit = (nama, b = rokok) => unitsOf(b).find((u) => u.satuan === nama);

test("semua satuan yang punya harga tampil, baris kosong tidak", () => {
  assert.deepEqual(unitsOf(rokok).map((u) => [u.satuan, u.konversi, u.hargaJual]), [
    ["BKS", 1, 30000], ["HRW", 1, 28500], ["BANDIT", 1, 28000], ["SLOP", 10, 280000],
  ]);
});

test("harga warung dipakai walaupun isinya 1, kecuali harga level pelanggannya lebih murah", () => {
  assert.equal(hargaJual(rokok, unit("HRW"), 1, "", false), 28500);
  assert.equal(hargaJual(rokok, unit("BANDIT"), 3, "", false), 28000);
  assert.equal(hargaJual(rokok, unit("HRW"), 1, "Level 1", true), 28500);
  const level = { ...rokok, hrglevel1: 28200 };
  assert.equal(hargaJual(level, unit("HRW", level), 1, "Level 1", true), 28200);
  assert.equal(hargaJual(level, unit("HRW", level), 1, "Level 1", false), 28500);
});

test("harga level yang lebih mahal dari eceran tidak dipakai", () => {
  const mi = { kodesatuan: "PCS", hrgjual: 4500, hrglevel1: 8500 };
  assert.equal(hargaJual(mi, unit("PCS", mi), 1, "Level 1", true), 4500);
});

test("satuan dasar dan satuan besar tetap seperti semula", () => {
  assert.equal(hargaJual(rokok, unit("BKS"), 1, "", false), 30000);
  assert.equal(hargaJual(rokok, unit("BKS"), 1, "Level 1", true), 29500);
  assert.equal(hargaJual(rokok, unit("SLOP"), 1, "Level 1", true), 280000);
});

test("harga grosir hanya menggantikan harga warung kalau lebih murah", () => {
  const murah = { ...rokok, minhrg1: 5, hrgtingkat1: 27500 };
  assert.equal(hargaJual(murah, unit("HRW", murah), 4, "", false), 28500);
  assert.equal(hargaJual(murah, unit("HRW", murah), 5, "", false), 27500);
  const mahal = { ...rokok, minhrg1: 5, hrgtingkat1: 29000 };
  assert.equal(hargaJual(mahal, unit("HRW", mahal), 5, "", false), 28500);
  assert.equal(hargaJual(mahal, unit("BKS", mahal), 5, "", false), 29000);
});

test("satuan berisi 1 tanpa harga sendiri mengikuti harga barang", () => {
  const b = { ...rokok, satuan1: "PCS", hrgsatuan1: 0, hrgmultisatuan1: 0 };
  assert.equal(hargaJual(b, unit("PCS", b), 1, "Level 1", true), 29500);
});

test("BND10 dan BND20: isi mengikuti data toko, bukan namanya", () => {
  const paket = { kodesatuan: "BKS", hrgjual: 3000, satuan1: "BND10", konversi1: 10, hrgmultisatuan1: 28000, satuan2: "BND20", konversi2: 20, hrgmultisatuan2: 55000 };
  assert.deepEqual(unitsOf(paket).slice(1).map((u) => [u.satuan, u.konversi, hargaJual(paket, u, 1, "", false)]), [["BND10", 10, 28000], ["BND20", 20, 55000]]);
  const perBungkus = { ...paket, konversi1: 1, hrgmultisatuan1: 2800, konversi2: 1, hrgmultisatuan2: 2750 };
  assert.deepEqual(unitsOf(perBungkus).slice(1).map((u) => [u.satuan, u.konversi, hargaJual(perBungkus, u, 1, "", false)]), [["BND10", 1, 2800], ["BND20", 1, 2750]]);
});

test("satuan bernama sama dibedakan dari isi dan harganya saat nota dibuka lagi", () => {
  const paket = unitsOf({ kodesatuan: "PCS", hrgjual: 2000, satuan1: "PCS", konversi1: 5, hrgmultisatuan1: 9000 });
  assert.equal(indeksSatuan(paket, "PCS", 5, 9000), 1);
  assert.equal(indeksSatuan(paket, "PCS", 1, 2000), 0);
  assert.equal(indeksSatuan(paket, "PCS", 5, 8500), 1); // harganya diketik kasir
  const warung = unitsOf({ kodesatuan: "KLG", hrgjual: 6500, satuan1: "KLG", konversi1: 1, hrgmultisatuan1: 5800 });
  assert.equal(indeksSatuan(warung, "KLG", 1, 5800), 1);
  assert.equal(indeksSatuan(warung, "KLG", 1, 6500), 0);
  assert.equal(indeksSatuan(warung, "HRW", 1, 5800), -1);
});
