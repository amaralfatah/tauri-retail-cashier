/**
 * Pengaturan per komputer. Aslinya disimpan di registry Windows; di sini di localStorage.
 * Nilai disimpan sebagai teks ("1"/"0" untuk kotak centang) di bawah kunci `tokopro.<nama>`.
 */
const PREFIX = "tokopro.";

/** Kode ESC/POS bawaan Toko Pro lama untuk membuka laci kasir (ESC p 0 64 240). */
export const KODE_DRAWER_BAWAAN = "27,112,0,64,240";

export const LOCAL_DEFAULTS = {
  modeScan: "0",
  /** Ukuran tampilan seluruh jendela dalam persen: "100", "115", atau "125". */
  ukuranTampilan: "100",
  /**
   * Tanya dulu sebelum mencetak struk penjualan (KonfirmasiCetakStrukJual). Bawaannya menyala: Toko Pro lama membaca kunci ini
   * dengan nilai bawaan 1, dan baru menulisnya setelah layar Pengaturannya disimpan. Namanya dulu `konfirmasiCetak`; diganti karena
   * KasirJet sampai v0.5.0 memakai bawaan "0" dan menyimpannya bersama pengaturan lain, jadi nilai lama itu tidak bisa dipercaya.
   */
  tanyaCetakStruk: "1",
  formatQty: "###,##0.00",
  formatHrg: "###,##0",
  ukuranKertas: "Mini Printer 75mm-80mm",
  jnsPrinter: "Direct",
  jnsPort: "USB",
  portPrinter: "",
  drawer: "0",
  portDrawer: "",
  kodeDrawer: KODE_DRAWER_BAWAAN,
  defaultJmlByr: "0",
  updateHargaJual: "0",
  /**
   * Tampilkan semua barang begitu Data Barang atau Cari Barang dibuka (AutoLoadData). Bawaannya menyala: Toko Pro lama menulis kunci ini
   * dengan nilai 1 saat pertama dipasang. Namanya dulu `autoLoad`; lihat `nilaiLama`.
   */
  tampilkanSemuaBarang: "1",
  kursor: "0",
  aktifFoto: "0",
  lokasiFoto: "",
  home: "Home",
  aktifSkin: "0",
  logo: "",
  background: "",
};
export type LocalSettings = typeof LOCAL_DEFAULTS;
export type LocalKey = keyof LocalSettings;

/**
 * KasirJet sampai v0.5.0 memakai bawaan `autoLoad` "0" dan menyimpannya bersama pengaturan lain, jadi di toko baru nilai itu belum tentu
 * pilihan pemakainya. Nilainya hanya diteruskan di komputer yang pengaturannya dibawa dari Settings.ini Toko Pro lama.
 */
const nilaiLama = (key: LocalKey) =>
  (key === "tampilkanSemuaBarang" && localStorage.getItem(KUNCI_DARI_LAMA) === "1" ? localStorage.getItem(PREFIX + "autoLoad") : null);

export function getLocal<K extends LocalKey>(key: K): string {
  try {
    return localStorage.getItem(PREFIX + key) ?? nilaiLama(key) ?? LOCAL_DEFAULTS[key];
  } catch {
    return LOCAL_DEFAULTS[key];
  }
}

export function setLocal(key: LocalKey, value: string) {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch { /* penyimpanan tidak tersedia */ }
}

export const loadLocal = (): LocalSettings =>
  Object.fromEntries((Object.keys(LOCAL_DEFAULTS) as LocalKey[]).map((k) => [k, getLocal(k)])) as LocalSettings;

export function saveLocal(v: LocalSettings) {
  (Object.keys(v) as LocalKey[]).forEach((k) => setLocal(k, v[k]));
}

/* ---- Pilihan yang tersedia di layar Pengaturan ---- */

export const UKURAN_KERTAS = ["Mini Printer 56mm-58mm", "Mini Printer 75mm-80mm", "Kertas A4", "Kertas A5"];
/**
 * Nilai tersimpan tetap nama lama (sama dengan Settings.ini Toko Pro lama). Artinya, dicek di FrmTransJualBayar lama:
 * Direct mengirim teks struk langsung ke printer; Custom mencetak lewat jendela (dulu laporan struk dengan pratinjau);
 * Direct-Custom mencetak tanpa pratinjau dan mematikan "Lihat struk dulu" di jendela Pembayaran.
 */
export const JENIS_PRINTER = ["Direct", "Custom", "Direct-Custom"];
export const LABEL_JENIS_PRINTER: Record<string, string> = {
  Direct: "Langsung ke printer struk",
  Custom: "Lewat jendela cetak Windows",
  "Direct-Custom": "Langsung, tanpa lihat struk dulu",
};
export const JENIS_PORT = ["USB", "LPT"];
/** Pola angka gaya VB yang disimpan. Di layar, pilihan tampil sebagai contoh angka (lihat `formatPola`). */
export const FORMAT_QTY = ["###,##0", "###,##0.0", "###,##0.00"];
export const FORMAT_HRG = ["###,##0", "###,##0.00"];
/** Angka contoh untuk pilihan format di layar Pengaturan. */
export const CONTOH_QTY = 1234.5;
export const CONTOH_HRG = 4500;
/** Urutan sama dengan nilai tersimpan: 0 = Grid, 1 = TextBox (kotak scan di atas tabel). */
export const MODE_SCAN = ["Grid", "TextBox"];
export const LABEL_MODE_SCAN = ["Di tabel", "Kotak di atas tabel"];
/** Nilai tersimpan "Home" atau "Dashboard", lalu tulisan combo di Toko Pro lama (untuk membaca Settings.ini lama). */
export const HOME: [string, string][] = [["Home", "Home Background"], ["Dashboard", "Dashboard Transaksi"]];

/** Terapkan pola angka gaya VB (mis. ###,##0.00) pada sebuah angka. */
export function formatPola(pola: string, n: number): string {
  const des = (pola.split(".")[1] ?? "").replace(/[^0#]/g, "").length;
  return new Intl.NumberFormat("id-ID", { minimumFractionDigits: des, maximumFractionDigits: des, useGrouping: pola.includes(",") }).format(n);
}

/** Tulisan pilihan seperti di layar Pengaturan untuk nilai tersimpan `nilai`. */
export function labelPilihan(k: LocalKey, nilai: string): string {
  if (k === "jnsPrinter") return LABEL_JENIS_PRINTER[nilai] ?? nilai;
  if (k === "formatQty") return formatPola(nilai, CONTOH_QTY);
  if (k === "formatHrg") return formatPola(nilai, CONTOH_HRG);
  if (k === "modeScan") return LABEL_MODE_SCAN[Number(nilai)] ?? nilai;
  return nilai;
}

/** Pengaturan lama bisa berisi pilihan yang tidak ada lagi di combo (mis. Mini Printer atau COM); pakai pilihan pertama. */
export function rapikan(l: LocalSettings): LocalSettings {
  const pilih = (v: string, daftar: string[]) => (daftar.includes(v) ? v : daftar[0]);
  return {
    ...l,
    jnsPrinter: pilih(l.jnsPrinter, JENIS_PRINTER),
    jnsPort: pilih(l.jnsPort, JENIS_PORT),
    formatQty: pilih(l.formatQty, FORMAT_QTY),
    formatHrg: pilih(l.formatHrg, FORMAT_HRG),
    ukuranKertas: pilih(l.ukuranKertas, UKURAN_KERTAS),
    home: pilih(l.home, HOME.map((h) => h[0])),
  };
}

/* ---- Pindah dari Settings.ini Toko Pro lama (rancangan 8.4) ---- */

/** Penanda bahwa pengaturan lama sudah dipindahkan ke komputer ini. */
export const KUNCI_DARI_LAMA = "tokopro.dariLama";

export type PeranLama = "pusat" | "kasir";
/** Hasil pemetaan: kunci `LocalSettings`, ditambah dua setelan per komputer di luar `LocalSettings`. */
export type HasilPeta = Partial<LocalSettings> & { autoBackup?: "1" | "0"; folderBackup?: string };

/** Kotak centang VB6: `1`, `-1`, `True`, `Yes` berarti aktif. Selain itu mati. */
export const centangLama = (v: string): "1" | "0" => (["1", "-1", "true", "yes"].includes(v.trim().toLowerCase()) ? "1" : "0");

/**
 * Tujuan perintah buka laci. Kosong berarti printer bawaan Windows. "USB1" adalah nama port bawaan Toko Pro lama, bukan nama printer,
 * jadi dianggap kosong, juga di komputer yang pengaturannya sudah telanjur tersalin.
 */
export function tujuanLaci(portDrawer: string, portPrinter: string): string {
  const pakai = (v: string) => (/^\s*usb\d+:?\s*$/i.test(v) ? "" : v.trim());
  return pakai(portDrawer) || pakai(portPrinter);
}

/**
 * Petakan isi `Settings.ini` lama (kunci huruf kecil, tanpa nama bagian; dari perintah `lama_pengaturan`) ke pengaturan
 * per komputer. Kunci yang tidak ada di `kv` tidak ikut di hasil. `AktifBackup` dan `LokasiBackup` hanya untuk Pusat.
 */
export function petakanPengaturanLama(kv: Record<string, string>, peran: PeranLama): HasilPeta {
  const ada = (k: string) => Object.prototype.hasOwnProperty.call(kv, k);
  const teks = (k: string) => (kv[k] ?? "").trim();
  const h: HasilPeta = {};
  const langsung = (kunci: string, ke: LocalKey) => { if (ada(kunci)) h[ke] = teks(kunci); };
  const centang = (kunci: string, ke: LocalKey) => { if (ada(kunci)) h[ke] = centangLama(kv[kunci]); };

  if (peran === "pusat") {
    if (ada("aktifbackup")) h.autoBackup = centangLama(kv.aktifbackup);
    if (teks("lokasibackup")) h.folderBackup = teks("lokasibackup");
  }
  langsung("ukurankertas", "ukuranKertas");
  langsung("jnsprinter", "jnsPrinter");
  langsung("jnsportprinter", "jnsPort");
  // Toko Pro lama hanya memakai PortPrinter untuk LPT; sambungan USB selalu mencetak ke printer bawaan Windows.
  // Jadi untuk USB nama printer dikosongkan, supaya struk tetap keluar di printer yang sama.
  if (ada("portprinter")) h.portPrinter = teks("jnsportprinter").toUpperCase() === "USB" ? "" : teks("portprinter");
  centang("pakaidrawer", "drawer");
  langsung("kodedrawer", "kodeDrawer");
  // PortDrawer juga hanya dipakai untuk LPT: di printer USB, laci dibuka lewat printer bawaan Windows (0x79ab44).
  if (ada("portdrawer")) h.portDrawer = teks("jnsportprinter").toUpperCase() === "USB" ? "" : teks("portdrawer");
  // Settings.ini lama menyimpan teks pilihan cmbModeScan ("Grid"/"TextBox"); indeks "1" juga diterima.
  if (ada("modescan")) h.modeScan = ["1", "textbox"].includes(teks("modescan").toLowerCase()) ? "1" : "0";
  centang("konfirmasicetakstrukjual", "tanyaCetakStruk");
  langsung("formatqtystruk", "formatQty");
  langsung("formathrgstruk", "formatHrg");
  centang("aktiffoto", "aktifFoto");
  if (ada("lokasifoto")) h.lokasiFoto = ""; // isi foldernya disalin; aplikasi baru memakai folder fotonya sendiri
  centang("autoloaddata", "tampilkanSemuaBarang");
  centang("kursorkolomjml", "kursor");
  if (ada("pilihanhome")) {
    const t = teks("pilihanhome");
    // Indeks `cmbHome.ListIndex`: 0 = Home, 1 = Dashboard. Teks dicocokkan dengan nama pilihan.
    h.home = /^\d+$/.test(t) ? (HOME[Number(t)]?.[0] ?? HOME[0][0]) : (HOME.find(([v, ket]) => [v, ket].some((x) => x.toLowerCase() === t.toLowerCase()))?.[0] ?? HOME[0][0]);
  }
  centang("defaultjmlbyr", "defaultJmlByr");
  centang("aktifskin", "aktifSkin");
  langsung("lokasilogo", "logo");
  langsung("lokasibcgrnd", "background");
  return h;
}

/** Nama pilihan sama dengan label di layar Pengaturan, tab Komputer Ini. */
const NAMA_PILIHAN: Partial<Record<LocalKey, string>> = {
  jnsPrinter: "Cara mencetak struk", jnsPort: "Sambungan printer", formatQty: "Angka jumlah di struk", formatHrg: "Angka harga di struk",
  ukuranKertas: "Ukuran kertas", home: "Layar pertama setelah masuk",
};

/**
 * Pilihan dari Toko Pro lama yang tidak ada lagi di KasirJet, sehingga `rapikan` menggantinya (mis. port COM menjadi USB).
 * Dihitung sebelum `terapkanPengaturanLama`, karena sesudahnya pilihan yang diganti sudah tersimpan.
 */
export function pilihanDiganti(kv: Record<string, string>, peran: PeranLama): { nama: string; dulu: string; jadi: string }[] {
  const { autoBackup: _a, folderBackup: _f, ...lokal } = petakanPengaturanLama(kv, peran);
  const gabung = { ...loadLocal(), ...lokal } as LocalSettings;
  const rapi = rapikan(gabung);
  return (Object.keys(NAMA_PILIHAN) as LocalKey[]).filter((k) => gabung[k] !== rapi[k]).map((k) => ({ nama: NAMA_PILIHAN[k] ?? k, dulu: gabung[k], jadi: labelPilihan(k, rapi[k]) }));
}

/**
 * Lupakan bahwa pengaturan lama sudah dipakai, supaya `terapkanPengaturanLama` berjalan lagi. Dipakai saat komputer yang tadi
 * dipasang sebagai kasir dijadikan Pusat: pengaturan cadangan (khusus Pusat) belum ikut terbawa.
 */
export function lupakanPengaturanLama() {
  try { localStorage.removeItem(KUNCI_DARI_LAMA); } catch { /* penyimpanan tidak tersedia */ }
}

/** Petakan lalu simpan di komputer ini. Hanya sekali: penanda `tokopro.dariLama`. Mengembalikan `false` bila sudah pernah. */
export function terapkanPengaturanLama(kv: Record<string, string>, peran: PeranLama): boolean {
  try {
    if (localStorage.getItem(KUNCI_DARI_LAMA) === "1") return false;
  } catch { return false; }
  const { autoBackup, folderBackup, ...lokal } = petakanPengaturanLama(kv, peran);
  saveLocal(rapikan({ ...loadLocal(), ...lokal }));
  try {
    if (autoBackup === "1") localStorage.setItem("tokopro.autoBackup", "1");
    if (folderBackup) localStorage.setItem("tokopro.folderBackup", folderBackup);
    localStorage.setItem(KUNCI_DARI_LAMA, "1");
  } catch { /* penyimpanan tidak tersedia */ }
  return true;
}
