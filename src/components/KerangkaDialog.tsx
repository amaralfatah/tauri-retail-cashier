import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/*
 * Kerangka semua dialog. Judul, isi, dan kakinya memakai tepi 20px yang sama, jadi sisi kiri dan kanannya segaris.
 * Kaki selebar dialog: aksi tambahan di kiri (kelas mr-auto), tombol utama paling kanan, dan lebar tombolnya tidak kurang dari 96px.
 */
export const DIALOG_KOTAK = "vb-modern [--tepi:1.25rem] flex flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl";
export const DIALOG_ISI = "p-5";
export const DIALOG_KAKI = "flex flex-none flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3 [&>button]:min-w-24";

export function JudulDialog(props: { judul: string; onClose?: () => void }) {
  return (
    <header className="flex h-11 flex-none items-center gap-2 border-b border-border bg-muted/40 pr-1.5 pl-5 select-none">
      <h2 className="flex-1 truncate font-heading text-sm font-bold">{props.judul}</h2>
      {props.onClose && <Button type="button" variant="ghost" size="icon-lg" aria-label="Tutup" onClick={props.onClose}><XIcon className="size-4.5" /></Button>}
    </header>
  );
}
