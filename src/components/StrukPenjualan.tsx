import { ReactNode, useEffect, useMemo } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Row } from "../api";
import { ModalFrame } from "../vb/VbGrid";
import { DIALOG_ISI, DIALOG_KAKI } from "./KerangkaDialog";
import { Alert } from "./Modal";
import { strukTeks } from "./Struk";

/**
 * Jendela "Struk Penjualan" (FrmTransJualBayarCetak) kalau "Lihat struk dulu" dicentang. Seperti Toko Pro lama, struknya tampil sebelum
 * notanya tersimpan: Cetak menyimpan lalu mencetak, dan Kembali membuka lagi Pembayaran tanpa menyimpan.
 */
export function StrukPenjualan(props: { trans: { header: Row; detail: Row[] }; setting: Row; busy: boolean; onSimpan: (cetak: boolean) => void; onKembali: () => void; peringatan?: ReactNode }) {
  const teks = useMemo(() => strukTeks(props.trans, props.setting), [props.trans, props.setting]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const aksi = ev.key === "Escape" || (ev.altKey && (ev.code === "KeyT" || ev.code === "KeyB")) ? props.onKembali
        : ev.altKey && ev.code === "KeyC" ? () => props.onSimpan(true)
        : ev.altKey && ev.code === "KeyS" ? () => props.onSimpan(false) : null;
      if (!aksi) return;
      ev.preventDefault();
      ev.stopPropagation();
      aksi();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  useEffect(() => { document.querySelector<HTMLElement>('[data-vb="cCetak"]')?.focus(); }, []);

  return (
    <ModalFrame title="Struk Penjualan (belum tersimpan)" width={540} height={592} onClose={props.onKembali}>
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
          <Button type="button" variant="outline" size="default" data-vb="cBatal" className="h-8 gap-1.5 px-3 text-xs font-medium" onClick={props.onKembali}>
            <span>Kembali</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" variant="outline" size="default" data-vb="cSimpan" disabled={props.busy} className="h-8 gap-1.5 px-3 text-xs font-medium" onClick={() => props.onSimpan(false)}>
            <span>Simpan Saja</span>
            <Kbd className="border border-border bg-muted text-foreground">Alt+S</Kbd>
          </Button>
          <Button type="button" variant="default" size="default" data-vb="cCetak" disabled={props.busy} className="h-8 gap-1.5 px-4 text-xs font-semibold" onClick={() => props.onSimpan(true)}>
            <span>Simpan dan Cetak</span>
            <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Alt+C</Kbd>
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}
