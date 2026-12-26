import { sekarang } from "@/format";
import { useCallback, useEffect, useRef, useState } from "react";
import { jenisById, rincianTerakhir } from "./pages/laporan/defs";
import { ChevronRight } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { AppCtx, DaftarAwal, KontakAwal, useApp } from "./appContext";
import { KasirAktifCtx } from "./lib/kasirAktif";
import { useTheme } from "./lib/theme";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, MasterTable, Row, User } from "./api";
import "./App.css";
import { Login, GantiPassword } from "./pages/Login";
import { Home } from "./pages/Home";
import { TransaksiForm } from "./pages/Transaksi";
import { Opname } from "./pages/Opname";
import { StokAwal } from "./pages/StokAwal";
import { CetakLabel } from "./pages/CetakLabel";
import { Katalog } from "./pages/Katalog";
import { Promo } from "./pages/Promo";
import { Master } from "./pages/Master";
import { Laporan, Tab } from "./pages/Laporan";
import { Pengaturan } from "./pages/Pengaturan";
import { Pengguna } from "./pages/Pengguna";
import { Retur } from "./pages/Retur";
import { Pelunasan } from "./pages/Pelunasan";
import { Keuangan } from "./pages/Keuangan";
import { Database } from "./pages/Database";
import { Alat } from "./pages/Alat";
import { Poin } from "./pages/Poin";
import { JenisNonTunai } from "./pages/JenisNonTunai";
import { Panduan } from "./pages/Panduan";
import { Notifikasi } from "./pages/Notifikasi";
import { Splash } from "./pages/Splash";
import { getLocal } from "./pages/localSettings";
import { Modal } from "./components/Modal";
import { formSize, useTinggiJudul } from "./vb/VbForm";
import { ModalFrame, useMsgBox, useTopEscape } from "./vb/VbGrid";
import { layarBelumDisimpan } from "./lib/belumDisimpan";
import {
  allowedFor, DEFAULT_CAPTION, DIALOG_FORM, isDialog, KETERANGAN_MENU, MENU_HEADER, MenuNode, Page, pisahMenu, TARGETS, tombolAktif, TOOLBAR, ToolBtn,
} from "./vb/shell";
import { IkonMenu } from "./components/IkonMenu";
import { CobaLagiDialog } from "./components/CobaLagiDialog";
import { IkonStatusPusat, PeringatanPusat, ringkasStatus } from "./components/StatusPusat";
import { KomputerPusat } from "./pages/KomputerPusat";
import { DataHilang } from "./pages/DataHilang";
import { PilihanAwal } from "./pages/PilihanAwal";
import { toast } from "sonner";
import { adaFotoLama, kirimFotoLama } from "./lib/fotoLama";
import { kasirTersambungSekarang, muatStatusPusat, useStatusPusat } from "./lib/statusPusat";
import "./vb/vb.css";
import { backupGagal, cadanganSaatKeluar, teksBackupGagal } from "./api/cadangan";
import { PembaruanDialog } from "./components/PembaruanDialog";
import { bukaPembaruan, mulaiCekOtomatis, usePembaruan } from "./lib/pembaruan";

const SESSION_KEY = "tokopro.sesi";
const SPLASH_KEY = "tokopro.splash";
// Build pengembangan memakai localStorage: `tauri dev` membuka jendela baru setiap kali kode Rust
// berubah, dan sessionStorage ikut hilang. Build rilis tetap sessionStorage (sesi hilang saat ditutup).
const sesiStore = (): Storage => (import.meta.env.DEV ? localStorage : sessionStorage);
const SPLASH_MS = 2600;

/**
 * Pekerjaan yang dijalankan sebelum program ditutup (mis. cadangan data otomatis).
 * Tambahkan langkahnya di sini; Keluar menunggu semuanya selesai.
 */
const sebelumKeluar: Array<() => Promise<unknown>> = [cadanganSaatKeluar];


interface Child { page: Page; caption: string; tab?: MasterTable | Tab; kontak?: KontakAwal; daftar?: DaftarAwal; seq: number }
/** Dialog modal (form VB BorderStyle 1) yang terbuka di atas halaman aktif. Yang terakhir ada di paling atas. */
interface Dlg { page: Page; caption: string; kontak?: KontakAwal; daftar?: DaftarAwal; seq: number }

/** Layar kasir yang dibiarkan hidup (disembunyikan) saat Anda membuka layar lain, supaya keranjang tidak hilang. */
type Kasir = "jual" | "beli";
const adaKasir = (p: Page): p is Kasir => p === "jual" || p === "beli";

/**
 * Membungkus layar kasir: menyembunyikannya (tetap terpasang) saat bukan layar aktif, dan menangkap
 * tombol Tutup kasir (go("home")) untuk melepas layar ini supaya dibuka berikutnya mulai bersih.
 */
function KasirHidup(props: { aktif: boolean; onLepas: () => void; onIsi: (n: number) => void; children: React.ReactNode }) {
  const app = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const go = useCallback((p: Page, kontak?: KontakAwal, daftar?: DaftarAwal) => { if (p === "home") props.onLepas(); app.go(p, kontak, daftar); }, [app, props]);
  const laporIsi = props.onIsi;
  // Kembali ke kasir: fokus ke kotak scan (kotak terpisah, atau baris kosong di tabel) lagi, karena fokus lama hilang saat layar disembunyikan.
  const pernahAktif = useRef(props.aktif);
  useEffect(() => {
    if (props.aktif && !pernahAktif.current) {
      const t = window.setTimeout(() => ref.current?.querySelector<HTMLElement>('#tp-scan, input[data-entry="1"]')?.focus(), 50);
      pernahAktif.current = true;
      return () => window.clearTimeout(t);
    }
    pernahAktif.current = props.aktif;
  }, [props.aktif]);
  return (
    <AppCtx.Provider value={{ ...app, go }}>
      <KasirAktifCtx.Provider value={{ aktif: props.aktif, laporIsi }}>
        <div ref={ref} className={cn("size-full", !props.aktif && "hidden")} inert={!props.aktif}>{props.children}</div>
      </KasirAktifCtx.Provider>
    </AppCtx.Provider>
  );
}

/** Isi dialog: komponen yang sama dengan halamannya, dibingkai pada ukuran asli form VB. */
function DialogBody({ page, kontak, daftar }: { page: Page; kontak?: KontakAwal; daftar?: DaftarAwal }) {
  switch (page) {
    case "piutang": return <Pelunasan jenis="Piutang" jatuhTempo={daftar === "jatuhtempo"} awalKontak={kontak} />;
    case "hutang": return <Pelunasan jenis="Hutang" awalKontak={kontak} />;
    case "barcode": return <CetakLabel mode="barcode" />;
    case "pricetag": return <CetakLabel mode="pricetag" />;
    case "katalog": return <Katalog />;
    case "pengaturan": return <Pengaturan />;
    case "database": return <Database />;
    case "alat": return <Alat />;
    case "poin": return <Poin />;
    case "nontunai": return <JenisNonTunai />;
    case "satuan": return <Master initial="mdsatuan" />;
    case "kelompok": return <Master initial="mdkelompok" />;
    case "kategori": return <Master initial="mdkategori" />;
    default: return null;
  }
}

function PopupItems(props: { nodes: MenuNode[]; kasir: boolean; ditolak: ReadonlySet<string>; onPick: (n: MenuNode) => void; sub?: boolean; kiri?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  // Jendela sempit (mis. setengah layar): submenu membuka ke kiri kalau di kanan tidak muat.
  const [subKiri, setSubKiri] = useState(false);
  return (
    <ul data-slot="menu"
      className={cn("m-0 min-w-52 list-none rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-lg",
        props.sub ? (props.kiri ? "absolute top-[-5px] right-full mr-1" : "absolute top-[-5px] left-full ml-1") : "relative")}>
      {props.nodes.filter((n) => allowedFor(props.kasir, n, props.ditolak)).map((n, i, tampil) => (
        <li key={n.id} className="relative" onMouseEnter={(e) => {
          setOpen(n.children.length ? n.id : null);
          if (n.children.length) setSubKiri(e.currentTarget.getBoundingClientRect().right + 240 > window.innerWidth);
        }}>
          {pisahMenu(tampil[i - 1], n) && <div role="separator" data-slot="menu-separator" className="-mx-1 my-1 h-px bg-border" />}
          <button type="button" data-slot="menu-item"
            className={cn("flex w-full cursor-default items-center justify-between gap-4 rounded-sm px-2 py-1.5 text-left outline-none",
              "hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent", open === n.id && "bg-accent text-accent-foreground")}
            onMouseDown={(e) => { if (e.button === 0 && !n.children.length) { e.preventDefault(); props.onPick(n); } }}
            onClick={(e) => { if (e.detail === 0 && !n.children.length) props.onPick(n); }}>
            <span className="min-w-0">
              <span className="block">{n.caption}</span>
              {KETERANGAN_MENU[n.nama] && <span className="block text-xs leading-4 text-muted-foreground">{KETERANGAN_MENU[n.nama]}</span>}
            </span>
            {n.children.length > 0 && <ChevronRight className="size-4 text-muted-foreground" />}
          </button>
          {open === n.id && <PopupItems sub kiri={subKiri} nodes={n.children} kasir={props.kasir} ditolak={props.ditolak} onPick={props.onPick} />}
        </li>
      ))}
    </ul>
  );
}

/** Tombol di atas bingkai biru: ikon dan nama putih. */
const GAYA_BINGKAI = "relative border-0 font-heading text-xs font-semibold text-bingkai-foreground shadow-none transition-colors hover:bg-bingkai-foreground/14 hover:text-bingkai-foreground focus-visible:ring-2 focus-visible:ring-bingkai-foreground focus-visible:ring-offset-0 focus-visible:ring-inset aria-expanded:text-bingkai-foreground dark:hover:bg-bingkai-foreground/14";
/** Tombol menu setinggi baris menu: ikon di atas, nama di bawah. */
const UBIN_BINGKAI = "my-[5px] h-auto min-w-14 flex-col gap-0.5 self-stretch rounded-md px-1.5 @min-[1180px]/nav:min-w-20 @min-[1180px]/nav:px-2.5 @max-[1000px]/nav:min-w-11 @max-[1000px]/nav:px-0.5";
/** Alat di kanan baris menu (versi baru, tema). Namanya selalu tampil, juga di layar 1366 dengan ukuran tampilan 125%; hanya di jendela setengah layar tinggal ikonnya, supaya Keluar tetap terlihat. */
const UBIN_ALAT = "my-[5px] h-auto min-w-14 flex-col gap-0.5 self-stretch rounded-md px-1.5 @max-[1000px]/nav:min-w-7.5 @max-[1000px]/nav:px-0.5";

export default function App() {
  const { resolvedTheme, setTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [setting, setSetting] = useState<Row>({});
  const [ditolak, setDitolak] = useState<ReadonlySet<string>>(new Set());
  const [child, setChild] = useState<Child>({ page: "home", caption: DEFAULT_CAPTION.home, seq: 0 });
  const [dbPath, setDbPath] = useState("");
  const [popup, setPopup] = useState<{ key: string; left: number; top: number } | null>(null);
  const toolbarRef = useRef<HTMLElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState("");
  const [konfirmKeluar, setKonfirmKeluar] = useState(false);
  const seq = useRef(0);
  const [hidup, setHidup] = useState<Partial<Record<Kasir, true>>>({});
  const isiKasir = useRef<Partial<Record<Kasir, number>>>({});
  const childRef = useRef(child);
  childRef.current = child;
  const [konfirmLogoff, setKonfirmLogoff] = useState(false);
  const [dialogs, setDialogs] = useState<Dlg[]>([]);
  const dialogsRef = useRef<Dlg[]>([]);
  dialogsRef.current = dialogs;
  const [ready, setReady] = useState(false);
  const tinggiJudul = useTinggiJudul();
  const pesan = useMsgBox();
  const { baru: versiBaru } = usePembaruan();
  const { komputer, dimuat: statusDimuat } = useStatusPusat();
  const [bukaPusat, setBukaPusat] = useState(false);
  /** Layar Login berikutnya langsung membuka Lupa Kata Sandi (dari `keLupaSandi`). */
  const [lupaAwal, setLupaAwal] = useState(false);
  const kasirTersambung = komputer?.mode === "kasir" && komputer.kasir.status === "tersambung";
  /** Jumlah komputer kasir yang masih tersambung saat Anda mau menutup Pusat (0 di komputer lain). */
  const [kasirMasihAda, setKasirMasihAda] = useState(0);
  const izinTutup = useRef(false);
  /** Naik setiap kali pilihan awal selesai: sesi dan pengaturan dibaca ulang dari tempat yang baru dipilih. */
  const [mulaiKe, setMulaiKe] = useState(0);
  /** Layar pilihan awal tetap tampil sampai pengguna menekan tombol terakhirnya (ringkasan pindah dari Toko Pro lama), walau pilihannya sudah tersimpan. */
  const [awalBuka, setAwalBuka] = useState(false);
  useEffect(() => { if (komputer?.perluPilihan) setAwalBuka(true); }, [komputer?.perluPilihan]);
  // Cek versi baru diam-diam di latar belakang; gagal (mis. tidak ada internet) tidak mengganggu siapa pun.
  useEffect(() => mulaiCekOtomatis(), []);
  // Komputer kasir bekas Toko Pro lama: kirim fotonya yang belum ada di Pusat, sekali setelah ada yang masuk (rancangan 8.3).
  useEffect(() => {
    if (!user || !kasirTersambung || !adaFotoLama()) return;
    void kirimFotoLama().then((n) => { if (n > 0) toast.success(`${n} foto barang dari komputer ini sudah dikirim ke Pusat.`); });
  }, [user, kasirTersambung]);
  // Layar pembuka hanya saat program baru dibuka, tidak saat halaman dimuat ulang.
  const [splash, setSplash] = useState(() => {
    try { return !sessionStorage.getItem(SPLASH_KEY); } catch { return true; }
  });
  useEffect(() => {
    if (!splash) return;
    try { sessionStorage.setItem(SPLASH_KEY, "1"); } catch { /* penyimpanan tidak tersedia */ }
    const t = window.setTimeout(() => setSplash(false), SPLASH_MS);
    return () => window.clearTimeout(t);
  }, [splash]);

  // Hot reload: ambil sesi yang masih ada di backend, atau (build pengembangan) pulihkan setelah backend dimulai ulang.
  useEffect(() => {
    let saved: { iduser?: string; child?: Child } = {};
    try { saved = JSON.parse(sesiStore().getItem(SESSION_KEY) ?? "{}"); } catch { /* kosong */ }
    (async () => {
      let u = await api.currentUser().catch(() => null);
      if (!u && saved.iduser) u = await api.restoreSession(saved.iduser).catch(() => null);
      // Pengaturan Aktifkan Login mati: langsung masuk sebagai Administrator, tanpa layar masuk.
      if (!u) u = await api.loginBawaan().catch(() => null);
      if (u) { setUser(u); if (saved.child && !isDialog(saved.child.page)) { seq.current = saved.child.seq; setChild(saved.child); } }
    })().finally(() => setReady(true));
  }, [mulaiKe]);

  useEffect(() => {
    if (!ready) return;
    try {
      if (user && !user.must_change) sesiStore().setItem(SESSION_KEY, JSON.stringify({ iduser: user.iduser, child }));
      else sesiStore().removeItem(SESSION_KEY);
    } catch { /* penyimpanan tidak tersedia */ }
  }, [ready, user, child]);

  // Hak akses per menu dimuat setiap kali pengguna yang masuk berganti.
  const iduser = user?.iduser;
  useEffect(() => {
    setDialogs([]);
    setHidup({});
    isiKasir.current = {};
    if (!iduser) { setDitolak(new Set()); return; }
    api.myMenus().then((l) => setDitolak(new Set(l))).catch(() => setDitolak(new Set()));
  }, [iduser]);

  // Lokasi data ikut dibaca ulang, karena bisa dipindah di Pengaturan Database.
  const reloadSetting = useCallback(async () => {
    void api.dbPath().then((p) => setDbPath(p ?? "")).catch(() => undefined);
    setSetting((await api.getSettings()) ?? {});
  }, []);
  // Di komputer kasir, data baru bisa dibaca dari Pusat setelah ada yang masuk.
  useEffect(() => { reloadSetting().catch(() => undefined); }, [reloadSetting, mulaiKe, iduser, kasirTersambung]);

  // Menutup jendela (tombol X): di komputer Pusat yang masih punya kasir tersambung, atau kalau ada perubahan yang belum disimpan, tanya dulu. Selain itu buat cadangan otomatis, sama seperti menu Keluar.
  useEffect(() => {
    let lepas: (() => void) | null = null;
    let batal = false;
    try {
      getCurrentWindow().onCloseRequested(async (ev) => {
        if (izinTutup.current) return;
        const n = await kasirTersambungSekarang();
        if (n > 0 || layarBelumDisimpan().length) { ev.preventDefault(); setKasirMasihAda(n); setKonfirmKeluar(true); return; }
        // Jendela baru ditutup setelah fungsi ini selesai, jadi cadangan otomatis sempat dibuat. Menekan X lagi langsung menutup.
        izinTutup.current = true;
        await cadanganSaatKeluar();
      }).then((f) => { if (batal) f(); else lepas = f; }).catch(() => undefined);
    } catch { /* bukan di jendela Tauri */ }
    return () => { batal = true; lepas?.(); };
  }, []);

  const open = useCallback((page: Page, caption?: string, tab?: MasterTable | Tab, kontak?: KontakAwal, daftar?: DaftarAwal) => {
    const cur = childRef.current.page;
    // Layar kasir ikut dipertahankan saat Anda pindah ke layar lain; yang keranjangnya kosong dilepas.
    setHidup((h) => {
      const n = { ...h };
      // Tidak ada di `isiKasir` = baru saja dilepas lewat tombol Tutup (`lepasKasir`), jadi jangan dipasang lagi.
      if (adaKasir(cur) && isiKasir.current[cur] !== undefined) n[cur] = true;
      if (adaKasir(page)) n[page] = true;
      for (const k of ["jual", "beli"] as const) if (k !== page && isiKasir.current[k] === 0) delete n[k];
      return n;
    });
    seq.current += 1;
    setChild({ page, caption: caption ?? DEFAULT_CAPTION[page], tab, kontak, daftar, seq: seq.current });
  }, []);

  const openDialog = useCallback((page: Page, caption?: string, kontak?: KontakAwal, daftar?: DaftarAwal) => {
    seq.current += 1;
    const dlg = { page, caption: caption ?? DEFAULT_CAPTION[page], kontak, daftar, seq: seq.current };
    setDialogs((d) => [...d, dlg]);
  }, []);
  /** Kerjakan `aksi`, tetapi tanya dulu kalau ada perubahan di `layar` yang belum disimpan dan akan hilang karenanya. */
  const tanyaDulu = (aksi: () => void, layar: Page[] = layarBelumDisimpan()) => {
    if (!layar.length) return aksi();
    pesan.confirm(
      `Perubahan di ${layar.map((p) => DEFAULT_CAPTION[p]).join(" dan ")} belum disimpan dan akan hilang. Tetap lanjutkan?`,
      aksi, "Perubahan belum disimpan", undefined, "Ya, lanjutkan",
    );
  };
  /** Ganti layar utama. Membuka lagi layar yang sama tidak menghapus isiannya, jadi tidak perlu bertanya. */
  const pindah = (...a: Parameters<typeof open>) => tanyaDulu(() => { setDialogs([]); open(...a); }, layarBelumDisimpan().filter((p) => p !== a[0]));
  const closeDialog = (d: Dlg) => tanyaDulu(() => setDialogs((l) => l.filter((x) => x.seq !== d.seq)), layarBelumDisimpan().filter((p) => p === d.page));
  // Dipakai halaman dan dialog: "home" menutup dialog teratas, dialog lain menumpuk, halaman biasa menggantikan halaman aktif.
  const go = (p: Page, kontak?: KontakAwal, daftar?: DaftarAwal) => {
    const d = dialogsRef.current;
    if (p === "home" && d.length) return closeDialog(d[d.length - 1]);
    if (isDialog(p)) return openDialog(p, undefined, kontak, daftar);
    pindah(p, undefined, undefined, kontak, daftar);
  };

  // Backup otomatis yang gagal saat KasirJet ditutup diberitahukan ke Admin atau Manager yang masuk berikutnya.
  const levelMasuk = user && !user.must_change ? user.level : null;
  useEffect(() => {
    if (!levelMasuk || levelMasuk === "Kasir") return;
    const g = backupGagal.ambil();
    if (g) pesan.alert(teksBackupGagal(g), "Backup otomatis", { label: "Buka Pengaturan Database", onClick: () => openDialog("database") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelMasuk]);

  const setJudul = useCallback((caption: string) => setChild((c) => (c.caption === caption ? c : { ...c, caption })), []);

  const namaKomputerData = komputer?.mode === "kasir" ? komputer.kasir.namaPusat || komputer.kasir.pusat : komputer?.namaKomputer;
  const lokasiData = dbPath && (namaKomputerData ? `${namaKomputerData}:${dbPath}` : dbPath);

  // Judul pendek: nama toko lalu layar yang sedang dibuka.
  const windowTitle = `${setting.namausaha || "KasirJet"} - ${child.caption}`;
  useEffect(() => {
    document.title = user ? windowTitle : "KasirJet";
    try { getCurrentWindow().setTitle(document.title).catch(() => undefined); } catch { /* bukan di jendela Tauri */ }
  }, [windowTitle, user]);

  useEffect(() => {
    if (!popup) return;
    const close = () => setPopup(null);
    // Klik di dalam menu atau di tombol bilah alat ditangani sendiri; klik di tempat lain menutup menu.
    const outside = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (t && (popupRef.current?.contains(t) || toolbarRef.current?.contains(t))) return;
      close();
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [popup]);

  if (splash) return <><BilahGeser /><Splash namaUsaha={setting.namausaha} /></>;
  if (!ready || !statusDimuat) return null;
  if (typeof komputer?.dataHilang === "string") {
    return <><BilahGeser /><DataHilang folder={komputer.dataHilang} onSelesai={() => { void muatStatusPusat(); setReady(false); setMulaiKe((n) => n + 1); }} /></>;
  }
  if (komputer?.perluPilihan || awalBuka) {
    return <><BilahGeser /><PilihanAwal namaUsaha={setting.namausaha} onSelesai={() => { setAwalBuka(false); setReady(false); setMulaiKe((n) => n + 1); }} /></>;
  }
  if (!user) {
    return <><BilahGeser /><Login namaUsaha={setting.namausaha} lupaAwal={lupaAwal} onSambungUlang={() => { setReady(false); setMulaiKe((n) => n + 1); }}
      onLogin={(u) => { setLupaAwal(false); setUser(u); open("home"); }} /></>;
  }
  if (user.must_change) return <><BilahGeser /><GantiPassword wajib onDone={() => setUser({ ...user, must_change: false })} /></>;

  const isKasir = user.level === "Kasir";
  const bilahMac = document.documentElement.dataset.bilah === "mac";
  const logout = async () => {
    // Backup dibuat selagi pengguna ini masih masuk. Pergantian kasir tidak menunggunya lebih dari 3 detik.
    await Promise.race([cadanganSaatKeluar(), new Promise((r) => setTimeout(r, 3000))]);
    try { await api.logout(); } catch (e) {
      // Pusat sudah tidak mengenali komputer kasir ini, jadi sesinya memang sudah berakhir. Tombol sambung ulang ada di layar Login.
      if ((await muatStatusPusat())?.kasir.status !== "ditolak") throw e;
    }
    setUser(null); setDialogs([]); open("home");
  };
  const lepasKasir = (k: Kasir) => { delete isiKasir.current[k]; setHidup((h) => { const n = { ...h }; delete n[k]; return n; }); };
  const ada = (k: Kasir) => !!hidup[k] || page === k;
  const kasirBelumBayar = () => (["jual", "beli"] as const).some((k) => (isiKasir.current[k] ?? 0) > 0);
  const mintaLogoff = () => tanyaDulu(() => { if (kasirBelumBayar()) setKonfirmLogoff(true); else void logout(); });
  const keLupaSandi = () => tanyaDulu(() => { setLupaAwal(true); setBukaPusat(false); if (kasirBelumBayar()) setKonfirmLogoff(true); else void logout(); });
  const batalLogoff = () => { setLupaAwal(false); setKonfirmLogoff(false); };
  const mintaKeluar = async () => { setKasirMasihAda(await kasirTersambungSekarang()); setKonfirmKeluar(true); };
  const keluar = async () => {
    izinTutup.current = true;
    for (const langkah of sebelumKeluar) await langkah().catch(() => undefined);
    try { await getCurrentWindow().close(); } catch { window.close(); }
  };

  const pick = (n: MenuNode) => {
    setPopup(null);
    if (n.menus) {
      // Pilihan Laporan: buka di rincian terakhir yang dipakai komputer ini, kalau masih boleh dibuka.
      const jenis = jenisById(n.nama.slice(4));
      const boleh = (m: string) => allowedFor(isKasir, { id: m, nama: m, caption: "", children: [] }, ditolak);
      const akhir = jenis ? rincianTerakhir(jenis.id) : undefined;
      const menu = akhir && n.menus.includes(akhir) && boleh(akhir) ? akhir : n.menus.find(boleh);
      if (!menu) { setInfo("Anda tidak punya hak akses ke laporan ini."); return; }
      pindah("laporan", n.caption, menu);
      return;
    }
    const t = TARGETS[n.nama];
    if (ditolak.has(n.nama)) { setInfo("Anda tidak punya hak akses ke menu ini."); return; }
    if (!t) { setInfo(n.nama.startsWith("mnLap") ? "Laporan ini belum tersedia di versi ini." : "Menu ini belum tersedia di versi ini."); return; }
    if (isDialog(t.page)) { openDialog(t.page, n.caption); return; }
    pindah(t.page, n.caption, t.page === "laporan" && n.nama.startsWith("mnLap") ? n.nama : t.tab);
  };

  const press = (b: ToolBtn, el: HTMLElement) => {
    if (b.key === "home") return pindah("home");
    if (b.key === "logoff") return mintaLogoff();
    if (b.key === "keluar") return mintaKeluar();
    const node = MENU_HEADER.find((m) => m.nama === b.menu);
    if (!node) return;
    if (!node.children.length) return pick(node);
    const r = el.getBoundingClientRect();
    // Menu dengan keterangan lebih lebar, jadi butuh ruang lebih di kanan.
    const lebar = node.children.some((n) => KETERANGAN_MENU[n.nama]) ? 350 : 230;
    const clampedLeft = Math.max(8, Math.min(r.left, window.innerWidth - lebar));
    setPopup(popup?.key === b.key ? null : { key: b.key, left: clampedLeft, top: r.bottom });
  };

  const buttons = TOOLBAR.filter((b) => {
    if (!b.menu) return true;
    const node = MENU_HEADER.find((m) => m.nama === b.menu);
    return node ? allowedFor(isKasir, node, ditolak) : !isKasir;
  });
  const SESSION_KEYS = new Set(["logoff", "keluar"]);
  const mainButtons = buttons.filter((b) => !SESSION_KEYS.has(b.key));
  const sessionButtons = buttons.filter((b) => SESSION_KEYS.has(b.key));
  const popNode = popup ? MENU_HEADER.find((m) => m.nama === TOOLBAR.find((b) => b.key === popup.key)?.menu) : undefined;

  const page = child.page;
  const activeKey = tombolAktif(page, child.tab);
  /** Tombol menu: ikon besar dengan nama di bawahnya, supaya menu dikenali dari bentuknya tanpa dibaca dulu. Di jendela setengah layar dirapatkan supaya Keluar tetap terlihat. */
  const renderToolBtn = (b: ToolBtn, showSep: boolean) => {
    const active = activeKey === b.key;
    const openMenu = popup?.key === b.key;
    const bukaMenu = !!MENU_HEADER.find((m) => m.nama === b.menu)?.children.length;
    const nama = b.key === "home" && getLocal("home") === "Dashboard" ? "Dashboard" : b.caption;
    return (
      <span key={b.key} className="flex shrink-0 items-stretch">
        {showSep && <Separator orientation="vertical" className="mx-1.5 h-8 bg-bingkai-foreground/25 data-vertical:self-center @max-[1000px]/nav:mx-0.5" />}
        <Button
          type="button"
          variant="ghost"
          size="default"
          data-slot="tombol-menu"
          aria-haspopup={bukaMenu ? "menu" : undefined}
          aria-expanded={bukaMenu ? openMenu : undefined}
          aria-current={active ? "page" : undefined}
          className={cn(
            GAYA_BINGKAI,
            UBIN_BINGKAI,
            openMenu && "bg-bingkai-foreground/18 aria-expanded:bg-bingkai-foreground/18",
            // Menu aktif berupa kotak putih di atas bingkai biru: terbedakan dari terang dan bentuknya, bukan dari warna saja.
            active && "bg-bingkai-aktif text-bingkai-aktif-foreground hover:bg-bingkai-aktif hover:text-bingkai-aktif-foreground aria-expanded:bg-bingkai-aktif aria-expanded:text-bingkai-aktif-foreground",
          )}
          // Klik mouse tidak memindahkan fokus dari kolom scan, supaya scan berikutnya tetap masuk ke kasir.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => press(b, e.currentTarget)}
        >
          <IkonMenu nama={b.key} className={cn("size-7 [@media(max-height:640px)]:size-5", active && "text-bingkai-ikon")} />
          {/* Ruang untuk huruf tebal sudah disiapkan (before), jadi tombol lain tidak bergeser saat menu aktif berganti. */}
          <span data-nama={nama}
            className={cn("leading-4 before:block before:h-0 before:overflow-hidden before:font-bold before:content-[attr(data-nama)] before:invisible @max-[1000px]/nav:text-2xs",
              active && "font-bold")}>
            {nama}
          </span>
        </Button>
      </span>
    );
  };
  // Status Pusat, versi baru, dan tema, di kanan baris menu.
  const alatStatus = (
    <>
      <IkonStatusPusat onBuka={() => { void muatStatusPusat(); setBukaPusat(true); }} />
      {versiBaru && (
        <Button
          type="button"
          variant="ghost"
          size="default"
          data-slot="tombol-versi-baru"
          aria-label={`Versi baru ${versiBaru.versi} tersedia. Klik untuk memperbarui.`}
          title={`Versi baru ${versiBaru.versi} tersedia`}
          className={cn(GAYA_BINGKAI, UBIN_ALAT)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={bukaPembaruan}
        >
          <span className="relative">
            <IkonMenu nama="versiBaru" className="size-7 @max-[1000px]/nav:size-6 [@media(max-height:640px)]:size-5" />
            <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-warning ring-2 ring-bingkai" />
          </span>
          <span className="hidden leading-4 @min-[1000px]/nav:inline">Versi Baru</span>
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="default"
        aria-label={resolvedTheme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
        title={resolvedTheme === "dark" ? "Mode Terang (ramah mata di ruangan terang)" : "Mode Gelap (redup)"}
        className={cn(GAYA_BINGKAI, UBIN_ALAT)}
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      >
        <IkonMenu nama={resolvedTheme === "dark" ? "terang" : "gelap"} className="size-7 @max-[1000px]/nav:size-6 [@media(max-height:640px)]:size-5" />
        <span className="hidden leading-4 @min-[1000px]/nav:inline">{resolvedTheme === "dark" ? "Terang" : "Gelap"}</span>
      </Button>
    </>
  );
  return (
    <AppCtx.Provider value={{ user, setting, reloadSetting, go, ditolak, setJudul, keLupaSandi }}>
      <div className="mdi-app">
        {bilahMac && (
          // Bar judul gabungan macOS: tombol jendela di kiri dan judul di tengah. Semua tombol aplikasi ada di baris menu, sama seperti di Windows.
          // Tingginya dibagi zoom tampilan supaya tetap sejajar dengan tombol jendela (trafficLightPosition di tauri.conf.json).
          <header className="mdi-bilah-judul no-print flex min-w-0 items-center justify-center bg-bingkai px-20 text-bingkai-foreground" data-tauri-drag-region>
            {/* Seperti nama file di Excel: nama toko tebal, nama layar lebih redup. */}
            <span className="pointer-events-none truncate text-xs text-bingkai-foreground/80">
              <span className="mr-2 font-bold text-bingkai-foreground">{setting.namausaha || "KasirJet"}</span>
              {child.caption}
            </span>
          </header>
        )}
        <nav className="mdi-toolbar no-print @container/nav flex h-16 items-stretch gap-0.5 overflow-x-auto bg-bingkai px-tepi text-bingkai-foreground max-[1180px]:gap-0 max-[800px]:px-1 [scrollbar-width:none] [@media(max-height:640px)]:h-13 [&::-webkit-scrollbar]:hidden" aria-label="Menu utama" ref={toolbarRef}>
          {mainButtons.map((b, i) => renderToolBtn(b, i > 0 && !!b.sepBefore))}
          <span className="flex-1" />
          {alatStatus}
          {sessionButtons.map((b, i) => renderToolBtn(b, i === 0))}
        </nav>
        {popup && popNode && (
          <div className="no-print fixed z-40 mt-1" style={{ left: popup.left, top: popup.top }} ref={popupRef}>
            <PopupItems nodes={popNode.children} kasir={isKasir} ditolak={ditolak} onPick={pick} />
            <EscTutup onClose={() => setPopup(null)} />
          </div>
        )}
        <main className="mdi-workspace min-h-0 overflow-hidden bg-background">
          <section className="flex h-full min-h-0 flex-col">
            <PeringatanPusat onBuka={() => { void muatStatusPusat(); setBukaPusat(true); }} />
            <div className="mdi-child-body">
              {page === "home" && <Home key={child.seq} />}
              {page === "panduan" && <Panduan />}
              {(["jual", "beli"] as const).filter(ada).map((k) => (
                <KasirHidup key={k} aktif={page === k} onLepas={() => lepasKasir(k)} onIsi={(n) => { isiKasir.current[k] = n; }}>
                  <TransaksiForm mode={k} bukaTundaan={k === "jual" && page === k && child.daftar === "tundaan" ? child.seq : 0} />
                </KasirHidup>
              ))}
              {page === "orderjual" && <TransaksiForm key="orderjual" mode="jual" order />}
              {page === "orderbeli" && <TransaksiForm key="orderbeli" mode="beli" order />}
              {page === "opname" && <Opname />}
              {page === "stokawal" && <StokAwal />}
              {page === "barcode" && <CetakLabel key="barcode" mode="barcode" />}
              {page === "pricetag" && <CetakLabel key="pricetag" mode="pricetag" />}
              {page === "katalog" && <Katalog />}
              {page === "promodiskon" && <Promo key="diskon" jenis="diskon" />}
              {page === "promobonus" && <Promo key="bonus" jenis="bonus" />}
              {page === "promopdp" && <Promo key="pdp" jenis="pdp" />}
              {page === "master" && <Master key={child.seq} initial={child.tab as MasterTable | undefined} menipis={child.daftar === "menipis"} />}
              {page === "satuan" && <Master key="satuan" initial="mdsatuan" />}
              {page === "kelompok" && <Master key="kelompok" initial="mdkelompok" />}
              {page === "kategori" && <Master key="kategori" initial="mdkategori" />}
              {page === "nontunai" && <JenisNonTunai />}
              {page === "laporan" && <Laporan key={child.seq} initial={child.tab as Tab | undefined} />}
              {page === "pengaturan" && <Pengaturan />}
              {page === "pengguna" && <Pengguna />}
              {page === "alat" && <Alat key={child.seq} />}
              {page === "poin" && <Poin />}
              {page === "keuangan" && <Keuangan />}
              {page === "returjual" && <Retur key="rj" mode="jual" />}
              {page === "returbeli" && <Retur key="rb" mode="beli" />}
              {page === "returbelibrg" && <Retur key="rbb" mode="brg" />}
              {page === "piutang" && <Pelunasan key={`piutang-${child.seq}`} jenis="Piutang" jatuhTempo={child.daftar === "jatuhtempo"} awalKontak={child.kontak} />}
              {page === "hutang" && <Pelunasan key={`hutang-${child.seq}`} jenis="Hutang" awalKontak={child.kontak} />}
            </div>
          </section>
        </main>
        <footer className="mdi-status no-print flex h-7 min-w-0 items-center gap-2.5 border-t border-border bg-bilah px-tepi text-xs text-foreground/80">
          {/* Nama layar yang sedang dibuka (di VB tampil sebagai [Nama Layar] di judul jendela). */}
          <span className="shrink-0 truncate font-semibold text-foreground" aria-live="polite">{child.caption}</span>
          <Separator orientation="vertical" className="h-3.5 bg-foreground/20 data-vertical:self-center" />
          {/* Satu sebutan untuk orang yang sedang masuk: nama dan levelnya. Nama login ada di tooltip. */}
          <span className="flex shrink-0 items-center gap-1" title={`Nama login: ${user.iduser}`}>
            <span className="text-muted-foreground max-[960px]:hidden">Pengguna:</span>
            <span className="font-semibold text-foreground">{user.namakaryawan || user.iduser}</span>
            <span className="text-muted-foreground">({user.level})</span>
          </span>
          <Separator orientation="vertical" className="h-3.5 bg-foreground/20 data-vertical:self-center" />
          {(() => {
            const r = ringkasStatus(komputer);
            return r && <>
              {/* Di jendela sempit cukup ikon status di bilah atas, supaya lokasi data tetap terbaca. */}
              <span className="max-w-[45%] min-w-0 truncate text-foreground/85 max-[960px]:hidden" title={r.teks} data-slot="status-pusat">{r.teks}</span>
              <Separator orientation="vertical" className="h-3.5 bg-foreground/20 data-vertical:self-center max-[960px]:hidden" />
            </>;
          })()}
          {/* Seperti status bar Toko Pro lama: "Lokasi Data : <komputer>:<alamat file>". Di komputer kasir, ini alamat di Pusat. */}
          <span className="min-w-0 flex-1 truncate" title={lokasiData ? `Lokasi Data: ${lokasiData}` : undefined} data-slot="lokasi-data">
            {lokasiData && <><span className="text-muted-foreground max-[960px]:sr-only">Lokasi Data:</span> <span className="text-foreground/85">{lokasiData}</span></>}
          </span>
          <Separator orientation="vertical" className="h-3.5 bg-foreground/20 data-vertical:self-center" />
          <Jam />
        </footer>
      </div>
      {dialogs.map((d) => {
        const customSize: Partial<Record<Page, { width: number; height: number }>> = {
          database: { width: 580, height: 440 },
          katalog: { width: 760, height: 560 },
          barcode: { width: 760, height: 520 },
          pricetag: { width: 760, height: 520 },
          pengaturan: { width: 680, height: 520 },
          alat: { width: 680, height: 480 },
          piutang: { width: 760, height: 520 },
          hutang: { width: 760, height: 520 },
          poin: { width: 720, height: 520 },
          nontunai: { width: 600, height: 490 },
          satuan: { width: 600, height: 460 },
          kelompok: { width: 600, height: 460 },
          kategori: { width: 600, height: 500 },
        };
        const sz = customSize[d.page];
        const { width, height } = sz ?? formSize(DIALOG_FORM[d.page] ?? "");
        return (
          <ModalFrame key={d.seq} title={d.caption} width={width + (sz ? 0 : 2)} height={height + (sz ? 0 : tinggiJudul)} onClose={() => closeDialog(d)}>
            <DialogBody page={d.page} kontak={d.kontak} daftar={d.daftar} />
          </ModalFrame>
        );
      })}
      {pesan.node}
      <PembaruanDialog />
      <CobaLagiDialog />
      {bukaPusat && (
        <ModalFrame title="Komputer Pusat" width={640} height={600} onClose={() => setBukaPusat(false)}>
          <div className="p-5"><KomputerPusat /></div>
        </ModalFrame>
      )}
      <Notifikasi aktif tempat={page} sudahTerlihat={(page === "home" && user.level !== "Kasir") || page === "piutang"} onBuka={() => pindah("piutang", undefined, undefined, undefined, "jatuhtempo")} />
      {info && (
        <Modal title="Informasi" onClose={() => setInfo("")} footer={<Button autoFocus onClick={() => setInfo("")}>Tutup</Button>}>
          <p>{info}</p>
        </Modal>
      )}
      {konfirmKeluar && (
        <Modal title="Keluar" onClose={() => setKonfirmKeluar(false)}
          footer={<><Button variant="outline" onClick={() => setKonfirmKeluar(false)}>Tidak</Button><Button autoFocus variant={kasirMasihAda > 0 ? "destructive" : "default"} onClick={keluar}>Ya, tutup KasirJet</Button></>}>
          {kasirMasihAda > 0 && (
            <p className="font-semibold">Masih ada {kasirMasihAda} komputer kasir yang tersambung. Kalau Anda menutup KasirJet di sini, kasir tidak bisa menyimpan transaksi. Tetap tutup?</p>
          )}
          {layarBelumDisimpan().length > 0 && (
            <p className="font-semibold">Perubahan di {layarBelumDisimpan().map((p) => DEFAULT_CAPTION[p]).join(" dan ")} belum disimpan dan akan hilang.</p>
          )}
          {(kasirBelumBayar() || kasirMasihAda === 0) && (
            <p>{kasirBelumBayar()
              ? "Masih ada transaksi yang belum dibayar. Barangnya tersimpan di komputer ini dan bisa Anda lanjutkan saat masuk lagi. Tutup KasirJet sekarang?"
              : "Tutup KasirJet sekarang?"}</p>
          )}
        </Modal>
      )}
      {konfirmLogoff && (
        <Modal title="Ganti Pengguna" onClose={batalLogoff}
          footer={<><Button variant="outline" onClick={batalLogoff}>Tidak</Button><Button autoFocus onClick={() => { setKonfirmLogoff(false); void logout(); }}>Ya, ganti pengguna</Button></>}>
          <p>Masih ada transaksi yang belum dibayar. Barangnya tersimpan di komputer ini dan bisa Anda lanjutkan saat masuk lagi. Ganti pengguna sekarang?</p>
        </Modal>
      )}
    </AppCtx.Provider>
  );
}

/** Tanggal dan jam di status bar, supaya kasir tidak perlu melihat jam komputer. */
function Jam() {
  const [now, setNow] = useState(() => sekarang());
  useEffect(() => {
    const t = setInterval(() => setNow(sekarang()), 15000);
    return () => clearInterval(t);
  }, []);
  const tgl = (panjang: "long" | "short") => now.toLocaleDateString("id-ID", { weekday: panjang, day: "numeric", month: panjang, year: "numeric" });
  return (
    <span className="flex shrink-0 items-center gap-2.5 text-foreground tabular-nums">
      <span className="max-[1200px]:hidden">{tgl("long")}</span>
      <span className="min-[1200px]:hidden">{tgl("short")}</span>
      <span className="font-semibold">{now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
    </span>
  );
}


/** Esc hanya menutup menu header. Menu ikut tumpukan Esc yang sama dengan layar dan dialog, jadi layar di bawahnya tidak ikut tertutup. */
function EscTutup(props: { onClose: () => void }) {
  useTopEscape(props.onClose);
  return null;
}

/** Pegangan geser jendela di layar sebelum masuk (tanpa header menu), hanya saat bar judul gabungan macOS aktif. */
function BilahGeser() {
  if (document.documentElement.dataset.bilah !== "mac") return null;
  return <div aria-hidden className="no-print fixed inset-x-0 top-0 z-[60] h-10" data-tauri-drag-region />;
}
