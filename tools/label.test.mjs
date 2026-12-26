import assert from "node:assert/strict";
import { test } from "node:test";
import { muat } from "./muat.mjs";

const { adalahEan13, code128Values, gambarBarcode, PATTERNS } = await muat("/src/pages/barcode128.ts");
const LEBAR = 33.6;

/** Baca lagi simbol Code 128 menjadi teks, dengan memeriksa sandi periksanya. */
function baca(v) {
  assert.equal(v.at(-1), 106, "diakhiri stop");
  const isi = v.slice(0, -2);
  assert.equal(isi.reduce((s, x, i) => s + x * (i || 1), 0) % 103, v.at(-2), "sandi periksa");
  let c = isi[0] === 105;
  let teks = "";
  for (const x of isi.slice(1)) {
    if (c && x === 100) c = false;
    else if (!c && x === 99) c = true;
    else teks += c ? String(x).padStart(2, "0") : String.fromCharCode(x + 32);
  }
  return teks;
}

test("Code 128 terbaca lagi menjadi kode yang sama", () => {
  for (const k of ["0100100858", "089686010947", "CCSNK", "A1", "1", "123", "ABC1234", "ABC12345D", "12AB34567890", "8999999706110", "A-1/2 b"]) assert.equal(baca(code128Values(k)), k);
  assert.ok(PATTERNS.every((p, i) => [...p].reduce((s, a) => s + Number(a), 0) === (i === 106 ? 13 : 11)));
});

test("angka dipadatkan supaya garisnya bisa tebal", () => {
  assert.equal(code128Values("0100100858").length, 8, "lima pasang angka, awal, periksa, stop");
  assert.equal(gambarBarcode("8999999706110", LEBAR).width, 123, "13 angka yang bukan EAN: enam pasang dan satu angka");
});

test("barcode pabrik 13 angka digambar sebagai EAN-13", () => {
  assert.ok(adalahEan13("8993137704885"));
  assert.ok(!adalahEan13("8993137704886"), "angka periksa salah");
  const g = gambarBarcode("8993137704885", LEBAR);
  assert.deepEqual([g.width, g.modul, g.muat, g.bars.length], [95, 0.25, true, 30]);
  // 5901234123457, contoh umum EAN-13.
  const baris = Array(95).fill(0);
  for (const [x, w] of gambarBarcode("5901234123457", LEBAR).bars) baris.fill(1, x, x + w);
  assert.equal(baris.join(""), "10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101");
});

test("garis barcode selalu kelipatan titik printer label 203 dpi", () => {
  for (const k of ["8993137704885", "089686010947", "0100100858", "12345678", "CCSNK", "1000", "8999999706110"]) {
    const g = gambarBarcode(k, LEBAR);
    assert.ok(g.muat, k);
    assert.ok(g.modul >= 0.25 && Number.isInteger(g.modul / 0.125), `${k}: ${g.modul} mm`);
    assert.ok(g.width * g.modul <= LEBAR - 2.8, `${k}: masih ada ruang kosong di kiri dan kanan`);
  }
});

test("kode yang terlalu panjang ditandai supaya pengguna diberi tahu", () => {
  const g = gambarBarcode("BAJU-ANAK-MERAH-XL", LEBAR);
  assert.equal(g.muat, false);
  assert.ok(g.width * g.modul <= LEBAR, "tetap di dalam label");
});
