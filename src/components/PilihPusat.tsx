import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheckIcon, Loader2Icon, RefreshCwIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { kasir, type PusatDitemukan } from "@/api/pusat";
import { tahanPantau } from "@/lib/statusPusat";
import { IkonMenu } from "./IkonMenu";

/** Pusat yang dituju komputer kasir: dipilih dari daftar, atau diketik sendiri (`manual`). */
export interface IsianPusat {
  nama: string;
  kode: string;
  dipilih?: PusatDitemukan | null;
  manual?: boolean;
}

/** Sedang menunggu Manager menekan Izinkan di Pusat. `angka` tampil sama di kedua komputer. */
export interface Menunggu { nama: string; angka: string }

/** Pengguna menekan Batal saat menunggu izin. Bukan kesalahan, jadi tidak perlu pesan. */
export class SambungBatal extends Error {}

const JEDA_TANYA_MS = 2000;
/** Berapa kali Pusat boleh tidak menjawab berturut-turut selama menunggu izin. */
const MAKS_GAGAL = 5;

/**
 * Minta izin ke Pusat yang dituju lalu tunggu jawabannya (rancangan 5.6). `minta` selesai saat tersambung dan melempar
 * `SambungBatal` atau pesan untuk pengguna bila tidak. Berhenti sendiri saat layarnya ditutup.
 */
export function useIzinPusat(onPerluKode: () => void) {
  const [menunggu, setMenunggu] = useState<Menunggu | null>(null);
  const giliran = useRef(0);
  useEffect(() => () => { giliran.current += 1; }, []);
  const batalkan = () => { giliran.current += 1; setMenunggu(null); };
  const minta = async (nama: string) => {
    const g = ++giliran.current;
    const batal = () => g !== giliran.current;
    let gagal = 0;
    const lepas = tahanPantau();
    try {
      for (let mulai = true; ; mulai = false) {
        const h = await kasir.mintaIzin(mulai);
        // Izin yang datang tepat saat Batal ditekan sudah tersimpan, jadi tetap dianggap tersambung.
        if (h.status === "tersambung") return;
        if (batal()) throw new SambungBatal();
        if (h.status === "menunggu") {
          gagal = 0;
          setMenunggu({ nama, angka: h.angka ?? "" });
        } else if (mulai || (h.status !== "tidak-terjangkau" && h.status !== "perawatan") || ++gagal > MAKS_GAGAL) {
          if (h.status === "perlu-kode") onPerluKode();
          throw new Error(h.pesan || "Pusat belum bisa dihubungi. Coba sambungkan lagi.");
        }
        await new Promise((r) => setTimeout(r, JEDA_TANYA_MS));
        if (batal()) throw new SambungBatal();
      }
    } finally {
      lepas();
      if (!batal()) setMenunggu(null);
    }
  };
  return { menunggu, minta, batalkan };
}

/** Enter di tombol dalam daftar menekan tombol itu, bukan tombol Sambungkan di kaki layar. */
const enterMilikTombol = (e: React.KeyboardEvent) => { if (e.key === "Enter") e.stopPropagation(); };

/** Pilih komputer Pusat dari daftar yang ditemukan di jaringan toko. Nama dan kode bisa diketik sendiri kalau tidak ada di daftar. */
export function PilihPusat(props: {
  /** Awalan `id` kotak isian, unik per layar. */
  id: string;
  nilai: IsianPusat;
  onUbah: (n: IsianPusat) => void;
  /** Cari begitu tampil. Kalau tidak, pengguna menekan Cari komputer Pusat. */
  langsungCari?: boolean;
  dariLama?: boolean;
  disabled?: boolean;
  menunggu: Menunggu | null;
  onBatal: () => void;
}) {
  const { id, nilai, menunggu } = props;
  const [daftar, setDaftar] = useState<PusatDitemukan[] | null>(null);
  const [mencari, setMencari] = useState(!!props.langsungCari);
  const terbaru = useRef(props);
  terbaru.current = props;
  const giliran = useRef(0);

  const cari = useCallback(async () => {
    const g = ++giliran.current;
    setMencari(true);
    let ada: PusatDitemukan[] = [];
    try { ada = (await kasir.cariPusat()) ?? []; } catch { /* sama dengan tidak ada: nama diketik sendiri */ }
    if (g !== giliran.current) return;
    setDaftar(ada);
    setMencari(false);
    // Selama mencari, pengguna bisa sudah memilih, mengetik sendiri, atau menekan Sambungkan.
    const { nilai: n, onUbah, disabled } = terbaru.current;
    if (n.manual || disabled) return;
    const sama = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const cocok = ada.find((p) => n.dipilih && sama(p.namaKomputer, n.dipilih.namaKomputer))
      ?? ada.find((p) => sama(p.namaKomputer, n.nama) || p.alamat === n.nama.trim())
      ?? (ada.length === 1 ? ada[0] : null);
    onUbah({ ...n, dipilih: cocok, manual: ada.length === 0 });
  }, []);
  const langsung = !!props.langsungCari;
  useEffect(() => {
    if (langsung) void cari();
    return () => { giliran.current += 1; };
  }, [langsung, cari]);

  if (menunggu) {
    return (
      <div className="flex flex-col gap-3 text-xs text-foreground" data-slot="menunggu-izin">
        <div role="status" className="flex items-start gap-2.5">
          <Loader2Icon className="mt-0.5 size-4 flex-none animate-spin text-primary" aria-hidden />
          <p>Menunggu izin dari <strong>{menunggu.nama}</strong>. Di komputer itu, masuk sebagai Manager, lalu tekan <strong>Izinkan</strong>.</p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md bg-display px-3 py-2 text-display-foreground">
          <span>Angka ini harus sama di kedua komputer</span>
          <span className="text-2xl font-bold tracking-[0.2em] tabular-nums" data-slot="angka-izin">{menunggu.angka}</span>
        </div>
        <div>
          <Button type="button" variant="outline" size="sm" className="h-8 bg-background px-3 text-xs font-medium" onKeyDown={enterMilikTombol} onClick={props.onBatal}>Berhenti menunggu</Button>
        </div>
      </div>
    );
  }

  const tombolCari = (
    <Button type="button" variant="outline" size="sm" disabled={mencari || props.disabled} className="h-8 gap-1.5 bg-background px-3 text-xs font-medium"
      onKeyDown={enterMilikTombol} onClick={() => void cari()}>
      <RefreshCwIcon className={cn(mencari && "animate-spin")} aria-hidden />
      <span>{daftar ? "Cari lagi" : "Cari komputer Pusat"}</span>
    </Button>
  );

  return (
    <div className="flex flex-col gap-3 text-xs text-foreground">
      {mencari && (
        <p role="status" className="flex items-center gap-2.5">
          <Loader2Icon className="size-4 flex-none animate-spin text-primary" aria-hidden />
          Mencari komputer Pusat di jaringan toko Anda…
        </p>
      )}
      {!mencari && daftar?.length === 0 && (
        <p role="status">Komputer Pusat belum ditemukan. Pastikan komputer itu menyala, KasirJet terbuka di sana, dan kabel atau Wi-Fi-nya tersambung. Lalu cari lagi, atau ketik namanya di bawah.</p>
      )}
      {!mencari && !!daftar?.length && (
        <div role="group" aria-label="Komputer Pusat yang ditemukan" className="flex flex-col gap-1.5">
          <p>{daftar.length === 1 ? "Komputer Pusat ditemukan:" : "Pilih komputer Pusat toko Anda:"}</p>
          {daftar.map((p) => {
            const aktif = !nilai.manual && nilai.dipilih?.namaKomputer === p.namaKomputer && nilai.dipilih.alamat === p.alamat;
            return (
              <button key={`${p.namaKomputer}|${p.alamat}`} type="button" data-slot="pilihan-pusat" aria-pressed={aktif} disabled={props.disabled}
                className={cn("flex min-h-11 items-center gap-3 rounded-md border bg-card px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  aktif ? "border-primary ring-1 ring-primary" : "border-isian hover:bg-muted")}
                onKeyDown={(e) => { if (!aktif) enterMilikTombol(e); }}
                onClick={() => props.onUbah({ ...nilai, dipilih: p, manual: false })}>
                <IkonMenu nama="pusat" className="size-6 text-ikon-menu" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{p.namaToko || p.namaKomputer}</span>
                  <span className="truncate text-muted-foreground">Komputer {p.namaKomputer}</span>
                </span>
                {aktif && <CircleCheckIcon className="size-5 flex-none text-primary" aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {tombolCari}
        {!nilai.manual && !mencari && (
          <Button type="button" variant="ghost" size="sm" disabled={props.disabled} className="h-8 px-3 text-xs font-medium"
            onKeyDown={enterMilikTombol} onClick={() => props.onUbah({ ...nilai, manual: true })}>Ketik nama komputer Pusat</Button>
        )}
      </div>
      {nilai.manual && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-nama`} className="text-xs font-medium text-foreground">Nama komputer Pusat</Label>
            <Input id={`${id}-nama`} value={nilai.nama} disabled={props.disabled} placeholder="Nama komputer atau alamatnya"
              onChange={(e) => props.onUbah({ ...nilai, nama: e.target.value })} className="h-8 border-isian bg-background text-xs" />
            <p className="text-muted-foreground">
              Nama dan alamatnya tampil di layar Komputer Pusat.
              {props.dariLama && nilai.nama ? " Kolom ini diisi dari pengaturan Toko Pro lama di komputer ini." : ""}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-kode`} className="text-xs font-medium text-foreground">Kode sambung (boleh dikosongkan)</Label>
            <Input id={`${id}-kode`} value={nilai.kode} disabled={props.disabled} placeholder="6 angka" inputMode="numeric" maxLength={8} autoComplete="off"
              onChange={(e) => props.onUbah({ ...nilai, kode: e.target.value })} className="h-8 w-40 border-isian bg-background text-xs tabular-nums" />
            <p className="text-muted-foreground">Tanpa kode, Manager perlu menekan Izinkan di komputer Pusat.</p>
          </div>
        </>
      )}
    </div>
  );
}

/** Pusat yang akan disambungkan menurut isian. Melempar pesan untuk pengguna bila belum lengkap. */
export function tujuanPusat(n: IsianPusat): { nama: string; alamat?: string; kode?: string } {
  if (!n.manual) {
    if (!n.dipilih) throw new Error("Komputer Pusat belum dipilih. Tunggu daftarnya muncul, atau ketik nama komputer Pusat.");
    return { nama: n.dipilih.namaKomputer, alamat: n.dipilih.alamat };
  }
  const nama = n.nama.trim();
  if (!nama) throw new Error("Nama komputer Pusat belum diisi. Ketik nama atau alamat komputer Pusat.");
  return { nama, kode: n.kode.replace(/\D/g, "") || undefined };
}
