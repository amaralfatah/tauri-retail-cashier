import { useEffect, useState } from "react";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { api, Row } from "../api";
import { dashApi } from "../api/dashboard";
import { HARI_TUNDAAN, orderApi } from "../api/order";
import { addDays, rp, today } from "../format";
import { puncakSumbu, ringkasSumbu } from "../lib/sumbu";
import { type DaftarAwal, useApp } from "../appContext";
import { getLocal } from "./localSettings";
import { DEFAULT_CAPTION } from "../vb/shell";
import { IkonMenu, type NamaIkon } from "../components/IkonMenu";
import { Batang } from "../components/Merek";
import { Dashboard } from "./Dashboard";
import { PindahLama, pindahLamaDitutup, tutupPindahLama } from "./PindahLama";
import { lamaApi } from "../api/keuangan";
import { bukaPembaruan, tutupNotice, usePembaruan } from "../lib/pembaruan";

type Harian = { tgl: string; total: number };
type Ringkasan = { jual: number | null; harian: Harian[]; struk: number | null; pending: number | null; barang: number | null; menipis: number | null; piutang: number | null };
const KOSONG: Ringkasan = { jual: null, harian: [], struk: null, pending: null, barang: null, menipis: null, piutang: null };
const ok = <T,>(p: Promise<T>) => p.then((v) => v, () => null);

/** Penjualan 14 hari terakhir dan hari ini. Backend hanya mengirim hari yang ada penjualannya, jadi hari toko tutup diisi 0. */
function susunHarian(d: Row, hariIni: string): Harian[] {
  const total = new Map((Array.isArray(d.penjualan15) ? d.penjualan15 : []).map((r: Row) => [String(r.tgl).slice(0, 10), Number(r.total) || 0]));
  total.set(hariIni, Number(d.hari_jual) || 0);
  return Array.from({ length: 15 }, (_, i) => addDays(hariIni, i - 14)).map((tgl) => ({ tgl, total: Number(total.get(tgl)) || 0 }));
}

/** Ringkasan hari ini untuk kartu di Beranda. Bagian yang gagal dimuat tetap null dan tampil "–". */
function useRingkasan(aktif: boolean) {
  const [r, setR] = useState<Ringkasan>(KOSONG);
  useEffect(() => {
    if (!aktif) return;
    let batal = false;
    const hariIni = today();
    void Promise.all([
      ok(dashApi.data(hariIni)),
      ok(api.listTransaksi("TJ", hariIni, hariIni)),
      ok(orderApi.listPending(addDays(hariIni, -HARI_TUNDAAN), hariIni)),
      ok(api.barangRingkas()),
      ok(dashApi.notifikasi(hariIni)),
    ]).then(([d, struk, pending, barang, notif]) => {
      if (batal) return;
      setR({
        jual: d ? Number(d.hari_jual) || 0 : null,
        harian: d ? susunHarian(d, hariIni) : [],
        struk: Array.isArray(struk) ? struk.length : null,
        pending: Array.isArray(pending) ? pending.length : null,
        barang: barang ? Number(barang.aktif) || 0 : null,
        menipis: barang ? Number(barang.menipis) || 0 : null,
        piutang: notif ? Number(notif.piutang_jatuh_tempo) || 0 : null,
      });
    });
    return () => { batal = true; };
  }, [aktif]);
  return r;
}

/**
 * Penjualan 15 hari di panel angka: batang biru, dan hari ini putih. Garis dan angka di kiri menunjukkan ukurannya,
 * nama hari dan tanggalnya di bawah, dan angka lengkap satu hari muncul saat batangnya ditunjuk.
 */
function GrafikHarian(props: { data: Harian[]; className?: string }) {
  const n = props.data.length;
  const puncak = puncakSumbu(Math.max(...props.data.map((b) => b.total)));
  const tgl = (t: string, isi: Intl.DateTimeFormatOptions) => new Date(`${t}T00:00`).toLocaleDateString("id-ID", isi);
  const lengkap = (b: Harian) => tgl(b.tgl, { weekday: "long", day: "numeric", month: "long" });
  const tertinggi = props.data.reduce((a, b) => (b.total > a.total ? b : a));
  const kolom = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  return (
    <div role="img" aria-label={`Grafik penjualan 15 hari terakhir. Tertinggi Rp ${rp(tertinggi.total)} pada ${lengkap(tertinggi)}.`}
      className={cn("@container grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-3 text-xs", props.className)}>
      <div className="flex flex-col justify-between text-right text-display-foreground/75 tabular-nums">
        {[1, 0.5, 0].map((f) => <span key={f} className="-my-2.5 whitespace-nowrap">{ringkasSumbu(puncak * f)}</span>)}
      </div>
      <div className="relative min-h-0">
        <span className="absolute inset-0 border-t border-b border-t-display-foreground/18 border-b-display-foreground/45" />
        <span className="absolute inset-x-0 top-1/2 border-t border-display-foreground/18" />
        <div className="absolute inset-0 grid" style={kolom}>
          {props.data.map((b, i) => (
            <div key={b.tgl} className="group flex min-h-0 items-end justify-center">
              <div className={cn("relative w-3/5 max-w-14", i === n - 1 ? "bg-display-foreground" : "bg-batang group-hover:bg-[color-mix(in_oklab,var(--batang)_55%,var(--display-foreground))]")}
                style={{ height: b.total ? `max(2px, ${(b.total / puncak) * 100}%)` : 0 }} />
              {/* Tepat di atas batangnya, dan ditahan di tepi grafik supaya tidak terpotong. */}
              <div aria-hidden style={{ bottom: `min(${(b.total / puncak) * 100}% + 6px, 100% - 3rem)`, left: `clamp(0px, ${((i + 0.5) / n) * 100}% - 5.5rem, 100% - 11rem)` }}
                className="pointer-events-none absolute z-10 hidden w-44 rounded-md bg-popover py-1.5 text-center text-popover-foreground shadow-lg group-hover:block">
                <span className="block text-xs font-medium">{i === n - 1 ? "Hari ini" : lengkap(b)}</span>
                <span className="angka block text-lg leading-6">Rp {rp(b.total)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="col-start-2 grid pt-2 text-center leading-4" style={kolom}>
        {props.data.map((b, i) => (
          <span key={b.tgl} className={cn("flex flex-col whitespace-nowrap", i === n - 1 ? "font-bold" : "text-display-foreground/75")}>
            {/* Di panel yang sempit cukup tanggalnya, supaya nama harinya tidak saling menempel. */}
            {i === n - 1 && <span className="hidden @2xl:inline">Hari ini</span>}
            <span className={cn("@max-md:hidden", i === n - 1 && "@2xl:hidden")}>{tgl(b.tgl, { weekday: "short" })}</span>
            <span className="tabular-nums">{Number(b.tgl.slice(8, 10))}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ajakan satu baris di atas Home: memperbarui KasirJet, atau memindahkan data dari Toko Pro lama. */
function Ajakan(props: { slot: string; teks: string; tombol: string; onTombol: () => void; onNanti: () => void }) {
  return (
    <div className="flex flex-none flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md bg-background py-2 pr-2 pl-4 text-foreground" data-slot={props.slot}>
      <p className="text-xs font-medium">{props.teks}</p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="default" className="h-8 px-3 text-xs font-medium" onClick={props.onNanti}>Nanti saja</Button>
        <Button type="button" variant="outline" size="default" className="h-8 px-3 text-xs font-semibold" onClick={props.onTombol}>{props.tombol}</Button>
      </div>
    </div>
  );
}

/**
 * Layar Beranda KasirJet: kalau di Pengaturan Program pilihan Home = Dashboard, tampil Ringkasan Toko (Dashboard);
 * kalau Home = Home Background, tampil seperti mesin kasir: panel angka biru tua di kiri dan papan tombol putih di kanan,
 * keduanya sama tinggi di atas bingkai biru yang menyambung dengan header. Hal yang perlu diperhatikan ada di kaki panel angka.
 * Teksnya sengaja sedikit: semua pilihan lengkap dengan namanya sudah ada di menu atas.
 */
export function Home() {
  const [tutup, setTutup] = useState(false);
  const [bukaDash, setBukaDash] = useState(false);
  const { setting, user, go, setJudul } = useApp();
  const [ajakPindah, setAjakPindah] = useState(false);
  const [bukaPindah, setBukaPindah] = useState(false);
  const { baru: versiBaru, noticeDitutup } = usePembaruan();
  useEffect(() => {
    if (user.level !== "Manager" || pindahLamaDitutup()) return;
    lamaApi.cari().then((r) => { if (r.data_sekarang.barang === 0 && r.data_sekarang.transaksi === 0) setAjakPindah(true); }).catch(() => undefined);
  }, [user.level]);
  const tampilRingkasan = (getLocal("home") === "Dashboard" && !tutup) || bukaDash;
  const ringkas = useRingkasan(!tampilRingkasan);
  // Nama layar di status bar dan judul jendela ikut berganti, karena Ringkasan Toko dibuka di dalam Home.
  useEffect(() => { setJudul?.(tampilRingkasan ? "Ringkasan Toko" : DEFAULT_CAPTION.home); }, [tampilRingkasan, setJudul]);

  if (tampilRingkasan) {
    return <Dashboard onTutup={() => { setTutup(true); setBukaDash(false); }} />;
  }

  const isKasir = user.level === "Kasir";
  type Halaman = Parameters<typeof go>[0];
  const ke = (page: Halaman) => () => go(page);
  const pintasan: { nama: string; ikon: NamaIkon; buka: () => void }[] = isKasir
    ? [
        { nama: "Cek Harga", ikon: "cekHarga", buka: ke("katalog") },
        { nama: "Laporan", ikon: "lap", buka: ke("laporan") },
        { nama: "Panduan", ikon: "bantu", buka: ke("panduan") },
      ]
    : [
        { nama: "Data Barang", ikon: "inv", buka: ke("master") },
        { nama: "Cek Harga", ikon: "cekHarga", buka: ke("katalog") },
        { nama: "Pembelian", ikon: "beli", buka: ke("beli") },
        { nama: "Stok Opname", ikon: "opname", buka: ke("opname") },
        { nama: "Order Penjualan", ikon: "order", buka: ke("orderjual") },
        { nama: "Retur Penjualan", ikon: "retur", buka: ke("returjual") },
        { nama: "Cetak Barcode", ikon: "barcode", buka: ke("barcode") },
        { nama: "Ringkasan Toko", ikon: "ringkasan", buka: () => setBukaDash(true) },
      ];

  type Status = { judul: string; nilai: number | null; page: Halaman; daftar?: DaftarAwal; perlu?: boolean };
  const status: Status[] = [
    ...(isKasir ? [] : [
      { judul: "Stok menipis", nilai: ringkas.menipis, page: "master", daftar: ringkas.menipis ? "menipis" : undefined, perlu: true },
      { judul: "Piutang jatuh tempo", nilai: ringkas.piutang, page: "piutang", daftar: "jatuhtempo", perlu: true },
    ] as Status[]),
    { judul: "Transaksi ditunda", nilai: ringkas.pending, page: "jual", daftar: ringkas.pending ? "tundaan" : undefined },
  ];
  const memuat = ringkas.jual === null;
  const adaGrafik = !isKasir && ringkas.harian.some((b) => b.total > 0);
  // Toko yang belum punya barang belum bisa berjualan, jadi tombol utamanya mengisi barang, bukan membuka kasir.
  const belumAdaBarang = !isKasir && ringkas.barang === 0 && !ringkas.jual;

  const kemarin = ringkas.harian[ringkas.harian.length - 2]?.total;
  // Angka pendamping di kanan atas panel. Hanya angka yang benar-benar ada: toko yang baru buka tidak menampilkan "Kemarin 0".
  const pendamping = [
    ...(ringkas.struk ? [{ judul: "Struk", nilai: rp(ringkas.struk) }] : []),
    ...(!isKasir && kemarin ? [{ judul: "Kemarin", nilai: rp(kemarin) }] : []),
  ];

  return (
    <div className="tp-scroll flex h-full min-h-0 flex-col gap-3 bg-bingkai px-tepi py-tepi-atas font-sans text-foreground" data-form="FrmZHome">
      {versiBaru && noticeDitutup !== versiBaru.versi && (
        <Ajakan slot="ajak-perbarui" teks={`Versi baru ${versiBaru.versi} tersedia.`}
          tombol="Perbarui Sekarang" onTombol={bukaPembaruan} onNanti={tutupNotice} />
      )}
      {ajakPindah && (
        <Ajakan slot="ajak-pindah" teks="Pernah memakai Toko Pro lama? Pindahkan datanya ke sini."
          tombol="Pindahkan Data" onTombol={() => setBukaPindah(true)} onNanti={() => { tutupPindahLama(); setAjakPindah(false); }} />
      )}
      <div className="grid min-h-fit flex-1 grid-cols-[minmax(0,1fr)_minmax(15rem,28%)] gap-3 min-[1200px]:gap-4">
        <section className="flex min-w-0 flex-col overflow-hidden rounded-md bg-display text-display-foreground">
          <div className="relative isolate flex min-h-0 flex-1 flex-col gap-[clamp(0.75rem,3.2vh,1.75rem)] p-[clamp(1rem,2.6vh,1.5rem)]">
            {/* Tanpa grafik (Kasir, atau toko yang belum berjualan), panelnya memakai batang logo seperti layar Login supaya tidak kosong. */}
            {!adaGrafik && !memuat && <Batang className="absolute fill-[color-mix(in_oklab,var(--bingkai)_34%,var(--display))]" />}
            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0">
                {belumAdaBarang ? (
                  <>
                    <h1 className="font-heading text-3xl font-extrabold text-balance lg:text-4xl">Isi dulu barang yang Anda jual</h1>
                    <p className="mt-3 text-sm">Setelah itu Anda bisa mulai berjualan.</p>
                  </>
                ) : (
                  <>
                    <h1 className="text-sm font-semibold">Penjualan hari ini</h1>
                    <div className="angka mt-2 flex gap-1.5">
                      <span className="pt-[0.3em] text-xl leading-none">Rp</span>
                      <span className="text-[clamp(2.75rem,4.6vw,5rem)] leading-none">{ringkas.jual === null ? "–" : rp(ringkas.jual)}</span>
                    </div>
                  </>
                )}
                {!setting.alamat && !isKasir && (
                  // Kasir tidak bisa membuka Pengaturan, jadi tidak diberi pesan yang tidak bisa ia tindak lanjuti.
                  <p className="mt-3 text-xs">
                    Alamat toko belum diisi.{" "}
                    <button type="button" data-slot="home-isi-alamat" onClick={() => go("pengaturan")}
                      className="cursor-pointer rounded-xs font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-display-foreground">
                      Isi sekarang
                    </button>
                  </p>
                )}
              </div>
              {pendamping.length > 0 && (
                <dl className="flex shrink-0 text-right">
                  {pendamping.map((p) => (
                    <div key={p.judul} className="border-display-foreground/25 pl-5 not-first:ml-5 not-first:border-l">
                      <dt className="text-xs text-display-foreground/80">{p.judul}</dt>
                      <dd className="angka mt-1 text-2xl leading-none">{p.nilai}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {adaGrafik && (
              <div className="flex min-h-36 flex-1 flex-col gap-4">
                <h2 className="text-xs font-semibold">Penjualan 15 hari terakhir</h2>
                <GrafikHarian data={ringkas.harian} className="min-h-0 flex-1" />
              </div>
            )}
          </div>
          <div role="group" aria-label="Yang perlu diperhatikan" className="grid flex-none auto-cols-fr grid-flow-col divide-x divide-garis bg-background text-foreground">
            {status.map((k) => (
              <button key={k.judul} type="button" data-slot="home-status" onClick={() => go(k.page, undefined, k.daftar)}
                className="flex min-h-15 cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm leading-5 font-semibold outline-none transition-colors hover:bg-muted active:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset min-[1200px]:[@media(min-height:680px)]:min-h-20 max-[900px]:gap-2 max-[900px]:px-2 max-[900px]:text-xs">
                <span className={cn("angka grid h-10 min-w-10 shrink-0 place-items-center rounded-sm px-2 text-2xl leading-none", k.nilai && k.perlu ? "bg-warning text-warning-foreground" : "bg-muted")}>
                  {k.nilai === null ? "–" : rp(k.nilai)}
                </span>
                <span className="min-w-0 flex-1">{k.judul}</span>
                <ChevronRightIcon aria-hidden className="size-5 shrink-0 max-[900px]:hidden" />
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Pintasan" className="flex min-w-0 flex-col overflow-hidden rounded-md bg-background">
          <div className="p-3">
            {/* Tombol utama Home: satu-satunya yang biru penuh di papan tombol. */}
            <Button type="button" size="default" onClick={() => go(belumAdaBarang ? "master" : "jual")}
              className="h-14 w-full gap-3 font-heading text-base font-bold max-[900px]:gap-2 max-[900px]:text-sm min-[1200px]:text-lg [@media(min-height:680px)]:h-18 [@media(min-height:860px)]:h-22">
              <IkonMenu nama={belumAdaBarang ? "inv" : "jual"} className="size-6 min-[1200px]:size-7" />
              {belumAdaBarang ? "Isi Data Barang" : "Buka Kasir Penjualan"}
            </Button>
          </div>
          <div className={cn("grid flex-1 auto-rows-fr gap-px border-t border-garis bg-garis", !isKasir && "grid-cols-2")}>
            {pintasan.map((c) => (
              <button key={c.nama} type="button" data-slot="home-menu" onClick={c.buka}
                className="flex min-h-18 cursor-pointer flex-col items-center justify-center gap-2 bg-background px-2 py-2 text-center text-xs leading-4.5 font-semibold outline-none transition-colors hover:bg-muted active:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset min-[1200px]:text-sm min-[1200px]:leading-5">
                <IkonMenu nama={c.ikon} className="size-9 text-ikon-menu [@media(min-height:680px)]:size-11 [@media(min-height:860px)]:size-13" />
                {c.nama}
              </button>
            ))}
          </div>
        </section>
      </div>
      {bukaPindah && <PindahLama onClose={() => setBukaPindah(false)} />}
    </div>
  );
}
