// Tes pemetaan Settings.ini lama (rancangan 8.4). Jalankan: npm run tes:pengaturan
import test from "node:test";
import assert from "node:assert/strict";

const simpan = new Map();
globalThis.localStorage = {
  getItem: (k) => (simpan.has(k) ? simpan.get(k) : null),
  setItem: (k, v) => void simpan.set(k, String(v)),
  removeItem: (k) => void simpan.delete(k),
};
const m = await import("../src/pages/localSettings.ts");
const peta = (kv, peran = "pusat") => m.petakanPengaturanLama(kv, peran);

test("kotak centang: 1, -1, True, Yes aktif; selain itu mati", () => {
  for (const v of ["1", "-1", "True", "true", "YES", " -1 "]) assert.equal(peta({ aktiffoto: v }).aktifFoto, "1", v);
  for (const v of ["0", "False", "", "2", "tidak"]) assert.equal(peta({ aktiffoto: v }).aktifFoto, "0", v);
});

test("setiap kunci di tabel 8.4 terpetakan", () => {
  const h = peta({
    aktifbackup: "-1", lokasibackup: "D:\\Backup",
    ukurankertas: "Kertas A4", jnsprinter: "Custom", jnsportprinter: "LPT", portprinter: "LPT1",
    pakaidrawer: "True", kodedrawer: "27,112,0,64,240", portdrawer: "COM1",
    modescan: "1", konfirmasicetakstrukjual: "-1", formatqtystruk: "###,##0.0", formathrgstruk: "###,##0.00",
    aktiffoto: "-1", lokasifoto: "\\_foto\\", autoloaddata: "True", kursorkolomjml: "1",
    pilihanhome: "1", defaultjmlbyr: "-1", aktifskin: "1",
    lokasilogo: "C:\\data\\gambar\\logo.gif", lokasibcgrnd: "C:\\data\\gambar\\background.jpg",
  });
  assert.deepEqual(h, {
    autoBackup: "1", folderBackup: "D:\\Backup",
    ukuranKertas: "Kertas A4", jnsPrinter: "Custom", jnsPort: "LPT", portPrinter: "LPT1",
    drawer: "1", kodeDrawer: "27,112,0,64,240", portDrawer: "COM1",
    modeScan: "1", tanyaCetakStruk: "1", formatQty: "###,##0.0", formatHrg: "###,##0.00",
    aktifFoto: "1", lokasiFoto: "", tampilkanSemuaBarang: "1", kursor: "1",
    home: "Dashboard", defaultJmlByr: "1", aktifSkin: "1",
    logo: "C:\\data\\gambar\\logo.gif", background: "C:\\data\\gambar\\background.jpg",
  });
});

test("kunci yang tidak ada tidak ikut; kunci tanpa tabel (NamaKomputer, LokasiReport, dst.) diabaikan", () => {
  assert.deepEqual(peta({}), {});
  assert.deepEqual(peta({ namakomputer: "SERVER", lokasidata: "x", firebirdlocation: "y", lokasireport: "r", lokasiupload: "u", lokasigambar: "g", firstinstall: "1" }), {});
});

test("AktifBackup dan LokasiBackup tidak berlaku di Kasir", () => {
  const h = peta({ aktifbackup: "1", lokasibackup: "D:\\Backup", ukurankertas: "Kertas A5" }, "kasir");
  assert.deepEqual(h, { ukuranKertas: "Kertas A5" });
});

test("laci di printer USB dibuka lewat printer bawaan Windows, bukan printer bernama USB1", () => {
  const h = peta({ jnsportprinter: "USB", portprinter: "USB1", pakaidrawer: "1", portdrawer: "USB1" });
  assert.deepEqual([h.drawer, h.portDrawer, h.portPrinter], ["1", "", ""]);
  // Komputer yang pengaturannya sudah telanjur tersalin sebagai USB1.
  assert.equal(m.tujuanLaci("USB1", ""), "");
  assert.equal(m.tujuanLaci(" usb002: ", "EPSON TM-T82"), "EPSON TM-T82");
  assert.equal(m.tujuanLaci("LPT1", "EPSON TM-T82"), "LPT1");
  assert.equal(m.tujuanLaci("USB Printer Kasir", ""), "USB Printer Kasir");
});

test("PilihanHome: indeks atau teks", () => {
  assert.equal(peta({ pilihanhome: "0" }).home, "Home");
  assert.equal(peta({ pilihanhome: "1" }).home, "Dashboard");
  assert.equal(peta({ pilihanhome: "7" }).home, "Home");
  assert.equal(peta({ pilihanhome: "dashboard" }).home, "Dashboard");
  assert.equal(peta({ pilihanhome: "Dashboard Transaksi" }).home, "Dashboard");
  assert.equal(peta({ pilihanhome: "entah" }).home, "Home");
});

test("modeScan hanya 0 atau 1", () => {
  assert.equal(peta({ modescan: "0" }).modeScan, "0");
  assert.equal(peta({ modescan: "1" }).modeScan, "1");
  assert.equal(peta({ modescan: "5" }).modeScan, "0");
  // Settings.ini asli menyimpan teks pilihan combo.
  assert.equal(peta({ modescan: "TextBox" }).modeScan, "1");
  assert.equal(peta({ modescan: "Grid" }).modeScan, "0");
});

test("terapkan: rapikan pilihan yang tidak ada, simpan, dan hanya sekali", () => {
  simpan.clear();
  const kv = { jnsprinter: "Mini Printer", jnsportprinter: "COM", formatqtystruk: "aneh", aktifbackup: "-1", lokasibackup: "D:\\Backup", pilihanhome: "1", lokasifoto: "\\_foto\\" };
  assert.equal(m.terapkanPengaturanLama(kv, "pusat"), true);
  assert.equal(simpan.get("tokopro.jnsPrinter"), "Direct");
  assert.equal(simpan.get("tokopro.jnsPort"), "USB");
  assert.equal(simpan.get("tokopro.formatQty"), "###,##0");
  assert.equal(simpan.get("tokopro.home"), "Dashboard");
  assert.equal(simpan.get("tokopro.lokasiFoto"), "");
  assert.equal(simpan.get("tokopro.autoBackup"), "1");
  assert.equal(simpan.get("tokopro.folderBackup"), "D:\\Backup");
  assert.equal(simpan.get("tokopro.dariLama"), "1");
  simpan.set("tokopro.home", "Home");
  assert.equal(m.terapkanPengaturanLama(kv, "pusat"), false, "kedua kali tidak berjalan");
  assert.equal(simpan.get("tokopro.home"), "Home");
});

test("pilihanDiganti: menyebut pilihan lama yang tidak ada lagi dan diganti rapikan", () => {
  simpan.clear();
  const d = m.pilihanDiganti({ jnsportprinter: "COM", ukurankertas: "Kertas A4", jnsprinter: "Mini Printer" }, "kasir");
  assert.deepEqual(d.map((x) => [x.nama, x.dulu, x.jadi]), [["Cara mencetak struk", "Mini Printer", "Langsung ke printer struk"], ["Sambungan printer", "COM", "USB"]]);
  assert.deepEqual(m.pilihanDiganti({ jnsportprinter: "LPT", ukurankertas: "Kertas A4" }, "kasir"), [], "pilihan yang masih ada tidak dilaporkan");
  assert.deepEqual(m.pilihanDiganti({}, "kasir"), []);
});

test("kasir yang dijadikan Pusat: pengaturan dipakai lagi, cadangan ikut", () => {
  simpan.clear();
  const kv = { aktifbackup: "-1", lokasibackup: "D:\\Backup", ukurankertas: "Kertas A4" };
  assert.equal(m.terapkanPengaturanLama(kv, "kasir"), true);
  assert.equal(simpan.get("tokopro.autoBackup"), undefined);
  assert.equal(m.terapkanPengaturanLama(kv, "pusat"), false);
  m.lupakanPengaturanLama();
  assert.equal(m.terapkanPengaturanLama(kv, "pusat"), true);
  assert.equal(simpan.get("tokopro.autoBackup"), "1");
  assert.equal(simpan.get("tokopro.folderBackup"), "D:\\Backup");
});

test("tanya cetak struk menyala seperti Toko Pro lama, kecuali Settings.ini mematikannya", () => {
  simpan.clear();
  assert.equal(m.getLocal("tanyaCetakStruk"), "1", "toko baru");
  // KasirJet sampai v0.5.0 menyimpan bawaan "0" di bawah nama lama.
  simpan.set("tokopro.konfirmasiCetak", "0");
  assert.equal(m.getLocal("tanyaCetakStruk"), "1", "komputer yang sudah terpasang");
  // Toko Pro lama yang layar Pengaturannya belum pernah disimpan tidak menulis kunci ini.
  m.terapkanPengaturanLama({ aktiffoto: "0", autoloaddata: "1" }, "pusat");
  assert.equal(simpan.get("tokopro.tanyaCetakStruk"), "1", "Settings.ini tanpa kunci ini");
  simpan.clear();
  m.terapkanPengaturanLama({ konfirmasicetakstrukjual: "0" }, "pusat");
  assert.equal(simpan.get("tokopro.tanyaCetakStruk"), "0", "dimatikan di Toko Pro lama");
});

test("semua barang langsung tampil seperti Toko Pro lama; pilihan yang dibawa dari Settings.ini tetap dipakai", () => {
  const nilai = () => m.getLocal("tampilkanSemuaBarang");
  simpan.clear();
  assert.equal(nilai(), "1", "toko baru");
  // KasirJet sampai v0.5.0 menyimpan bawaan "0" di bawah nama lama.
  simpan.set("tokopro.autoLoad", "0");
  assert.equal(nilai(), "1", "toko baru yang sudah terpasang");
  simpan.set("tokopro.dariLama", "1");
  assert.equal(nilai(), "0", "dimatikan di Toko Pro lama, pindah lewat KasirJet sampai v0.5.0");
  simpan.set("tokopro.tampilkanSemuaBarang", "1");
  assert.equal(nilai(), "1", "pilihan baru didahulukan");
  simpan.clear();
  m.terapkanPengaturanLama({ aktiffoto: "0" }, "kasir");
  assert.equal(simpan.get("tokopro.tampilkanSemuaBarang"), "1", "Settings.ini tanpa kunci ini");
  simpan.clear();
  m.terapkanPengaturanLama({ autoloaddata: "0" }, "kasir");
  assert.equal(simpan.get("tokopro.tampilkanSemuaBarang"), "0", "dimatikan di Settings.ini");
});

test("USB: PortPrinter lama diabaikan, struk ke printer bawaan Windows seperti Toko Pro lama", () => {
  assert.equal(peta({ jnsportprinter: "USB", portprinter: "LPT1" }).portPrinter, "");
  assert.equal(peta({ jnsportprinter: "LPT", portprinter: "LPT1" }).portPrinter, "LPT1");
});
