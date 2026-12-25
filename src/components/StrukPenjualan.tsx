import { ReactNode, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { errText, Row } from "../api";
import { ModalFrame } from "../vb/VbGrid";
import { DIALOG_ISI, DIALOG_KAKI } from "./KerangkaDialog";
import { Alert } from "./Modal";
import { Struk, cetakPenjualan, strukTeks } from "./Struk";

/**
 * Jendela "Struk Penjualan" (FrmTransJualBayarCetak) yang muncul setelah penjualan tersimpan
 * kalau kotak "Preview Struk" dicentang. Cetak mencetak struk lalu menutup jendela; Tutup menutup tanpa mencetak.
 */
export function StrukPenjualan(props: { trans: { header: Row; detail: Row[] }; setting: Row; onSelesai: () => void; peringatan?: ReactNode }) {
  // Dibuat sekali supaya isi yang dicetak sama dengan yang tampil (tanggal dan jam saat struk dibuat).
  const teks = useMemo(() => strukTeks(props.trans, props.setting), [props.trans, props.setting]);
  const cetak = () => {
    cetakPenjualan(props.trans, teks)
      .catch((e) => toast.error(errText(e)))
      .finally(props.onSelesai);
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { ev.stopPropagation(); props.onSelesai(); return; }
      if (ev.altKey && ev.code === "KeyC") { ev.preventDefault(); ev.stopPropagation(); cetak(); }
      if (ev.altKey && (ev.code === "KeyT" || ev.code === "KeyB")) { ev.preventDefault(); ev.stopPropagation(); props.onSelesai(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  useEffect(() => { document.querySelector<HTMLElement>('[data-vb="cCetak"]')?.focus(); }, []);

  return (
    <>
      <ModalFrame title="Struk Penjualan (sudah tersimpan)" width={440} height={592} onClose={props.onSelesai}>
        <div className="flex size-full min-h-0 flex-col font-sans text-xs text-foreground" data-form="FrmTransJualBayarCetak">
          <div className={cn("flex min-h-0 flex-1 flex-col gap-3", DIALOG_ISI)}>
          <Alert>{props.peringatan}</Alert>
          <pre
            data-vb="tStruk"
            className="tp-scroll m-0 min-h-0 flex-1 rounded-md border border-border bg-card p-3 font-mono text-xs leading-snug whitespace-pre-wrap text-foreground select-text"
          >
            {teks}
          </pre>
          </div>
          <div className={DIALOG_KAKI}>
            <Button type="button" variant="outline" size="default" data-vb="cBatal" className="h-8 gap-1.5 px-3 text-xs font-medium" onClick={props.onSelesai}>
              <span>Tutup</span>
              <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
            </Button>
            <Button type="button" variant="default" size="default" data-vb="cCetak" className="h-8 gap-1.5 px-4 text-xs font-semibold" onClick={cetak}>
              <span>Cetak Struk</span>
              <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Alt+C</Kbd>
            </Button>
          </div>
        </div>
      </ModalFrame>
      <Struk trans={props.trans} setting={props.setting} teks={teks} />
    </>
  );
}
