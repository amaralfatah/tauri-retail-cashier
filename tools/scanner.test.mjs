// Pengenal ketikan scanner barcode (src/lib/scanner.ts), dipakai dialog Pembayaran. Jalankan: npm run tes:scan
import test from "node:test";
import assert from "node:assert/strict";

const { hurufTunggal, jumlahTidakWajar, pengenalScan } = await import("../src/lib/scanner.ts");

/** Kirim tombol satu per satu; `sela` = jeda (ms) sebelum tiap tombol, satu angka untuk semua atau satu per tombol. */
function ketik(tombol, sela, kenali = pengenalScan(), mulai = 1000) {
  let t = mulai;
  return tombol.map((key, i) => kenali({ key, repeat: false, timeStamp: (t += Array.isArray(sela) ? sela[i] : sela) }));
}
const kode = (teks) => [...teks, "Enter"];

test("barcode dari scanner dikenali di Enter-nya, dan huruf pertamanya menandai awal", () => {
  for (const sela of [1, 8, 16, 45]) {
    const h = ketik(kode("8991002105423"), sela);
    assert.equal(h[0], "mulai", `${sela} ms`);
    assert.equal(h.at(-1), "scan", `${sela} ms`);
    assert.ok(h.slice(1, -1).every((x) => x === null));
  }
  assert.equal(ketik(["Shift", "B", "0", "0", "1", "Enter"], 10).at(-1), "scan", "huruf besar dikirim bersama Shift");
});

test("scanner yang menutup kode dengan dua Enter: keduanya dikenali", () => {
  assert.deepEqual(ketik([...kode("8991002"), "Enter"], 8).slice(-2), ["scan", "scan"]);
  assert.deepEqual(ketik([...kode("8991002"), "Enter", "Enter"], [8, 8, 8, 8, 8, 8, 8, 8, 200, 600]).slice(-3), ["scan", "scan", null], "komputer lambat; Enter kasir sesudahnya tetap jalan");
});

test("ketikan kasir tidak dianggap scan", () => {
  assert.equal(ketik(kode("150000"), 75).at(-1), null, "mengetik cepat");
  assert.equal(ketik(kode("100000"), [100, 100, 2, 2, 100, 2, 100]).at(-1), null, "tombol 000 dan 00 di papan ketik kasir");
  assert.equal(ketik(kode("0000"), [100, 2, 2, 100, 100]).at(-1), null);
  assert.equal(ketik(kode("500"), 5).at(-1), null, "terlalu pendek untuk dibedakan");
  const ditahan = pengenalScan();
  let t = 0;
  for (let i = 0; i < 8; i++) ditahan({ key: "0", repeat: i > 0, timeStamp: (t += 30) });
  assert.equal(ditahan({ key: "Enter", repeat: false, timeStamp: (t += 30) }), null, "tombol 0 ditahan");
});

test("kasir mengetik uang, lalu scanner menyela: awalnya di huruf pertama barcode", () => {
  const kenali = pengenalScan();
  ketik([..."100000"], 110, kenali);
  const h = ketik(kode("8991002"), 6, kenali, 5000);
  assert.deepEqual([h[0], h.at(-1)], ["mulai", "scan"]);
  assert.equal(ketik(["Enter"], 0, kenali, 9000)[0], null, "Enter kasir sesudahnya tetap Enter biasa");
});

test("jumlah bayar yang tidak wajar", () => {
  assert.equal(jumlahTidakWajar(8991002, 78000), true, "barcode 7 angka");
  assert.equal(jumlahTidakWajar(8991002105423, 25000000), true, "barcode 13 angka di nota grosir");
  for (const [bayar, total] of [[78000, 78000], [100000, 2500], [500000, 45000], [5000000, 3250000], [25000000, 25000000], [0, 78000]]) {
    assert.equal(jumlahTidakWajar(bayar, total), false, `${bayar} untuk ${total}`);
  }
});

test("huruf Y di dalam barcode tidak menjawab Ya, tetapi Y dari kasir tetap menjawab", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const jawab = hurufTunggal();
  let ya = 0;
  const tekan = (huruf, sela) => { t.mock.timers.tick(sela); jawab(huruf.toLowerCase() === "y" ? () => ya++ : undefined); };
  for (const barcode of ["ROYKOAY8", "KEY", "Y123456"]) {
    for (const sela of [1, 8, 45]) for (const h of kode(barcode)) tekan(h, sela);
    t.mock.timers.tick(1000);
    assert.equal(ya, 0, barcode);
  }
  tekan("y", 500);
  t.mock.timers.tick(100);
  assert.equal(ya, 1, "kasir menekan Y");
  tekan("Y", 500);
  jawab();
  t.mock.timers.tick(1000);
  assert.equal(ya, 1, "pertanyaannya sudah ditutup");
});

test("barcode yang discan di kolom jumlah tidak menjadi jumlah", async () => {
  const { penangkapScan } = await import("../src/lib/scanner.ts");
  const jalankan = (teks, sela, { isiAwal = "1", jumlah = true } = {}) => {
    const p = penangkapScan();
    p.fokus(isiAwal);
    let t = 1000, isi = isiAwal, hasil = null;
    for (const key of [...teks, "Enter"]) {
      hasil = p.tombol({ key, repeat: false, timeStamp: (t += sela) }, isi, jumlah);
      if (key !== "Enter") isi = isi === isiAwal ? key : isi + key; // isi terpilih, jadi huruf pertama menimpa
    }
    return hasil;
  };
  assert.deepEqual(jalankan("8991002105423", 8), { kode: "8991002105423", isi: "1" });
  assert.deepEqual(jalankan("8991002105423", 90), { kode: "8991002105423", isi: "1" }, "scanner lambat, dikenali dari panjangnya");
  assert.equal(jalankan("240", 90), null, "jumlah yang diketik");
  assert.equal(jalankan("12500000", 90, { jumlah: false }), null, "harga delapan angka tetap harga");
  assert.equal(jalankan("", 90), null, "Enter tanpa mengetik");
});
