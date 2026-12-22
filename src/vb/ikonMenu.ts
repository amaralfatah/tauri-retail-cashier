/**
 * Gambar tombol header, dicocokkan lewat `key` di `TOOLBAR` (`shell.ts`).
 * Gayanya Fluent Color dari Microsoft; yang tidak tersedia di sana digambar sendiri dengan gaya yang sama (lihat `LISENSI.txt` di folder gambarnya).
 * Warnanya sengaja bukan token tema: ini gambar, bukan warna tampilan, dan terbaca di mode terang maupun gelap.
 */
import bantuan from "@/assets/ikon-menu/bantuan.svg";
import barang from "@/assets/ikon-menu/barang.svg";
import gantiPengguna from "@/assets/ikon-menu/ganti-pengguna.svg";
import home from "@/assets/ikon-menu/home.svg";
import keluar from "@/assets/ikon-menu/keluar.svg";
import keuangan from "@/assets/ikon-menu/keuangan.svg";
import laporan from "@/assets/ikon-menu/laporan.svg";
import pembelian from "@/assets/ikon-menu/pembelian.svg";
import pengaturan from "@/assets/ikon-menu/pengaturan.svg";
import penjualan from "@/assets/ikon-menu/penjualan.svg";

export const GAMBAR_MENU: Record<string, string> = {
  home, jual: penjualan, beli: pembelian, inv: barang, lap: laporan, keu: keuangan, atur: pengaturan, bantu: bantuan,
  logoff: gantiPengguna, keluar,
};
