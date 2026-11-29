// Ubah layout faktur penjualan Toko Pro lama (ActiveReports .rpx) menjadi JSON untuk src/components/faktur/fakturLama.json.
// Pakai: node tools/rpx-faktur.mjs "<folder _report Toko Pro lama>"
// Hanya kontrol yang tampil (Visible bukan 0) yang diambil, dengan posisi dalam twips persis seperti file aslinya.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) {
  console.error("Pakai: node tools/rpx-faktur.mjs <folder _report>");
  process.exit(1);
}

// Pilihan Ukuran kertas → file layout, seperti FUN_0069fd30 case 0x1d di aplikasi lama.
const FILE = { "80": "FakturMini1.rpx", "58": "FakturMini2.rpx", A4: "Faktur.rpx", A5: "Faktur2.rpx" };

const unescape = (s) => s.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const atribut = (teks) => Object.fromEntries([...teks.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], unescape(m[2])]));
const angka = (v) => (v === undefined || v === "" ? undefined : Number(v));

function gaya(style = "") {
  const g = {};
  for (const bagian of style.split(";")) {
    const [k, ...v] = bagian.split(":");
    if (!k?.trim() || !v.length) continue;
    g[k.trim()] = v.join(":").trim().replace(/'/g, "");
  }
  return g;
}

function ubah(file) {
  const xml = readFileSync(join(folder, file), "utf8");
  const page = atribut(xml.match(/<PageSettings\b([^>]*)>/)[1]);
  const layout = atribut(xml.match(/<ActiveReportsLayout\b([^>]*)>/)[1]);
  const sections = [];
  for (const m of xml.matchAll(/<Section\b([^>]*)>([\s\S]*?)<\/Section>/g)) {
    const s = atribut(m[1]);
    const controls = [];
    for (const c of m[2].matchAll(/<Control\b([^>]*)>/g)) {
      const a = atribut(c[1]);
      if (a.Visible === "0") continue;
      const jenis = a.Type.replace(/^AR\./, "");
      if (jenis === "DataControl") continue;
      const k = { jenis, nama: a.Name };
      if (jenis === "Line") Object.assign(k, { x1: angka(a.X1), y1: angka(a.Y1), x2: angka(a.X2), y2: angka(a.Y2), gaya: angka(a.LineStyle) ?? 1, tebal: angka(a.LineWeight) ?? 1 });
      else Object.assign(k, { l: angka(a.Left) ?? 0, t: angka(a.Top) ?? 0, w: angka(a.Width) ?? 0, h: angka(a.Height) ?? 0 });
      if (a.DataField) k.field = a.DataField;
      if (a.Caption !== undefined && jenis === "Label") k.teks = a.Caption;
      if (a.OutputFormat) k.format = a.OutputFormat;
      if (a.Style) k.style = gaya(a.Style);
      controls.push(k);
    }
    sections.push({ jenis: s.Type, tinggi: angka(s.Height) ?? 0, controls });
  }
  return { file, lebarKertas: angka(page.PaperWidth), tinggiKertas: angka(page.PaperHeight), lebarCetak: angka(layout.PrintWidth), sections };
}

const hasil = Object.fromEntries(Object.entries(FILE).map(([k, f]) => [k, ubah(f)]));
const tujuan = new URL("../src/components/faktur/fakturLama.json", import.meta.url);
writeFileSync(tujuan, JSON.stringify(hasil, null, 1) + "\n");
console.log("Ditulis:", tujuan.pathname);
