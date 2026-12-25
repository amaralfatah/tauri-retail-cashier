// Tombol QRIS dan Debit/Kartu di dialog Pembayaran (src/lib/caraBayar.ts). Jalankan: npm run tes:bayar
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { cariCaraBayar, caraTerpilih } = await import("../src/lib/caraBayar.ts");

/** Data awal toko baru, dibaca dari `seed` di db.rs supaya tes ini ikut gagal kalau isinya berubah dan tombolnya tidak lagi cocok. */
function tokoBaru() {
  const rs = readFileSync(new URL("../src-tauri/src/db.rs", import.meta.url), "utf8");
  const isi = (tabel) => [...rs.match(new RegExp(`INSERT INTO ${tabel} VALUES ([^;]+);`))[1].matchAll(/\('([^']+)','([^']+)'\)/g)].map((m) => [m[1], m[2]]);
  const nama = Object.fromEntries(isi("mdjenisnontunai"));
  return { jenis: Object.values(nama), item: isi("mdjenisnontunaiitem").map(([kode, namaitem]) => ({ kode, namajenis: nama[kode], namaitem })) };
}

test("toko baru: tombol QRIS memilih QRIS, tombol Debit memilih Kartu Debit", () => {
  const { jenis, item } = tokoBaru();
  const qris = cariCaraBayar("qris", jenis, item);
  assert.deepEqual(qris, { jenis: "E-Wallet", kartu: "QRIS", pilihan: 1 });
  assert.equal(caraTerpilih(qris.jenis, qris.kartu), "qris", "tombol QRIS harus menyala");
  const debit = cariCaraBayar("debit", jenis, item);
  assert.deepEqual([debit.jenis, debit.kartu], ["Kartu Debit", ""], "banknya dipilih sendiri karena ada tiga");
  assert.equal(caraTerpilih(debit.jenis, debit.kartu), "debit");
});

test("toko yang sudah membuat QRIS sebagai jenis tersendiri tetap memakai jenis itu", () => {
  const item = [{ namajenis: "E-Wallet", namaitem: "QRIS" }, { namajenis: "QRIS", namaitem: "QRIS BCA" }];
  assert.deepEqual(cariCaraBayar("qris", ["E-Wallet", "QRIS"], item), { jenis: "QRIS", kartu: "QRIS BCA", pilihan: 1 });
  assert.deepEqual(cariCaraBayar("qris", ["Qris"], []), { jenis: "Qris", kartu: "", pilihan: 0 });
});

test("beberapa item QRIS: yang pertama dipilih, dan jumlah pilihannya diberitahukan", () => {
  const item = [{ namajenis: "E-Wallet", namaitem: "GoPay" }, { namajenis: "E-Wallet", namaitem: "QRIS BCA" }, { namajenis: "E-Wallet", namaitem: "QRIS BRI" }];
  assert.deepEqual(cariCaraBayar("qris", ["E-Wallet"], item), { jenis: "E-Wallet", kartu: "QRIS BCA", pilihan: 2 });
});

test("yang tidak ada tidak diganti diam-diam dengan jenis lain", () => {
  assert.equal(cariCaraBayar("qris", ["Kartu Debit", "Transfer Bank"], [{ namajenis: "Kartu Debit", namaitem: "BCA" }]), null);
  assert.equal(cariCaraBayar("debit", ["E-Wallet"], [{ namajenis: "E-Wallet", namaitem: "QRIS" }]), null);
  assert.equal(cariCaraBayar("qris", [], [{ namajenis: null, namaitem: "QRIS" }]), null, "item yang jenisnya sudah dihapus");
});

test("tombol yang menyala mengikuti pilihan kasir di bagian non tunai", () => {
  for (const [jenis, kartu, cara] of [["", "", "tunai"], ["E-Wallet", "", "lain"], ["E-Wallet", "QRIS", "qris"], ["QRIS", "", "qris"], ["Kartu Kredit", "BCA", "debit"], ["Transfer Bank", "BRI", "lain"]]) {
    assert.equal(caraTerpilih(jenis, kartu), cara, `${jenis} ${kartu}`);
  }
});
