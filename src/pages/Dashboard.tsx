import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { errText, Row } from "../api";
import { useApp } from "../appContext";
import { dashApi } from "../api/dashboard";
import { Alert } from "../components/Modal";
import { rp, today } from "../format";
import { puncakSumbu, ringkasSumbu } from "../lib/sumbu";

type Jenis = "Batang" | "Garis" | "Area";
const JENIS: Jenis[] = ["Batang", "Area", "Garis"];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const uang = (n: unknown) => `Rp ${rp(n)}`;
const num = (x: unknown) => Number(x) || 0;
/** Semua grafik satu warna: merah, kuning, dan hijau di aplikasi ini berarti bahaya, peringatan, dan berhasil. */
const WARNA = "var(--ring)";

interface Titik { label: string; value: number }

/** Grafik SVG pengganti MSChart: batang, garis, atau area. Lebarnya mengikuti kartu, jadi hurufnya tidak ikut melar. */
function Grafik(props: { judul: string; jenis: Jenis; data: Titik[] }) {
  const { jenis, data } = props;
  const wadah = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(440);
  useEffect(() => {
    if (!wadah.current) return;
    const o = new ResizeObserver(([e]) => { if (e.contentRect.width > 0) setW(Math.round(e.contentRect.width)); });
    o.observe(wadah.current);
    return () => o.disconnect();
  }, []);
  const h = 160;
  // Batang mengisi sampai tepi kanan; garis dan area menyisakan tempat setengah titik.
  const kiri = 50, bawah = 22, atas = 10, kanan = jenis === "Batang" ? 0 : 4;
  const pw = Math.max(10, w - kiri - kanan), ph = Math.max(10, h - atas - bawah);
  const max = puncakSumbu(Math.max(...data.map((d) => d.value), 0));
  const n = Math.max(1, data.length);
  const x = (i: number) => kiri + (jenis === "Batang" ? (i + 0.5) * (pw / n) : n === 1 ? pw / 2 : (i * pw) / (n - 1));
  const y = (v: number) => atas + ph - (v / max) * ph;
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 48))));
  const lebar = Math.min(48, Math.max(4, (pw / n) * 0.6));
  const garis = data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");
  return (
    <div ref={wadah} className="h-40 w-full">
    <svg width={w} height={h} className="dash-chart block font-sans text-2xs text-muted-foreground" role="img" aria-label={`Grafik ${props.judul}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={kiri} x2={w - kanan} y1={y(max * f)} y2={y(max * f)} stroke="var(--border)" />
          <text x={kiri - 6} y={y(max * f) + 3} textAnchor="end" fill="currentColor">{ringkasSumbu(max * f)}</text>
        </g>
      ))}
      {jenis === "Batang" && data.map((d, i) => (
        <rect key={i} x={x(i) - lebar / 2} width={lebar} y={y(d.value)} height={Math.max(0, atas + ph - y(d.value))} fill={WARNA}>
          <title>{`${d.label}: ${uang(d.value)}`}</title>
        </rect>
      ))}
      {jenis === "Area" && data.length > 0 && <polygon points={`${x(0)},${atas + ph} ${garis} ${x(data.length - 1)},${atas + ph}`} fill={WARNA} fillOpacity={0.12} />}
      {jenis !== "Batang" && <polyline points={garis} fill="none" stroke={WARNA} strokeWidth={2.2} />}
      {jenis !== "Batang" && data.map((d, i) => <circle key={i} cx={x(i)} cy={y(d.value)} r={3} fill={WARNA}><title>{`${d.label}: ${uang(d.value)}`}</title></circle>)}
      {data.map((d, i) => i % step === 0 && <text key={i} x={jenis !== "Batang" && n > 1 && i === n - 1 ? w : x(i)} y={h - 4} textAnchor={jenis !== "Batang" && n > 1 && i === n - 1 ? "end" : "middle"} fill="currentColor">{d.label}</text>)}
    </svg>
    </div>
  );
}

/** Ringkasan Toko (FrmZDashboard): ringkasan penjualan, laba, grafik, pelanggan terbanyak, dan piutang. */
export function Dashboard(props: { onTutup: () => void }) {
  const [d, setD] = useState<Row | null>(null);
  const [err, setErr] = useState("");
  const [jenis, setJenis] = useState<Jenis[]>(["Batang", "Batang", "Area", "Area"]);
  const { go } = useApp();

  const muat = useCallback(() => {
    setErr("");
    dashApi.data(today()).then(setD).catch((e) => setErr(errText(e)));
  }, []);
  useEffect(muat, [muat]);

  // Esc menutup Ringkasan Toko.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); props.onTutup(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const t15: Titik[] = (Array.isArray(d?.penjualan15) ? d.penjualan15 : []).map((r: Row) => ({ label: `${String(r.tgl).slice(8, 10)}/${String(r.tgl).slice(5, 7)}`, value: num(r.total) }));
  const tHari: Titik[] = (Array.isArray(d?.per_hari) ? d.per_hari : []).map((r: Row) => ({ label: HARI[num(r.hari)] ?? "", value: num(r.total) }));
  const tLaba: Titik[] = (Array.isArray(d?.laba30) ? d.laba30 : []).map((r: Row) => ({ label: `${String(r.tgl).slice(8, 10)}/${String(r.tgl).slice(5, 7)}`, value: num(r.total) }));
  const tBulan: Titik[] = (Array.isArray(d?.laba_bulan) ? d.laba_bulan : []).map((r: Row) => ({ label: `${BLN[num(String(r.bulan).slice(5, 7)) - 1] ?? ""} ${String(r.bulan).slice(2, 4)}`, value: num(r.total) }));
  const pelanggan: Row[] = Array.isArray(d?.pelanggan) ? d.pelanggan : [];
  const piutang: Row[] = Array.isArray(d?.piutang) ? d.piutang : [];
  const maks = Math.max(1, ...pelanggan.map((p) => num(p.total)));

  const setChartType = (idx: number, val: Jenis) => setJenis((o) => o.map((x, k) => (k === idx ? val : x)));

  // Hari ini selalu didampingi rata-ratanya, karena yang ingin diketahui pemilik toko adalah hari ini lebih ramai atau lebih sepi dari biasanya.
  const isi = (n: unknown) => (d ? uang(n) : "–");
  const angka = [
    { vb: "lblPenjualanHariIni", judul: "Penjualan Hari Ini", nilai: isi(d?.hari_jual), vbRata: "lblRata2Penjualan", rata: isi(d?.rata_jual) },
    { vb: "lblProfitHariIni", judul: "Laba Hari Ini", nilai: isi(d?.hari_laba), vbRata: "lblRata2Profit", rata: isi(d?.rata_laba) },
  ];

  const charts = [
    { id: "MSChart1", selectId: "cType1", title: "Penjualan 15 Hari Terakhir", data: t15, idx: 0 },
    { id: "MSChart2", selectId: "cType2", title: "Penjualan Menurut Hari, 1 Bulan Terakhir", data: tHari, idx: 1 },
    { id: "MSChart3", selectId: "cType3", title: "Laba Kotor Harian, 1 Bulan Terakhir", data: tLaba, idx: 2 },
    { id: "MSChart4", selectId: "cType4", title: "Laba Kotor Bulanan, 6 Bulan Terakhir", data: tBulan, idx: 3 },
  ];

  return (
    <div className="dash flex h-full min-h-0 flex-col bg-background font-sans text-foreground" data-form="FrmZDashboard">
      <div className="flex flex-none flex-wrap items-center justify-between gap-2 bg-bilah px-tepi py-2.5">
        <h1 className="font-heading text-lg font-bold text-foreground">Ringkasan Toko</h1>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="default" data-vb="vkCommand1" className="h-8 px-3 text-xs font-medium" onClick={() => window.dispatchEvent(new Event("tokopro:notifikasi"))}>
            Notifikasi
          </Button>
          <Button type="button" variant="outline" size="default" data-vb="cRefresh" className="h-8 px-3 text-xs font-medium" onClick={muat}>
            Muat Ulang
          </Button>
          <Button type="button" variant="outline" size="default" data-vb="cClose" className="h-8 px-3 text-xs font-medium" onClick={props.onTutup}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
        </div>
      </div>

      <div className="tp-scroll min-h-0 flex-1">
      {err && <div className="px-tepi py-3"><Alert>{err}</Alert></div>}
      {/* Panel uang biru tua, sama seperti di layar kasir. */}
      <div className="grid grid-cols-1 bg-display text-display-foreground sm:grid-cols-2">
        {angka.map((a) => (
          <div key={a.vb} className="flex min-w-0 flex-col gap-1.5 px-tepi py-4 not-first:border-display-foreground/25 max-sm:not-first:border-t sm:not-first:border-l">
            <span className="text-sm font-semibold">{a.judul}</span>
            <span data-vb={a.vb} className="angka truncate text-4xl leading-none">{a.nilai}</span>
            <span className="flex flex-wrap gap-x-1.5 text-xs text-display-foreground/80">Rata-rata per hari, 1 bulan terakhir <span data-vb={a.vbRata} className="font-semibold whitespace-nowrap text-display-foreground tabular-nums">{a.rata}</span></span>
          </div>
        ))}
      </div>

      {/* Lembar laporan yang dibagi garis, bukan kotak-kotak: garisnya celah 1px yang memperlihatkan latar wadah. */}
      <div className="grid grid-cols-1 gap-px bg-garis lg:grid-cols-2">
        {charts.map((c) => (
          <div key={c.id} className="flex min-w-0 flex-col bg-background px-tepi py-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">{c.title}</h2>
              <div data-vb={c.selectId}>
                <NativeSelect size="sm" aria-label={`Bentuk grafik ${c.title}`} value={jenis[c.idx]} onChange={(e) => setChartType(c.idx, e.target.value as Jenis)} className="w-24">
                  {JENIS.map((j) => <NativeSelectOption key={j} value={j}>{j}</NativeSelectOption>)}
                </NativeSelect>
              </div>
            </div>
            <div className="min-h-0 flex-1" data-vb={c.id}>
              <Grafik judul={c.title} jenis={jenis[c.idx]} data={c.data} />
            </div>
          </div>
        ))}
        <div className="flex min-w-0 flex-col bg-background px-tepi py-4">
          <h2 className="text-sm font-semibold text-foreground">5 Pelanggan Belanja Terbesar, 6 Bulan Terakhir</h2>
          <div className="flex flex-col gap-2 pt-3">
            {pelanggan.slice(0, 5).map((p, i) => {
              const pct = Math.max(8, Math.round((num(p.total) / maks) * 100));
              return (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground" data-vb={`lblPelanggan(${i})`}>{p.nama}</span>
                    <span className="font-semibold text-foreground tabular-nums" data-vb={`lblTransPelanggan(${i})`}>{uang(p.total)}</span>
                  </div>
                  <div className="h-2 w-full bg-muted">
                    <div className="h-full" style={{ width: `${pct}%`, background: WARNA }} />
                  </div>
                </div>
              );
            })}
            {d && pelanggan.length === 0 && (
              <div className="py-6 text-center text-xs text-muted-foreground">Belum ada pelanggan yang tercatat belanja. Pilih nama pelanggan saat transaksi supaya muncul di sini.</div>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col bg-background px-tepi py-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Daftar Piutang Pelanggan</h2>
            <span className="text-xs text-muted-foreground">Klik dua kali untuk pelunasan</span>
          </div>
          <div className="tp-scroll tp-tabel max-h-48 min-h-36 flex-1 rounded-md border border-garis-kepala bg-card text-sm" data-vb="lstPiutang">
            <table className="w-full border-collapse">
              <thead>
                <tr className="sticky top-0 h-8 border-b border-garis-kepala bg-muted text-left text-xs font-semibold tracking-tight text-foreground">
                  <th className="border-r border-garis px-2">Pelanggan</th>
                  <th className="px-2 text-right">Piutang</th>
                </tr>
              </thead>
              <tbody>
                {piutang.map((p, i) => (
                  <tr
                    key={i}
                    title="Klik dua kali untuk membuka Pelunasan Piutang"
                    className="h-7 cursor-pointer border-b border-garis odd:bg-card even:bg-muted/25 hover:bg-[color-mix(in_oklab,var(--primary)_12%,var(--card))]"
                    onDoubleClick={() => go("piutang", p.kode ? { kode: String(p.kode), nama: String(p.nama || p.kode) } : undefined)}
                  >
                    <td className="border-r border-garis px-2">{p.nama}</td>
                    <td className="px-2 text-right text-foreground tabular-nums">{uang(p.piutang)}</td>
                  </tr>
                ))}
                {d && piutang.length === 0 && <tr><td colSpan={2} className="px-2.5 py-6 text-center text-xs text-muted-foreground">Tidak ada piutang yang belum lunas.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
