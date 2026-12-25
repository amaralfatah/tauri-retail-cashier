import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Kbd } from "@/components/ui/kbd";
import { kasir, lama, pusat, type DeteksiLama, type RingkasanPindah } from "@/api/pusat";
import { hurufDrive, lokasiAwal, type DataToko } from "@/api/lokasi";
import { errText } from "../api";
import { DaftarDataToko } from "../components/DaftarDataToko";
import { LatarMerek } from "../components/Merek";
import { Alert } from "../components/Modal";
import { PilihanPeran, terapkanPeran, type IsianPeran } from "../components/PilihanPeran";
import { SambungBatal, useIzinPusat } from "../components/PilihPusat";
import { tandaiFotoLama } from "../lib/fotoLama";
import { muatStatusPusat, useStatusPusat } from "../lib/statusPusat";
import { lupakanPengaturanLama, pilihanDiganti, terapkanPengaturanLama } from "./localSettings";

/** Penanda: Toko Pro lama sudah dikonfirmasi sebagai komputer kasir dan sedang menunggu Pusat siap (rancangan 8.5). */
const KUNCI_MENUNGGU = "tokopro.menungguPusat";
const simpanTanda = (a: boolean) => { try { if (a) localStorage.setItem(KUNCI_MENUNGGU, "1"); else localStorage.removeItem(KUNCI_MENUNGGU); } catch { /* penyimpanan tidak tersedia */ } };
const adaTanda = () => { try { return localStorage.getItem(KUNCI_MENUNGGU) === "1"; } catch { return false; } };

const angka = (n: number) => n.toLocaleString("id-ID");

/** Berapa lama layar "menunggu Pusat" boleh diam sebelum menawarkan jalan lain (rancangan 8.1). */
const MASA_TUNGGU_PUSAT_MS = 45_000;
/** Cermin `MAKS_TERIMA_OTOMATIS` di Rust: komputer kasir yang diterima tanpa kode dalam satu masa terima. */
const MAKS_OTOMATIS = 10;

/** Nasib pengaturan Toko Pro lama: dipakai, sudah dipakai sebelumnya, atau tidak bisa dibaca. */
type NasibPengaturan = { status: "dipakai" | "sebelumnya" | "gagal"; diganti: string[] };

/** Baca pengaturan lama dan terapkan. Yang dilaporkan hanya yang benar-benar terjadi, termasuk pilihan yang diganti. */
async function pakaiPengaturanLama(peran: "pusat" | "kasir"): Promise<{ kv: Record<string, string>; fotoFolder: string | null; nasib: NasibPengaturan }> {
  let p: Awaited<ReturnType<typeof lama.pengaturan>> = { ada: false };
  try { p = await lama.pengaturan(); } catch { /* dilaporkan sebagai tidak bisa dibaca */ }
  if (!p.ada) return { kv: {}, fotoFolder: null, nasib: { status: "gagal", diganti: [] } };
  const kv = p.nilai ?? {};
  const diganti = pilihanDiganti(kv, peran).map((d) => `${d.nama} menjadi ${d.jadi} (dulu ${d.dulu || "kosong"})`);
  const terapan = terapkanPengaturanLama(kv, peran);
  return { kv, fotoFolder: p.fotoFolder ?? null, nasib: terapan ? { status: "dipakai", diganti } : { status: "sebelumnya", diganti: [] } };
}

/** Kalimat ringkasan yang jujur tentang pengaturan struk dan kasir dari Toko Pro lama. */
function kalimatPengaturan(n: NasibPengaturan): string {
  if (n.status === "gagal") return "Pengaturan struk dan kasir dari Toko Pro lama belum bisa dibaca, jadi komputer ini memakai pengaturan bawaan. Atur di menu Pengaturan.";
  if (n.status === "sebelumnya") return "Pengaturan struk dan kasir dari Toko Pro lama sudah dipindahkan sebelumnya.";
  return n.diganti.length > 0
    ? "Pengaturan struk dan kasir dari Toko Pro lama sudah dipakai di sini. Sebagian pilihan lama tidak ada lagi di KasirJet, jadi diganti. Periksa di menu Pengaturan."
    : "Pengaturan struk dan kasir dari Toko Pro lama sudah dipakai di sini.";
}

type Layar =
  | { jenis: "memuat" }
  | { jenis: "pilihan" }
  | { jenis: "data-ada"; data: DataToko[] }
  | { jenis: "konfirmasi"; peran: "pusat" | "kasir"; pusat: string | null; folder: string; lokasiData?: string | null }
  | { jenis: "tunggu-tutup"; folder: string }
  | { jenis: "pindah" }
  | { jenis: "ringkasan-pusat"; hasil: RingkasanPindah; pengaturan: NasibPengaturan; sisa: string[] }
  | { jenis: "menunggu-pusat"; pusat: string; perawatan: boolean }
  | { jenis: "ringkasan-kasir"; pusat: string; pengaturan: NasibPengaturan; sisa: string[] };

/** Kerangka satu kartu di tengah layar, sama untuk semua langkah. */
export function Kartu(props: { judul: string; atas?: string; children: ReactNode; kaki?: ReactNode; label?: string }) {
  return (
    <LatarMerek className="overflow-auto p-4">
      <div role="dialog" aria-modal="true" aria-label={props.label ?? props.judul}
        className="vb-modern flex max-h-full w-[520px] max-w-full flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl">
        <div className="flex flex-col gap-1 border-b border-border px-5 pt-4 pb-3">
          <div className="text-xs font-medium text-muted-foreground">{props.atas || "KasirJet"}</div>
          <h1 className="text-base font-bold">{props.judul}</h1>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-auto p-5 text-sm">{props.children}</div>
        {props.kaki && <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">{props.kaki}</div>}
      </div>
    </LatarMerek>
  );
}

const Sedang = (props: { children: ReactNode }) => (
  <div className="flex items-start gap-3" role="status">
    <Loader2Icon className="mt-0.5 size-4 flex-none animate-spin text-primary" aria-hidden />
    <div className="flex flex-col gap-1">{props.children}</div>
  </div>
);

const Daftar = (props: { butir: string[] }) => (
  <ul className="flex list-disc flex-col gap-1.5 pl-5 text-xs text-foreground">{props.butir.map((b) => <li key={b}>{b}</li>)}</ul>
);

/** Hal yang benar-benar perlu ditindaklanjuti pengguna setelah pindah (foto, izin Windows, atau pilihan lama yang diganti). */
function daftarSisa(tidakCocok: number, gagal: number, izinGagal = false, nasib?: NasibPengaturan, lokasiGagal = false): string[] {
  const s: string[] = [];
  if (lokasiGagal) s.push("Data toko belum bisa disimpan di luar drive Windows. Coba pindahkan nanti di Pengaturan, Pengaturan Database.");
  for (const d of nasib?.diganti ?? []) s.push(`${d.charAt(0).toUpperCase()}${d.slice(1)}, karena pilihan lamanya tidak ada lagi di KasirJet.`);
  if (izinGagal) s.push("Komputer kasir belum bisa tersambung karena Windows belum mengizinkannya. Buka Pengaturan, Alat Bantu, Komputer Pusat, tekan Beri izin, lalu pilih Ya. Kalau Windows meminta kata sandi administrator, minta bantuan orang yang memasang komputer ini.");
  if (tidakCocok > 0) s.push(`Ada ${angka(tidakCocok)} foto yang namanya tidak sama dengan kode barang mana pun, jadi tidak ikut pindah. Foto itu tetap ada di folder Toko Pro lama.`);
  if (gagal > 0) s.push(`${angka(gagal)} foto tidak bisa disalin karena rusak atau lebih dari 10 MB.`);
  return s;
}

/** Layar pertama pada instalasi baru, sebelum layar login (rancangan 7.1 dan bab 8). Pilihan bawaannya Hanya di komputer ini. */
export function PilihanAwal(props: { namaUsaha?: string; onSelesai: () => void }) {
  const { komputer } = useStatusPusat();
  const [layar, setLayar] = useState<Layar>({ jenis: "memuat" });
  const [n, setN] = useState<IsianPeran>({ mode: "tunggal", nama: komputer?.kasir.pusat ?? "", kode: "" });
  const izin = useIzinPusat(() => setN((s) => ({ ...s, nama: s.manual ? s.nama : s.dipilih?.namaKomputer ?? s.nama, manual: true })));
  const [dariLama, setDariLama] = useState(false);
  const [err, setErr] = useState("");
  // Isian Sambungkan ke Pusat bisa lebih tinggi dari jendelanya, jadi pesan di bawahnya digulirkan sampai terlihat.
  const pesanRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (err) pesanRef.current?.scrollIntoView({ block: "nearest" }); }, [err]);
  const [info, setInfo] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [kemajuan, setKemajuan] = useState("");
  /** Folder di luar drive Windows yang disarankan untuk toko baru, dan apakah pengguna memakainya. */
  const [saran, setSaran] = useState<string | null>(null);
  const [pakaiSaran, setPakaiSaran] = useState(true);
  const [dipilih, setDipilih] = useState("");
  /** Mencari data toko di drive yang penuh bisa memakan beberapa detik; beri tahu kalau tidak langsung selesai. */
  const [lamaMencari, setLamaMencari] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setLamaMencari(true), 800); return () => window.clearTimeout(t); }, []);
  /** Layar "menunggu Pusat" sudah lama diam: tawarkan menjadikan komputer ini Pusat. */
  const [lamaMenunggu, setLamaMenunggu] = useState(false);
  const hidup = useRef(true);
  /** Naik setiap layar berganti atau ditinggalkan, supaya pengulangan di layar lama berhenti. */
  const giliran = useRef(0);
  /** Tempat data toko akan disimpan setelah diambil dari Toko Pro lama, untuk kartu konfirmasi yang tampil lagi bila pengambilannya gagal. */
  const tujuanLama = useRef<string | null>(null);

  useEffect(() => { hidup.current = true; return () => { hidup.current = false; giliran.current += 1; }; }, []);

  const keAturSendiri = useCallback((pusatLama?: string | null) => {
    giliran.current += 1;
    simpanTanda(false);
    if (pusatLama) { setN((s) => ({ ...s, nama: s.nama || pusatLama })); setDariLama(true); }
    setErr("");
    setLayar({ jenis: "pilihan" });
  }, []);

  /** Cari Toko Pro lama di komputer ini. Tidak ada: pilihan biasa. */
  const cariLama = useCallback(async (batal: () => boolean) => {
    let d: DeteksiLama = { ada: false };
    try { d = await lama.deteksi(); } catch { /* tanpa Toko Pro lama: pilihan biasa */ }
    if (batal()) return;
    if (d.ada && d.peran !== "tidakJelas") {
      tujuanLama.current = d.lokasiData ?? null;
      setLayar({ jenis: "konfirmasi", peran: d.peran, pusat: d.pusat, folder: d.folder, lokasiData: d.lokasiData });
      return;
    }
    const nama = await kasir.namaLama().catch(() => null);
    if (batal()) return;
    if (nama) { setN((s) => (s.nama ? s : { ...s, nama })); setDariLama(true); }
    setLayar({ jenis: "pilihan" });
  }, []);

  // Data KasirJet yang sudah ada (mis. setelah Windows dipasang ulang) ditawarkan lebih dulu, lalu Toko Pro lama. Kasir yang sudah dikonfirmasi tetapi Pusatnya belum siap langsung menunggu lagi.
  useEffect(() => {
    let batal = false;
    (async () => {
      const pusatSekarang = komputer?.mode === "kasir" ? komputer.kasir.pusat : null;
      if (pusatSekarang && adaTanda()) {
        setN((s) => ({ ...s, mode: "kasir", nama: pusatSekarang }));
        setLayar({ jenis: "menunggu-pusat", pusat: pusatSekarang, perawatan: false });
        return;
      }
      const l = await lokasiAwal.cari().catch(() => null);
      if (batal) return;
      setSaran(l?.saran ?? null);
      if (l?.data.length) {
        setDipilih(l.data[0].folder);
        setLayar({ jenis: "data-ada", data: l.data });
        return;
      }
      await cariLama(() => batal);
    })();
    return () => { batal = true; };
    // Hanya saat layar ini dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLamaMenunggu(false);
    if (layar.jenis !== "menunggu-pusat" || layar.perawatan) return;
    const t = window.setTimeout(() => setLamaMenunggu(true), MASA_TUNGGU_PUSAT_MS);
    return () => window.clearTimeout(t);
  }, [layar]);

  // Kemajuan pengambilan data lama.
  useEffect(() => {
    if (layar.jenis !== "pindah") return;
    let lepas: (() => void) | null = null;
    let batal = false;
    void lama.pantauKemajuan((p) => setKemajuan(p.nama ? `${p.nama} (${p.ke} dari ${p.dari})` : "")).then((f) => { if (batal) f(); else lepas = f; }).catch(() => undefined);
    return () => { batal = true; lepas?.(); };
  }, [layar.jenis]);

  /** Pusat: tunggu Toko Pro lama ditutup, lalu ambil data (rancangan 8.2). */
  const mulaiPusat = useCallback(async (folder: string, paksa = false) => {
    const g = ++giliran.current;
    setErr("");
    for (;;) {
      let terbuka = false;
      try { terbuka = await lama.terbuka(folder); } catch { /* anggap sudah tertutup; Rust memeriksa lagi */ }
      if (g !== giliran.current) return;
      if (!terbuka) break;
      setLayar({ jenis: "tunggu-tutup", folder });
      await new Promise((r) => setTimeout(r, 2000));
      if (g !== giliran.current) return;
    }
    setKemajuan("");
    setLayar({ jenis: "pindah" });
    try {
      const hasil = await lama.pusatMulai(paksa);
      const { nasib } = await pakaiPengaturanLama("pusat");
      await muatStatusPusat();
      if (g !== giliran.current) return;
      setLayar({ jenis: "ringkasan-pusat", hasil, pengaturan: nasib, sisa: daftarSisa(hasil.foto.tidakCocok, hasil.foto.gagal, !!hasil.izinWindows, nasib, !!hasil.galatLokasi) });
    } catch (e) {
      if (g !== giliran.current) return;
      setErr(errText(e));
      setLayar({ jenis: "konfirmasi", peran: "pusat", pusat: null, folder, lokasiData: tujuanLama.current });
    }
  }, []);

  /** Kasir: simpan Pusat dan pengaturan lama, lalu menyambung sendiri tanpa kode sampai Pusat siap (rancangan 8.5). */
  const mulaiKasir = useCallback(async (namaPusat: string) => {
    const g = ++giliran.current;
    setErr("");
    setSibuk(true);
    let nasib: NasibPengaturan = { status: "gagal", diganti: [] };
    try {
      await pusat.awalPilih("kasir", namaPusat);
      simpanTanda(true);
      const baca = await pakaiPengaturanLama("kasir");
      nasib = baca.nasib;
      if (baca.fotoFolder) tandaiFotoLama();
    } catch (e) {
      setSibuk(false);
      setErr(errText(e));
      return;
    }
    setSibuk(false);
    let perawatan = false;
    setLayar({ jenis: "menunggu-pusat", pusat: namaPusat, perawatan });
    for (;;) {
      let h: Awaited<ReturnType<typeof lama.tungguPusat>> = { status: "menunggu" };
      try { h = await lama.tungguPusat(); } catch { /* coba lagi */ }
      if (g !== giliran.current) return;
      if (h.status === "tersambung") {
        simpanTanda(false);
        await muatStatusPusat();
        if (g !== giliran.current) return;
        setLayar({ jenis: "ringkasan-kasir", pusat: namaPusat, pengaturan: nasib, sisa: daftarSisa(0, 0, false, nasib) });
        return;
      }
      if (h.status === "perlu-kode") {
        simpanTanda(false);
        setN({ mode: "kasir", nama: namaPusat, kode: "" });
        setDariLama(true);
        setInfo(`Komputer ${namaPusat} perlu izin dari Manager. Tekan Sambungkan, lalu minta Manager menekan Izinkan di komputer itu.`);
        setLayar({ jenis: "pilihan" });
        return;
      }
      if ((h.status === "perawatan") !== perawatan) {
        perawatan = h.status === "perawatan";
        setLayar({ jenis: "menunggu-pusat", pusat: namaPusat, perawatan });
      }
      await new Promise((r) => setTimeout(r, 5000));
      if (g !== giliran.current) return;
    }
  }, []);

  /** Komputer ini ternyata tempat data toko (mis. nama atau alamatnya berubah): jalankan alur Pusat walau dianggap kasir. */
  const jadikanPusat = async () => {
    if (sibuk) return;
    setErr("");
    let d: DeteksiLama = { ada: false };
    try { d = await lama.deteksi(); } catch { /* ditangani di bawah */ }
    if (!d.ada) {
      setErr("Toko Pro lama tidak ditemukan di komputer ini, jadi data toko tidak bisa diambil. Pilih Atur sendiri.");
      return;
    }
    simpanTanda(false);
    // Pengaturan lama tadi dipakai sebagai kasir; pakai lagi sebagai Pusat supaya pengaturan cadangan ikut.
    lupakanPengaturanLama();
    await mulaiPusat(d.folder, true);
  };

  const lanjut = async () => {
    if (sibuk) return;
    setSibuk(true);
    setErr("");
    setInfo("");
    try {
      if (saran && pakaiSaran && n.mode !== "kasir") {
        try { await lokasiAwal.simpan(); } catch {
          setPakaiSaran(false);
          setErr(`Data toko belum bisa disimpan di ${saran}. Tekan Lanjut untuk menyimpannya di drive Windows dulu. Anda bisa memindahkannya nanti di Pengaturan, Pengaturan Database.`);
          return;
        }
      }
      await terapkanPeran(n, true, izin.minta);
      props.onSelesai();
    } catch (e) {
      if (!(e instanceof SambungBatal)) setErr(errText(e));
    } finally {
      setSibuk(false);
    }
  };

  /** Pakai data toko yang ditemukan. Komputer yang dulu Pusat jadi Pusat lagi, jadi Windows bisa meminta izin. */
  const pakaiData = async () => {
    if (sibuk || !dipilih) return;
    setSibuk(true);
    setErr("");
    try {
      await lokasiAwal.pakai(dipilih);
      await muatStatusPusat();
      props.onSelesai();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setSibuk(false);
    }
  };

  if (layar.jenis === "memuat") {
    return lamaMencari ? (
      <Kartu judul="Menyiapkan KasirJet"><Sedang><p>Kami sedang mencari data toko di komputer ini. Tunggu sebentar.</p></Sedang></Kartu>
    ) : null;
  }

  if (layar.jenis === "data-ada") {
    return (
      <Kartu judul="Kami menemukan data toko Anda di komputer ini" label="Pakai data toko yang sudah ada"
        kaki={<>
          <Button type="button" variant="outline" className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => { setErr(""); void cariLama(() => !hidup.current); }}>Jangan pakai data ini</Button>
          <Button type="button" autoFocus className="h-8 min-w-28 text-xs font-semibold" disabled={sibuk || !dipilih} onClick={() => void pakaiData()}>
            <span>Pakai data ini</span><Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
          </Button>
        </>}>
        <p>Barang, transaksi, pelanggan, dan foto Anda masih tersimpan. Anda bisa langsung memakainya tanpa restore, dan masuk dengan nama pengguna yang sama.</p>
        <DaftarDataToko data={layar.data} dipilih={dipilih} onPilih={setDipilih} disabled={sibuk} />
        <p className="text-xs text-foreground">Pengaturan printer disimpan di Windows, jadi periksa lagi di menu Pengaturan. Kalau Windows bertanya apakah KasirJet boleh menerima komputer kasir, pilih <strong>Ya</strong>.</p>
        {err && <Alert>{err}</Alert>}
      </Kartu>
    );
  }

  if (layar.jenis === "konfirmasi") {
    const l = layar;
    if (l.peran === "pusat") {
      return (
        <Kartu judul="Kami menemukan Toko Pro lama di komputer ini" atas={props.namaUsaha} label="Pindah dari Toko Pro lama"
          kaki={<>
            <Button type="button" variant="outline" className="h-8 text-xs font-semibold" onClick={() => keAturSendiri()}>Atur sendiri</Button>
            <Button type="button" autoFocus className="h-8 min-w-28 text-xs font-semibold" onClick={() => void mulaiPusat(l.folder)}>
              <span>Mulai</span><Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
            </Button>
          </>}>
          <p>Komputer ini adalah tempat data toko Anda. KasirJet akan mengambil data barang, transaksi, pelanggan, dan pengguna dari Toko Pro lama, lalu menyiapkan komputer ini sebagai Pusat untuk komputer kasir lain.</p>
          <p><strong>Tutup dulu Toko Pro lama di semua komputer toko.</strong> Data di Toko Pro lama tidak diubah. Transaksi yang dibuat di Toko Pro lama setelah data diambil tidak ikut pindah.</p>
          {l.lokasiData && <p>Data toko akan disimpan di <strong className="break-all">{l.lokasiData}</strong>, supaya tidak ikut terhapus saat Windows dipasang ulang.</p>}
          <p>Setelah data pindah, Windows akan bertanya apakah KasirJet boleh menerima komputer kasir. Pilih <strong>Ya</strong>.</p>
          {err && <Alert>{err}</Alert>}
        </Kartu>
      );
    }
    const namaPusat = l.pusat ?? "";
    return (
      <Kartu judul="Kami menemukan Toko Pro lama di komputer ini." atas={props.namaUsaha} label="Pindah dari Toko Pro lama"
        kaki={<>
          <Button type="button" variant="outline" className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => keAturSendiri(namaPusat)}>Atur sendiri</Button>
          <Button type="button" autoFocus className="h-8 min-w-28 text-xs font-semibold" disabled={sibuk} onClick={() => void mulaiKasir(namaPusat)}>
            <span>Sambungkan</span><Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
          </Button>
        </>}>
        <p>Komputer ini adalah komputer kasir yang tersambung ke <strong>{namaPusat}</strong>. KasirJet akan tersambung ke komputer yang sama, dan memakai pengaturan struk dan kasir yang sama dengan Toko Pro lama.</p>
        {err && <Alert>{err}</Alert>}
      </Kartu>
    );
  }

  if (layar.jenis === "tunggu-tutup") {
    return (
      <Kartu judul="Menunggu Toko Pro lama ditutup" atas={props.namaUsaha}
        kaki={<Button type="button" variant="outline" className="h-8 text-xs font-semibold" onClick={() => keAturSendiri()}>Atur sendiri</Button>}>
        <Sedang>
          <p>Toko Pro lama masih terbuka di komputer ini. Tutup Toko Pro lama, lalu KasirJet akan melanjutkan sendiri.</p>
        </Sedang>
      </Kartu>
    );
  }

  if (layar.jenis === "pindah") {
    return (
      <Kartu judul="Mengambil data dari Toko Pro lama" atas={props.namaUsaha}>
        <Sedang>
          <p>Tunggu sebentar dan jangan matikan komputer. Kalau datanya banyak, ini bisa memerlukan beberapa menit.</p>
          {kemajuan && <p className="text-xs text-muted-foreground">{kemajuan}</p>}
        </Sedang>
      </Kartu>
    );
  }

  if (layar.jenis === "ringkasan-pusat") {
    const { hasil, sisa, pengaturan } = layar;
    return (
      <Kartu judul="Komputer ini sudah jadi Pusat" atas={props.namaUsaha}
        kaki={<Button type="button" autoFocus className="h-8 min-w-28 text-xs font-semibold" onClick={props.onSelesai}><span>Mulai pakai</span><Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd></Button>}>
        <p>
          Data dari Toko Pro lama sudah pindah: {angka(hasil.barang)} barang, {angka(hasil.transaksi)} transaksi, dan {angka(hasil.pelanggan)} pelanggan.
          {hasil.foto.tersalin > 0 ? ` ${angka(hasil.foto.tersalin)} foto barang ikut pindah.` : ""}
        </p>
        <p>Data toko sekarang disimpan di <strong className="break-all">{hasil.lokasiData}</strong>.</p>
        <p>{kalimatPengaturan(pengaturan)}</p>
        <p className="text-xs text-muted-foreground">Komputer kasir lain bisa tersambung sendiri, tanpa izin Anda, sampai pukul 23.59 hari ini, atau sampai {MAKS_OTOMATIS} komputer sudah tersambung. Setelah itu, Manager perlu mengizinkan setiap komputer kasir baru. Di menu Komputer Pusat, Manager bisa menutup masa ini lebih awal dan memutuskan komputer yang tidak dikenal.</p>
        {hasil.galatServer && <Alert>{hasil.galatServer}</Alert>}
        {sisa.length > 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-xs font-semibold">Yang perlu Anda tahu</h2>
            <Daftar butir={sisa} />
          </div>
        )}
      </Kartu>
    );
  }

  if (layar.jenis === "menunggu-pusat") {
    const l = layar;
    return (
      <Kartu judul={`Menunggu komputer Pusat (${l.pusat})…`} atas={props.namaUsaha}
        kaki={<>
          <Button type="button" variant="outline" className="h-8 text-xs font-semibold" onClick={() => keAturSendiri(l.pusat)}>Atur sendiri</Button>
          {lamaMenunggu && !l.perawatan && (
            <Button type="button" className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => void jadikanPusat()}>Jadikan komputer ini Pusat</Button>
          )}
        </>}>
        <Sedang>
          {l.perawatan ? (
            <p>Komputer {l.pusat} sedang mengambil data dari Toko Pro lama. Tunggu sebentar.</p>
          ) : (
            <>
              <p>Pasang KasirJet di komputer {l.pusat}, lalu buka sekali. Komputer ini akan tersambung sendiri begitu {l.pusat} siap.</p>
              <p>Toko Pro lama di komputer {l.pusat} juga harus ditutup.</p>
            </>
          )}
        </Sedang>
        {lamaMenunggu && !l.perawatan && (
          <Alert kind="info">Komputer Pusat belum ditemukan. Kalau data toko ada di komputer ini, jadikan komputer ini Pusat.</Alert>
        )}
        {err && <Alert>{err}</Alert>}
      </Kartu>
    );
  }

  if (layar.jenis === "ringkasan-kasir") {
    const { pusat: namaPusat, sisa, pengaturan } = layar;
    return (
      <Kartu judul={`Komputer ini sudah tersambung ke ${namaPusat}`} atas={props.namaUsaha}
        kaki={<Button type="button" autoFocus className="h-8 min-w-28 text-xs font-semibold" onClick={props.onSelesai}><span>Mulai pakai</span><Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd></Button>}>
        <p>{kalimatPengaturan(pengaturan)}</p>
        {sisa.length > 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-xs font-semibold">Yang perlu Anda tahu</h2>
            <Daftar butir={sisa} />
          </div>
        )}
      </Kartu>
    );
  }

  return (
    <Kartu judul="Bagaimana KasirJet dipakai di toko Anda?" atas={props.namaUsaha} label="Cara memakai KasirJet"
      kaki={
        <Button type="button" variant="default" size="default" disabled={sibuk} className="h-8 min-w-28 text-xs font-semibold" onClick={() => void lanjut()}>
          <span>{n.mode === "kasir" ? "Sambungkan" : "Lanjut"}</span>
          <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
        </Button>
      }>
      <PilihanPeran nilai={n} onUbah={setN} dariLama={dariLama} disabled={sibuk} onEnter={() => void lanjut()} autoFocus menunggu={izin.menunggu} onBatal={izin.batalkan} />
      {saran && n.mode !== "kasir" && (
        <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-card p-3">
          <Checkbox className="mt-0.5" checked={pakaiSaran} disabled={sibuk} onCheckedChange={(v) => setPakaiSaran(!!v)} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold break-all text-foreground">Simpan data toko di {saran}</span>
            <span className="text-xs text-muted-foreground">Data di drive {hurufDrive(saran) || "ini"} tidak ikut terhapus saat Windows dipasang ulang.</span>
          </span>
        </label>
      )}
      {info && <Alert kind="info">{info}</Alert>}
      {err && <div ref={pesanRef}><Alert>{err}</Alert></div>}
      {komputer?.perluMulaiUlang && <Alert kind="info">Tutup lalu buka lagi KasirJet supaya pilihan ini berlaku.</Alert>}
    </Kartu>
  );
}
