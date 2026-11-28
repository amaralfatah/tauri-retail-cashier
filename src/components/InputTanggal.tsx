import { useRef, useState, type ComponentProps } from "react";
import { format, isValid, parseISO } from "date-fns";
import { id } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent } from "@/components/ui/popover";

/**
 * Kotak tanggal dengan kalender shadcn sebagai pengganti kalender bawaan webview.
 *
 * Kalender bawaan WebKit (macOS) tidak menutup sesudah tanggal dipilih, dan Esc-nya tertangkap `useTopEscape`
 * sehingga yang tertutup malah layarnya. Kalender ini menutup begitu tanggal dipilih, saat Anda klik di luar,
 * menekan Esc, atau pindah kolom.
 *
 * Isinya tetap `<input type="date">` asli: mengetik tanggal, `onChange`, `data-vb`, `data-f`, dan urutan Enter tidak berubah.
 * Klik kotak atau Alt+↓ membuka kalender.
 */
export function InputTanggal({ onClick, onKeyDown, onBlur, ref: refLuar, ...props }: ComponentProps<"input">) {
  const ref = useRef<HTMLInputElement | null>(null);
  const popup = useRef<HTMLDivElement | null>(null);
  const [buka, setBuka] = useState(false);
  const bisa = !props.disabled && !props.readOnly;

  const pasangRef = (el: HTMLInputElement | null) => {
    ref.current = el;
    if (typeof refLuar === "function") refLuar(el);
    else if (refLuar) refLuar.current = el;
  };

  const teks = props.value !== undefined ? String(props.value) : (ref.current?.value ?? "");
  const tgl = teks ? parseISO(teks) : undefined;
  const dipilih = tgl && isValid(tgl) ? tgl : undefined;

  /** Isi kotak seperti diketik sendiri, supaya `onChange` pemanggil terpanggil seperti biasa. */
  const pilih = (d: Date) => {
    const el = ref.current;
    setBuka(false);
    if (!el) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, format(d, "yyyy-MM-dd"));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
  };

  return (
    <>
      <Input
        {...props}
        ref={pasangRef}
        type="date"
        onClick={(e) => {
          // Mencegah kalender bawaan terbuka (WebKit membukanya dari klik, Chromium dari ikon kalender).
          e.preventDefault();
          if (bisa) setBuka(true);
          onClick?.(e);
        }}
        onKeyDown={(e) => {
          if (bisa && e.altKey && e.key === "ArrowDown") { e.preventDefault(); setBuka(true); }
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          if (!popup.current?.contains(e.relatedTarget as Node | null)) setBuka(false);
          onBlur?.(e);
        }}
      />
      <Popover
        open={buka}
        onOpenChange={(o, d) => {
          // Klik pada kotaknya sendiri bukan klik di luar.
          if (!o && d.reason === "outside-press" && ref.current?.contains(d.event.target as Node | null)) return;
          setBuka(o);
        }}>
        <PopoverContent ref={popup} anchor={ref} align="start" initialFocus={false} finalFocus={false} className="w-auto p-0">
          <Calendar
            key={teks}
            mode="single"
            required
            locale={id}
            selected={dipilih}
            defaultMonth={dipilih}
            onSelect={pilih}
            className="p-2 [--cell-size:--spacing(6.5)]"
            classNames={{ month: "flex w-full flex-col gap-1.5", week: "mt-0.5 flex w-full", weekday: "flex-1 text-[0.7rem] font-medium text-muted-foreground select-none" }}
          />
        </PopoverContent>
      </Popover>
    </>
  );
}
