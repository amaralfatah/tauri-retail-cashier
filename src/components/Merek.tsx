import { ComponentProps } from "react";
import ikon from "../../branding/kasir-jet/icon-small.svg";
import { cn } from "cn";

/** Ikon dan nama KasirJet di kartu layar Login. Gambarnya langsung dari folder merek. */
export function Merek(props: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", props.className)}>
      <img src={ikon} alt="" draggable={false} className="size-11 shrink-0" />
      <span className="font-heading text-2xl font-extrabold tracking-tight text-foreground">KasirJet</span>
    </div>
  );
}

/** Lima batang barcode miring, sama dengan ikon KasirJet (`smallGlyph` di `branding/kasir-jet/generate.mjs`). */
const BATANG = "M15.05 78H25.05L36.95 22H26.95ZM29.05 78H34.05L45.95 22H40.95ZM38.05 78H49.05L60.95 22H49.95ZM53.05 78H58.05L69.95 22H64.95ZM62.05 78H73.05L84.95 22H73.95Z";

/** `viewBox` dipotong di dalam batangnya, supaya batang menembus tepi atas dan bawah di ukuran jendela apa pun. */
export const Batang = (props: { className?: string }) => (
  <svg aria-hidden viewBox="14 24 72 37" preserveAspectRatio="xMidYMid slice"
    className={cn("pointer-events-none fixed inset-0 -z-10 size-full fill-[color-mix(in_oklab,var(--batang)_16%,var(--bingkai))]", props.className)}>
    <path d={BATANG} />
  </svg>
);

/**
 * Latar layar sebelum pengguna masuk: Splash, Login, lupa kata sandi, dan pilihan awal. Isinya ikon KasirJet yang dibesarkan, bukan gradasi,
 * dengan biru bingkai yang sama seperti header dan Home, supaya layar pertama langsung dikenali sebagai KasirJet. `pindai`: cahaya scanner lewat satu kali di batangnya, tanda program sedang dibuka.
 * Pesan yang tampil di luar kartu harus diberi alas `bg-card` sendiri, karena warnanya dibuat untuk latar terang.
 */
export function LatarMerek({ className, pindai, children, ...sisa }: ComponentProps<"div"> & { pindai?: boolean }) {
  return (
    <div {...sisa} className={cn("fixed inset-0 isolate z-50 flex flex-col items-center justify-center gap-2.5 bg-bingkai text-bingkai-foreground", className)}>
      <Batang />
      {pindai && <Batang className="tp-pindai fill-[color-mix(in_oklab,var(--batang)_60%,var(--bingkai))]" />}
      {children}
    </div>
  );
}
