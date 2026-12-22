// Penyimpanan draf isian (src/lib/draf.ts). Jalankan: npm run tes:draf
import test from "node:test";
import assert from "node:assert/strict";

const simpan = new Map();
globalThis.localStorage = { getItem: (k) => simpan.get(k) ?? null, setItem: (k, v) => void simpan.set(k, String(v)), removeItem: (k) => void simpan.delete(k) };
const m = await import("../src/lib/draf.ts");
const K = m.kunciDraf("opname", "Admin");
const T0 = new Date(2026, 11, 22, 14, 5).getTime();
const draf = (jumlah, waktu = T0) => ({ waktu, jumlah, isi: { n: jumlah } });

test("isian yang tertinggal ditawarkan lagi, dan isian baru tidak menimpanya", () => {
  simpan.clear();
  m.tulisSimpanan(K, { aktif: draf(150), sisa: [] });
  const a = m.bukaSimpanan(K, T0 + 1000);
  assert.deepEqual([a.aktif, a.sisa.map((d) => d.jumlah)], [null, [150]]);
  assert.deepEqual(m.bukaSimpanan(K, T0 + 1000).sisa.map((d) => d.jumlah), [150], "dibuka dua kali tidak menghilangkan atau menggandakan");
  m.tulisSimpanan(K, { ...m.bacaSimpanan(K, T0 + 1000), aktif: draf(1) });
  assert.deepEqual(m.bukaSimpanan(K, T0 + 2000).sisa.map((d) => d.jumlah), [1, 150]);
});

test("kosong berarti kuncinya dihapus; pengguna lain tidak ikut melihat", () => {
  simpan.clear();
  m.tulisSimpanan(K, { aktif: draf(2), sisa: [] });
  assert.equal(m.bacaSimpanan(m.kunciDraf("opname", "rina"), T0).aktif, null);
  assert.equal(m.kunciDraf("opname", " ADMIN "), K);
  m.tulisSimpanan(K, { aktif: null, sisa: [] });
  assert.equal(simpan.size, 0);
});

test("draf lebih dari 7 hari, rusak, atau tanpa barang diabaikan", () => {
  simpan.clear();
  m.tulisSimpanan(K, { aktif: draf(3), sisa: [draf(4, T0 - m.UMUR_DRAF)] });
  assert.deepEqual(m.bacaSimpanan(K, T0 + 1).sisa, []);
  assert.equal(m.bacaSimpanan(K, T0 + m.UMUR_DRAF).aktif, null);
  simpan.set(K, "{rusak");
  assert.deepEqual(m.bacaSimpanan(K, T0), { aktif: null, sisa: [] });
  simpan.set(K, JSON.stringify({ v: 1, aktif: draf(0), sisa: "x" }));
  assert.deepEqual(m.bacaSimpanan(K, T0), { aktif: null, sisa: [] });
});

test("sisa paling banyak 3, yang terbaru lebih dulu", () => {
  simpan.clear();
  m.tulisSimpanan(K, { aktif: draf(9), sisa: [draf(1), draf(2), draf(3)] });
  assert.deepEqual(m.bukaSimpanan(K, T0 + 1).sisa.map((d) => d.jumlah), [9, 1, 2]);
});

test("tanggal: yang sengaja diganti tetap, selain itu hari ini", () => {
  assert.equal(m.tglDraf({ tgl: "2026-12-21", hari: "2026-12-21" }, "2026-12-22"), "2026-12-22");
  assert.equal(m.tglDraf({ tgl: "2026-12-01", hari: "2026-12-21" }, "2026-12-22"), "2026-12-01");
});

test("draf yang ternyata sudah tersimpan dikenali", () => {
  const d = [{ kodebarang: "b001", jmljual: 2 }, { kodebarang: "B002", jmljual: 1 }, { kodebarang: "B001", jmljual: 1 }];
  assert.equal(m.sudahTersimpan([{ kode: "B001", jml: 2 }, { kode: "B002", jml: 1 }], d), true, "baris bonus boleh lebih");
  assert.equal(m.sudahTersimpan([{ kode: "B001", jml: 3 }], d), false);
  assert.equal(m.sudahTersimpan([{ kode: "B002", jml: 1 }, { kode: "B002", jml: 1 }], d), false, "satu baris tersimpan tidak dihitung dua kali");
  assert.equal(m.sudahTersimpan([{ kode: "B001", jml: 1 }], []), false);
  assert.equal(m.sudahTersimpan([], d), false);
});

test("waktu draf ditulis seperti orang menyebutnya", () => {
  assert.equal(m.waktuDraf(T0, T0 + 60_000), "hari ini 14.05");
  assert.equal(m.waktuDraf(T0, T0 + 86_400_000), "kemarin 14.05");
  assert.match(m.waktuDraf(T0, T0 + 3 * 86_400_000), /^22 Des 14\.05$/);
});
