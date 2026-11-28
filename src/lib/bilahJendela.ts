import { getCurrentWindow } from "@tauri-apps/api/window";

/**
 * Bar judul gabungan di macOS (seperti Excel): tauri.conf.json memakai `titleBarStyle: "Overlay"`,
 * jadi tombol jendela menempel di atas header menu. Penanda di <html> dipakai CSS untuk memberi ruang
 * bagi tombol itu, dan dilepas saat layar penuh karena macOS menyembunyikannya.
 * Di Windows bar judul bawaan tetap dipakai, jadi tidak ada yang berubah.
 */
export function pasangBilahJendela() {
  const html = document.documentElement;
  // Browser dev: `?simulasiBilahMac=1` menampilkan bar judul macOS tanpa jendela Tauri (tanpa tombol jendela asli).
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("simulasiBilahMac")) { html.dataset.bilah = "mac"; return; }
  if (!("__TAURI_INTERNALS__" in window) || !/Mac/.test(navigator.userAgent)) return;
  html.dataset.bilah = "mac";
  const cek = () => {
    getCurrentWindow().isFullscreen()
      .then((penuh) => { if (penuh) html.dataset.layarPenuh = "1"; else delete html.dataset.layarPenuh; })
      .catch(() => undefined);
  };
  cek();
  void getCurrentWindow().onResized(cek).catch(() => undefined);
}
