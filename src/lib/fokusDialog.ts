import { type KeyboardEvent, useEffect, useRef, useState } from "react";

const BISA_FOKUS = 'button, a[href], input:not([type="hidden"]), select, textarea, [tabindex]';

const bisaFokus = (kotak: HTMLElement) =>
  [...kotak.querySelectorAll<HTMLElement>(BISA_FOKUS)].filter((e) => e.tabIndex >= 0 && !e.matches(":disabled") && e.getClientRects().length > 0);

/** Kotak isian pertama; kalau tidak ada, daftar atau tombol pertama selain Tutup di kepala dialog. */
function fokusAwal(kotak: HTMLElement) {
  const semua = bisaFokus(kotak);
  const isian = semua.find((e) => e.matches("input, select, textarea") && !(e as HTMLInputElement).readOnly);
  (isian ?? semua.find((e) => e.dataset.slot === "vbg") ?? semua.find((e) => e.getAttribute("aria-label") !== "Tutup") ?? semua[0])?.focus();
}

/** Tab di ujung dialog kembali ke awal dialog, jadi keyboard tidak masuk ke layar yang tertutup di belakangnya. */
export function putarTab(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  // Kejadian dari popover (mis. kalender) sampai ke sini lewat pohon React, padahal letaknya di luar dialog.
  if (!e.currentTarget.contains(e.target as Node)) return;
  const semua = bisaFokus(e.currentTarget);
  const ujung = e.shiftKey ? semua[0] : semua[semua.length - 1];
  if (!ujung || (document.activeElement !== ujung && document.activeElement !== e.currentTarget)) return;
  e.preventDefault();
  (e.shiftKey ? semua[semua.length - 1] : semua[0]).focus();
}

/**
 * Aturan fokus semua dialog: kursor masuk saat dibuka, Tab berputar di dalam, dan kembali ke tempat semula saat ditutup.
 * Hanya pelengkap: layar atau dialog yang mengatur fokusnya sendiri selalu didahulukan (karena itu ada jeda pendek).
 */
export function useFokusDialog() {
  const ref = useRef<HTMLDivElement>(null);
  // Dibaca saat pertama digambar, sebelum `autoFocus` di dalam dialog memindahkan fokus.
  const [asal] = useState(() => document.activeElement);
  useEffect(() => {
    const t = setTimeout(() => {
      const kotak = ref.current;
      if (kotak && !document.activeElement?.closest('[role="dialog"], [data-slot="popover-content"]')) fokusAwal(kotak);
    }, 30);
    return () => {
      clearTimeout(t);
      setTimeout(() => {
        const teratas = [...document.querySelectorAll('[role="dialog"]')].pop();
        if (document.activeElement !== document.body || (teratas && !teratas.contains(asal))) return;
        if (asal instanceof HTMLElement && asal !== document.body && asal.isConnected) asal.focus();
      }, 30);
    };
  }, [asal]);
  return { ref, onKeyDown: putarTab };
}
