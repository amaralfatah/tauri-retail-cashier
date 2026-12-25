/**
 * Enter pindah ke kolom isian berikutnya, seperti form Toko Pro lama. Alat scan mengirim Enter di akhir barcode, jadi kursor
 * langsung siap di kolom sesudahnya. Dari kolom terakhir (atau yang bertanda `data-akhir`), `akhir` dipanggil, biasanya ke tombol Simpan.
 */
export function enterPindah(e: { key: string; target: EventTarget | null; preventDefault: () => void }, akar: HTMLElement | null, akhir: () => void) {
  const t = e.target;
  if (e.key !== "Enter" || !akar || !(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)) return;
  if (t.type === "checkbox" || t.type === "radio") return;
  e.preventDefault();
  const urut = [...akar.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")]
    .filter((x) => !x.disabled && x.type !== "hidden" && x.type !== "checkbox" && x.type !== "radio" && !(x instanceof HTMLInputElement && x.readOnly));
  const berikut = t.dataset.akhir ? undefined : urut[urut.indexOf(t) + 1];
  if (!berikut) return akhir();
  berikut.focus();
  if (berikut instanceof HTMLInputElement) berikut.select();
}
