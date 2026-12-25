// Teks struk penjualan (src/components/Struk.tsx): angka tidak boleh terpotong. Jalankan: npm run tes:struk
import test from "node:test";
import assert from "node:assert/strict";
import { muat } from "./muat.mjs";

const simpan = new Map();
globalThis.localStorage = { getItem: (k) => simpan.get(k) ?? null, setItem: (k, v) => void simpan.set(k, String(v)), removeItem: (k) => void simpan.delete(k) };
const { strukTeks } = await muat("/src/components/Struk.tsx");

const K80 = "Mini Printer 75mm-80mm", K58 = "Mini Printer 56mm-58mm";
const LEBAR = { [K80]: 40, [K58]: 32 };
const barang = (jmljual, satuanjual, hrgterjual, disknilai = 0) => ({ namabarang: "Barang Uji", jmljual, satuanjual, hrgterjual, disknilai });

function cetak(kertas, detail, { header = {}, setelan = {} } = {}) {
  simpan.clear();
  simpan.set("tokopro.ukuranKertas", kertas);
  for (const [k, v] of Object.entries(setelan)) simpan.set(`tokopro.${k}`, v);
  const total = detail.reduce((n, d) => n + d.jmljual * d.hrgterjual, 0);
  const kepala = { kode: "TJ", notrans: "TJ24120001", namakasir: "Admin", jmltrans: total, totaltrans: total, jmlbayar: total, sisa: 0, ...header };
  return strukTeks({ header: kepala, detail }, { namausaha: "TOKO UJI" }).split("\n");
}
/** Baris-baris satu barang: sesudah nama barang sampai garis pemisah. */
const barisBarang = (struk) => {
  const awal = struk.findIndex((b) => b.startsWith("Barang Uji")) + 1;
  return struk.slice(awal, struk.findIndex((b, i) => i >= awal && b.startsWith("---")));
};

test("jumlah dan satuan tercetak utuh", () => {
  for (const [kertas, jml, satuan, harga, ...harapan] of [
    [K80, 12, "KARTON", 125000, "12,00 KARTON X  @125.000 :    1.500.000"],
    [K80, 1000, "PCS", 1500, "1.000,00 PCS X    @1.500 :    1.500.000"],
    [K80, 1250, "KARTON BESAR", 1250000, "1.250,00 KARTON BESAR X@1.250.000 :", "                          1.562.500.000"],
    [K58, 12, "PCS", 1500, "12,00 PCS X    @1.500:    18.000"],
    [K58, 120, "PCS", 1500, "120,00 PCS X   @1.500:   180.000"],
    [K58, 1000, "PCS", 12500, "1.000,00 PCS X @12.500:", "                      12.500.000"],
  ]) assert.deepEqual(barisBarang(cetak(kertas, [barang(jml, satuan, harga)])).map((b) => b.trimEnd()), harapan, `${kertas}: ${jml} ${satuan}`);
});

test("susunan struk yang muat tetap sama seperti aplikasi lama", () => {
  // Kasir menurunkan harga 65.000 menjadi 60.000: yang tercetak harga normalnya, lalu potongan untuk seluruh jumlah.
  assert.deepEqual(barisBarang(cetak(K80, [barang(2, "SAK", 60000, 5000)])), [
    "   2,00 SAK X    @65.000 :      130.000",
    "                Potongan :      -10.000",
  ]);
  assert.deepEqual(barisBarang(cetak(K58, [barang(2, "KARTON", 60000, 5000)])), [
    " 2,00 KAR X   @65.000:   130.000",
    "            Potongan :   -10.000",
  ]);
  // Harga yang dinaikkan kasir (DISKNILAI minus) tercetak apa adanya, tanpa baris Potongan.
  assert.deepEqual(barisBarang(cetak(K80, [barang(2, "PCS", 22000, -16000)])), ["   2,00 PCS X    @22.000 :       44.000"]);
  const t80 = cetak(K80, [barang(2, "SAK", 65000)]), t58 = cetak(K58, [barang(2, "SAK", 65000)]);
  for (const b of ["            Total Item   :         2,00", "            Total        :      130.000", "            Kembali      :            0"]) assert.ok(t80.includes(b), b);
  for (const b of ["       Total Item  :        2,00", "       Total       :     130.000", "       Kembali     :           0"]) assert.ok(t58.includes(b), b);
});

test("angka besar tidak kehilangan digit dan tidak melewati lebar kertas", () => {
  const angka = (n, des) => new Intl.NumberFormat("id-ID", { minimumFractionDigits: des, maximumFractionDigits: des }).format(n);
  for (const kertas of [K80, K58]) for (const [formatHrg, desHrg] of [["###,##0", 0], ["###,##0.00", 2]]) {
    for (const jml of [1, 12, 120, 1000, 12500.5]) for (const satuan of ["PCS", "KARTON", "KARTON BESAR"]) for (const harga of [500, 65000, 1250000, 12500000]) {
      const kasus = `${kertas} ${formatHrg} ${jml} ${satuan} @${harga}`;
      const struk = cetak(kertas, [barang(jml, satuan, harga - 100, 100)], { setelan: { formatHrg }, header: { sisa: -jml * (harga - 100), piutangpelanggan: jml * (harga - 100), tgljthtempo: "2026-12-31" } });
      const isi = barisBarang(struk).join(" ").split(/[\s:X]+/);
      const satuanCetak = kertas === K58 ? satuan.slice(0, 3) : satuan;
      for (const t of [angka(jml, 2), ...satuanCetak.split(" "), `@${angka(harga, desHrg)}`, angka(jml * harga, desHrg), `-${angka(jml * 100, 0)}`]) {
        assert.ok(isi.includes(t), `${kasus}: "${t}" tidak ada di\n${barisBarang(struk).join("\n")}`);
      }
      const total = angka(jml * (harga - 100), desHrg);
      for (const label of ["Total Jual", "Total  ", "Piutang  ", kertas === K58 ? "Piutang blm dibayar" : "Piutang belum terbayar"]) {
        const i = struk.findIndex((b) => b.trimStart().startsWith(label));
        const nilai = `${struk[i]} ${struk[i].trimEnd().endsWith(":") ? struk[i + 1] : ""}`.split(/[\s:]+/);
        assert.ok(nilai.includes(total), `${kasus}: ${label.trim()} seharusnya ${total}, tercetak "${nilai.join(" ")}"`);
      }
      for (const b of struk) assert.ok(b.length <= LEBAR[kertas], `${kasus}: baris ${b.length} huruf: "${b}"`);
    }
  }
});

test("nota pembelian memakai susunannya sendiri", () => {
  const isi = (header) => cetak(K80, [barang(10, "PCS", 1000)], { header: { kode: "TB", notrans: "TB26120001", namapemasok: "CV Maju", ...header } }).map((b) => b.replace(/ +/g, " ").trim());
  const tunai = isi({ totaltrans: 9500, diskonnilai: 500, jmlbayar: 10000, sisa: 500 });
  for (const b of ["PEMBELIAN", "Supplier CV Maju", "10,00 PCS x 1.000 10.000", "Diskon 500", "TOTAL 9.500", "Dibayar 10.000", "Kembali 500"]) assert.ok(tunai.includes(b), `${b}\n${tunai.join("\n")}`);
  assert.ok(!tunai.some((b) => b.includes("Pel.")), "bukan struk penjualan");
  const kredit = isi({ jmlbayar: 4000, sisa: -6000, tgljthtempo: "2026-12-30" });
  assert.ok(kredit.includes("Hutang 6.000") && kredit.includes("Jatuh tempo 30/12/2026"), kredit.join("\n"));
});

test("Cetak Ulang nota order tetap menyebut uang mukanya", () => {
  const s = cetak(K80, [barang(10, "PCS", 1500)], { header: { jmlbayar: 10000, bayarlain2: 5000 } });
  assert.ok(s.some((b) => /Uang Muka +: +5\.000/.test(b)) && s.some((b) => /Tunai +: +10\.000/.test(b)), s.join("\n"));
});
