import { useEffect, useRef, useState } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { kasir, type StatusKomputer } from "@/api/pusat";
import { errText } from "../api";
import { bacaVersi, bukaPembaruan, bukaUlangAplikasi, cekPembaruan, usePembaruan } from "../lib/pembaruan";
import { bandingVersi, muatStatusPusat } from "../lib/statusPusat";
import { ModalFrame, useMsgBox } from "../vb/VbGrid";
import { Alert } from "./Modal";
import { PilihPusat, SambungBatal, tujuanPusat, useIzinPusat, type IsianPusat } from "./PilihPusat";

const namaPusat = (k: StatusKomputer) => k.kasir.namaPusat || k.kasir.pusat || "";

/** Kenapa komputer kasir ini belum bisa login, atau `null` bila Pusat siap (atau komputer ini bukan komputer kasir). */
export function masalahLogin(k: StatusKomputer | null): string | null {
  if (k?.mode !== "kasir") return null;
  const nama = namaPusat(k);
  switch (k.kasir.status) {
    case "ditolak":
      return `Komputer Pusat${nama ? ` (${nama})` : ""} tidak mengenali komputer ini lagi, jadi Anda belum bisa login. Biasanya karena KasirJet di sana baru dipasang ulang, atau Manager memutuskan komputer ini.`;
    case "terputus":
      return `${k.kasir.pesan || "Komputer Pusat tidak bisa dihubungi."}\nKalau KasirJet di sana baru dipasang ulang, sambungkan ulang komputer ini.`;
    case "versi-beda":
    case "perawatan":
      return k.kasir.pesan;
    default:
      return null;
  }
}

/** Kotak di kartu Login saat komputer kasir tidak bisa dipakai masuk: sebabnya, dan tombol untuk mengatasinya. */
export function MasalahPusat(props: { k: StatusKomputer; onSambungUlang: () => void }) {
  const { k } = props;
  const { versi, mengecek } = usePembaruan();
  const [err, setErr] = useState("");
  const beda = k.kasir.status === "versi-beda";
  useEffect(() => { if (beda) void bacaVersi(); }, [beda]);
  const pesan = masalahLogin(k);
  if (!pesan) return null;
  const pusatBaru = beda && !!versi && !!k.kasir.versiPusat && bandingVersi(k.kasir.versiPusat, versi) > 0;
  const perbarui = async () => {
    setErr("");
    if ((await cekPembaruan()) === "ada") bukaPembaruan();
    else setErr("Versi baru belum bisa diambil. Pastikan komputer ini tersambung ke internet, lalu coba lagi.");
  };
  return (
    <div role="status" data-slot="masalah-pusat" className="flex flex-col gap-2.5 rounded-md border border-warning/40 bg-warning/15 p-3 text-xs text-foreground">
      <div className="flex items-start gap-2.5">
        <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 flex-none text-warning" />
        <p className="whitespace-pre-line">{pesan}</p>
      </div>
      {err && <p role="alert" className="font-medium">{err}</p>}
      {pusatBaru && (
        <Button type="button" variant="outline" className="h-9 w-full bg-card text-xs font-semibold" disabled={mengecek} onClick={() => void perbarui()}>
          {mengecek ? "Mencari versi baru…" : "Perbarui KasirJet"}
        </Button>
      )}
      {k.kasir.status !== "perawatan" && (
        <Button type="button" variant="outline" className="h-9 w-full bg-card text-xs font-semibold" onClick={props.onSambungUlang}>Sambungkan ulang ke Pusat</Button>
      )}
    </div>
  );
}

/**
 * Menyambungkan ulang komputer kasir dari layar Login, sebelum ada yang masuk (rancangan 5.7). Sambungan lama baru diganti
 * setelah Pusat menerima komputer ini, jadi menutup dialog atau gagal menyambung tidak mengubah apa pun.
 */
export function SambungUlang(props: { k: StatusKomputer; onTutup: () => void; onSelesai: () => void }) {
  const [n, setN] = useState<IsianPusat>({ nama: props.k.kasir.pusat ?? "", kode: "" });
  const izin = useIzinPusat(() => setN((s) => ({ ...s, nama: s.manual ? s.nama : s.dipilih?.namaKomputer ?? s.nama, manual: true })));
  const msg = useMsgBox();
  const [err, setErr] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const tutupNanti = useRef(false);
  const pesanRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (err) pesanRef.current?.scrollIntoView({ block: "nearest" }); }, [err]);
  const nama = namaPusat(props.k) || "yang lama";

  const sambung = async () => {
    if (sibuk) return;
    setSibuk(true);
    setErr("");
    try {
      const t = tujuanPusat(n);
      await kasir.sambungUlang(t.nama, t.alamat);
      if (t.kode) await kasir.sambung(t.kode); else await izin.minta(t.nama);
      await muatStatusPusat();
      toast.success("Komputer ini sudah tersambung lagi ke Pusat. Silakan login.");
      props.onSelesai();
      return;
    } catch (e) {
      await kasir.batalSambungUlang().catch(() => undefined);
      await muatStatusPusat();
      if (tutupNanti.current) { props.onTutup(); return; }
      if (!(e instanceof SambungBatal)) setErr(errText(e));
    }
    setSibuk(false);
  };
  // Selama menyambung, sambungan lama dikembalikan dulu, baru dialognya ditutup.
  const tutup = () => { if (sibuk) { tutupNanti.current = true; izin.batalkan(); } else props.onTutup(); };

  const aturUlang = async () => {
    setSibuk(true);
    setErr("");
    try {
      await kasir.aturUlang();
    } catch (e) {
      setErr(errText(e));
      setSibuk(false);
      void muatStatusPusat();
      return;
    }
    try {
      if (await bukaUlangAplikasi()) return;
      await muatStatusPusat();
      props.onSelesai();
    } catch {
      setErr("Komputer ini sudah diatur ulang. Tutup KasirJet, lalu buka lagi.");
    }
  };
  const tanyaAturUlang = () => msg.confirm(
    `Komputer ini akan berhenti memakai Pusat ${nama}, lalu KasirJet terbuka lagi seperti baru dipasang.\n\nBarang, stok, dan transaksi di Pusat tidak terhapus, tetapi tidak tampil di komputer ini sampai Anda menyambungkannya lagi. Kalau komputer ini dulu pernah menyimpan data toko sendiri, data lama itu yang tampil.`,
    () => void aturUlang(), "Atur Ulang Komputer Ini", undefined, "Ya, atur ulang",
  );

  return (
    <>
      <ModalFrame title="Sambungkan Ulang ke Pusat" width={520} onClose={tutup}
        footer={<>
          <Button type="button" variant="outline" className="h-9 min-w-20 text-xs font-medium" onClick={tutup}>
            <span>Tutup</span><Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" autoFocus disabled={sibuk} className="h-9 min-w-28 text-xs font-semibold" onClick={() => void sambung()}>Sambungkan</Button>
        </>}>
        <div className="flex flex-col gap-4 text-sm" data-form="SambungUlang"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.defaultPrevented && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); void sambung(); } }}>
          {!izin.menunggu && <p>Di komputer Pusat, buka KasirJet dan masuk sebagai Manager. Lalu di sini, pilih komputer Pusat itu dan tekan <strong>Sambungkan</strong>.</p>}
          <PilihPusat id="su" nilai={n} onUbah={setN} langsungCari disabled={sibuk} menunggu={izin.menunggu} onBatal={izin.batalkan} />
          {err && <div ref={pesanRef}><Alert>{err}</Alert></div>}
          {!izin.menunggu && (
            <div className="flex flex-col items-start gap-2 border-t border-border pt-3 text-xs">
              <p>Toko Anda tidak memakai Pusat itu lagi? Atur ulang komputer ini untuk memilih lagi cara memakai KasirJet, misalnya hanya di komputer ini.</p>
              <Button type="button" variant="outline" disabled={sibuk} className="h-8 bg-card text-xs font-medium text-destructive" onClick={tanyaAturUlang}>Atur ulang komputer ini</Button>
            </div>
          )}
        </div>
      </ModalFrame>
      {msg.node}
    </>
  );
}
