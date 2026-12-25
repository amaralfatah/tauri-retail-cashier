// Teks di daftar yang kosong, mis. Data Barang yang baru dibuka (`teksKosong` di src/pages/masterLib.tsx). Jalankan: npm run tes:kosong
import test from "node:test";
import assert from "node:assert/strict";
import { muat } from "./muat.mjs";

const { teksKosong } = await muat("/src/pages/masterLib.tsx");
const { LABEL_AKSI } = await muat("/src/vb/VbGrid.tsx");
const teks = (d) => teksKosong("barang", { dimuat: false, diminta: false, jumlah: null, disaring: false, ...d });

test("daftar yang belum diambil tidak pernah disebut tidak ada isinya", () => {
  for (const jumlah of [null, 3, 1284]) for (const diminta of [false, true]) for (const disaring of [false, true]) {
    assert.doesNotMatch(teks({ jumlah, diminta, disaring }), /Tidak ada|Belum ada/, JSON.stringify({ jumlah, diminta, disaring }));
  }
  assert.match(teks({ jumlah: 1284 }), /^Ada 1\.284 barang\. /);
});

test("tombol yang disebut memakai nama yang tertulis di tombolnya", () => {
  assert.equal(LABEL_AKSI.Refresh, "Muat Ulang");
  for (const jumlah of [null, 3]) assert.ok(teks({ jumlah }).includes(`klik ${LABEL_AKSI.Refresh} `), teks({ jumlah }));
  assert.doesNotMatch(teks({ jumlah: 3 }), /Refresh/);
});

test("sesudah diambil: bedakan tidak ada yang cocok dari memang belum ada", () => {
  assert.equal(teks({ dimuat: true, disaring: true }), "Tidak ada barang yang cocok. Ubah kata kunci atau filternya.");
  assert.equal(teks({ dimuat: true }), "Belum ada barang. Klik Baru untuk menambah.");
  assert.equal(teks({ jumlah: 0 }), "Belum ada barang. Klik Baru untuk menambah.", "toko baru: jumlahnya sudah diketahui nol");
});
