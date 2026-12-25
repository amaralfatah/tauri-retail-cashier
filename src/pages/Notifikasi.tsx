import { useCallback, useEffect, useRef, useState } from "react";
import { dashApi } from "../api/dashboard";
import { today } from "../format";
import { formCaption } from "../vb/VbForm";
import { IkonMenu } from "../components/IkonMenu";
import { XIcon } from "lucide-react";

/** Lama jendela tampil (frmNotification asli muncul dari bawah layar, lalu turun lagi). */
const TAMPIL_MS = 8000;

/**
 * Jendela pemberitahuan kecil di kanan bawah (frmNotification), di atas bilah tombol supaya tidak menutupi Tutup, Simpan, atau Bayar,
 * dan di bawah dialog yang sedang terbuka. Dicek satu kali saat jendela utama terbuka
 * setelah masuk, dan satu kali lagi tiap tombol Notification di Dashboard ditekan. Kalau tidak ada piutang jatuh tempo, tidak ada yang tampil (seperti aslinya). Tidak ada pengecekan berkala.
 * Isinya: piutang yang sudah jatuh tempo. Klik jendelanya untuk membuka Pelunasan Piutang.
 */
export function Notifikasi(props: { aktif: boolean; sudahTerlihat?: boolean; tempat?: string; onBuka: () => void }) {
  const [jml, setJml] = useState(0);
  const [naik, setNaik] = useState(false);
  const [ada, setAda] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // Home sudah menampilkan jumlah piutang jatuh tempo dan Pelunasan Piutang menampilkan piutangnya, jadi pemberitahuan otomatis tidak mengulanginya di sana,
  // dan yang sudah muncul di layar lain diturunkan saat pengguna membuka salah satunya.
  const terlihat = useRef(false);
  terlihat.current = !!props.sudahTerlihat;
  useEffect(() => { if (props.sudahTerlihat) setNaik(false); }, [props.sudahTerlihat]);

  const cek = useCallback(async () => {
    try {
      const r = await dashApi.notifikasi(today());
      const n = Number(r?.piutang_jatuh_tempo) || 0;
      setJml(n);
      if (n > 0) {
        setAda(true);
        requestAnimationFrame(() => setNaik(true));
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setNaik(false), TAMPIL_MS);
      }
    } catch { /* tanpa pemberitahuan kalau data belum bisa dibaca */ }
  }, []);

  useEffect(() => {
    if (!props.aktif) { setNaik(false); setAda(false); return; }
    const awal = window.setTimeout(() => { if (!terlihat.current) void cek(); }, 1500);
    const manual = () => void cek();
    window.addEventListener("tokopro:notifikasi", manual);
    return () => {
      window.clearTimeout(awal); window.clearTimeout(timer.current);
      window.removeEventListener("tokopro:notifikasi", manual);
    };
  }, [props.aktif, cek]);

  if (!props.aktif || !ada) return null;
  return (
    <div
      // Di atas bilah tombol layar kerja (dua baris di jendela sempit). Di Home ada di panel angka, supaya papan tombolnya tidak tertutup; di Cek Harga di atas panel harga.
      // Di jendela sempit naik lagi selama kartu "belum selesai" (KartuDraf) tampil, supaya tombol Lanjutkan tidak tertutup.
      className={`${props.tempat === "home" ? "bottom-34 left-[calc(var(--tepi)+1rem)]" : `right-tepi ${props.tempat === "katalog" ? "bottom-48" : props.tempat === "orderjual" ? "bottom-36" : "bottom-24 max-[1000px]:bottom-32"} max-[1280px]:[body:has([data-slot=kartu-draf])_&]:mb-20 max-[1060px]:[body:has([data-slot=kartu-draf])_&]:mb-32`} no-print fixed z-40 flex w-88 cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-4 font-sans text-sm text-card-foreground shadow-xl transition-transform duration-500 ease-out hover:bg-muted/60 ${naik ? "translate-y-0" : "translate-y-[calc(100%+12rem)]"}`}
      role="status"
      onTransitionEnd={() => !naik && setAda(false)}
      onClick={() => { setNaik(false); if (jml > 0) props.onBuka(); }}
      title={formCaption("frmNotification")}
    >
      <IkonMenu nama="peringatan" className="size-7 text-warning-ikon" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-foreground">{`${jml} piutang sudah jatuh tempo`}</div>
        {/* Kliknya ditangani kotak pembungkus; tombol ini supaya pemberitahuan juga bisa dibuka lewat keyboard. */}
        <button type="button" data-slot="notif-buka"
          className="mt-0.5 cursor-pointer rounded-xs text-xs font-semibold text-primary underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Lihat piutangnya
        </button>
      </div>
      <button
        type="button"
        data-slot="notif-tutup"
        aria-label="Tutup pemberitahuan"
        className="-mt-1 -mr-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={(e) => { e.stopPropagation(); setNaik(false); }}
      >
        <XIcon aria-hidden className="size-4" />
      </button>
    </div>
  );
}
