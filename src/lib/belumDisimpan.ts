import { useEffect } from "react";
import type { Page } from "../vb/shell";

/**
 * Layar yang punya perubahan belum disimpan. `App.tsx` membacanya sebelum menutup atau mengganti layar,
 * supaya perubahan tidak hilang tanpa ditanya lebih dulu.
 */
const kotor = new Set<Page>();

/** Layar yang perubahannya belum disimpan. */
export const layarBelumDisimpan = (): Page[] => [...kotor];

/** Pasang di layar yang memakai tombol Simpan. `ada` = isinya berbeda dari yang tersimpan. */
export function useBelumDisimpan(halaman: Page, ada: boolean) {
  useEffect(() => {
    if (!ada) return;
    kotor.add(halaman);
    return () => { kotor.delete(halaman); };
  }, [halaman, ada]);
}
