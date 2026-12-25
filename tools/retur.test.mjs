// Uang retur di layar (src/lib/hitungRetur.ts) sama dengan yang dicatat retur.rs. Jalankan: npm run tes:retur
import test from "node:test";
import assert from "node:assert/strict";

const { hitungRetur, isiKemasan } = await import("../src/lib/hitungRetur.ts");
const bnd = { hrgterjual: 13333, isi: 10 };

test("kemasan diretur sebagian per satuan dasar", () => {
  const h = hitungRetur(bnd, 3, true, 1);
  assert.deepEqual([h.harga, Math.round(h.uang * 100) / 100, h.jmljual], [1333.3, 3999.9, 3]);
});

test("kemasan yang kembali utuh memakai harga kemasannya", () => {
  assert.deepEqual(hitungRetur(bnd, 10, true, 1), { harga: 1333.3, uang: 13333, jmljual: 1 });
  assert.deepEqual(hitungRetur(bnd, 2, false, 1), { harga: 13333, uang: 26666, jmljual: 2 });
});

test("diskon nota ikut mengurangi uang retur", () => {
  assert.equal(hitungRetur({ hrgterjual: 1500, isi: 1 }, 2, false, 0.9).uang, 2700);
});

test("barang tanpa kemasan", () => {
  assert.equal(isiKemasan({ hrgterjual: 1000 }), 1);
  assert.equal(hitungRetur({ hrgterjual: 1000 }, 0.5, true, 1).uang, 500, "barang timbangan");
});
