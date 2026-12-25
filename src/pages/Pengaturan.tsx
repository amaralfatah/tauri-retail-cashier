import { pilihGambar } from "../api/dialog";
import { ChevronRightIcon, CircleHelpIcon, LockIcon, MonitorIcon, TriangleAlertIcon } from "lucide-react";
import { cloneElement, isValidElement, ReactNode, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { api, errText, Row } from "../api";
import { useApp } from "../appContext";
import { useBelumDisimpan } from "../lib/belumDisimpan";
import { Theme, useTheme } from "../lib/theme";
import { terapkanUkuran, UKURAN_TAMPILAN } from "../lib/ukuranTampilan";
import { ModalFrame, useMsgBox } from "../vb/VbGrid";
import { kertasStruk } from "./kasirSettings";
import {
  CONTOH_HRG, CONTOH_QTY, FORMAT_HRG, FORMAT_QTY, HOME, JENIS_PORT, JENIS_PRINTER, KODE_DRAWER_BAWAAN, LABEL_JENIS_PRINTER, LABEL_MODE_SCAN,
  LocalKey, LocalSettings, UKURAN_KERTAS, formatPola, loadLocal, rapikan, saveLocal, tujuanLaci,
} from "./localSettings";
import { DIALOG_ISI, DIALOG_KAKI } from "../components/KerangkaDialog";

export { Pengguna } from "./Pengguna";

/** Tab disusun menurut topik. Hanya isi tab Komputer Ini (dan logo) yang disimpan di komputer ini (`tokopro.*`), bukan di `tseting`. */
const TABS = ["Toko", "Penjualan", "Pembelian dan Kas", "Keamanan", "Komputer Ini"];
/** Kolom tseting yang berisi angka; sisanya teks atau 0/1. */
const ANGKA = ["tempopiutang", "mintranspoin", "jmlpointrans"];

const TEMA: [Theme, string][] = [["light", "Terang"], ["dark", "Gelap"], ["system", "Ikut Sistem"]];

/** Kelompok pengaturan berjajar dua kalau panelnya cukup lebar. */
const DUA_KOLOM = "grid grid-cols-1 gap-x-10 gap-y-7 @3xl:grid-cols-2";

const muatLokal = () => rapikan(loadLocal());

/** Kosong, null, dan 0 dianggap sama: kolom tseting yang belum pernah diisi bernilai null. */
const samakan = (x: unknown) => (x == null || x === "" || Number(x) === 0 ? "" : String(x));
const beda = (a: object, b: object) => Object.keys(a).some((k) => samakan((a as Row)[k]) !== samakan((b as Row)[k]));

/** Satu kelompok pengaturan dengan judul. Tanpa kotak sendiri: panel tab sudah membingkainya, dan jaraknya cukup untuk memisahkan. */
function Bagian(p: { judul: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", p.className)}>
      <h3 className="font-heading text-sm font-bold text-foreground">{p.judul}</h3>
      {p.children}
    </section>
  );
}

/** Label di atas kotak isian, dengan keterangan kecil di bawahnya bila perlu. */
function Isian(p: { vb?: string; label: string; htmlFor?: string; ket?: string; children: ReactNode; className?: string }) {
  const id = useId();
  // Isian tanpa id sendiri diberi id di sini, supaya labelnya terhubung: klik label memindahkan kursor ke kotaknya.
  const anak = !p.htmlFor && isValidElement<{ id?: string }>(p.children) && typeof p.children.type !== "string" ? cloneElement(p.children, { id }) : p.children;
  const untuk = p.htmlFor ?? (anak === p.children ? undefined : id);
  return (
    <div className={cn("flex flex-col gap-1", p.className)} data-vb={p.vb}>
      <Label htmlFor={untuk} className="text-xs font-medium text-foreground">{p.label}</Label>
      {anak}
      {p.ket && <p className="text-xs text-muted-foreground">{p.ket}</p>}
    </div>
  );
}

function CheckRow(p: { vb: string; label: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; ket?: string }) {
  return (
    <div data-vb={p.vb} className="flex flex-col gap-0.5">
      <Label className="flex cursor-pointer items-center gap-2 text-xs font-normal text-foreground">
        <Checkbox checked={p.checked} disabled={p.disabled} onCheckedChange={(val) => p.onChange(!!val)} />
        <span>{p.label}</span>
      </Label>
      {p.ket && <p className="pl-6 text-xs text-muted-foreground">{p.ket}</p>}
    </div>
  );
}

/** Penanda di atas isi tab: pengaturan komputer ini, atau pengaturan toko yang tidak bisa diubah akun Kasir. */
function Penanda(p: { ikon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
      {p.ikon}
      <span>{p.children}</span>
    </p>
  );
}

export function Pengaturan() {
  const { user, setting, reloadSetting, go } = useApp();
  const { theme, setTheme } = useTheme();
  const msg = useMsgBox();
  const [tab, setTab] = useState(0);
  const [v, setV] = useState<Row>(setting);
  const [l, setL] = useState<LocalSettings>(muatLokal);
  const [tema, setTema] = useState<Theme>(theme);
  const [profil, setProfil] = useState(false);
  const [mulaiUlang, setMulaiUlang] = useState(false);
  const [printers, setPrinters] = useState<string[]>([]);
  const [sibukUji, setSibukUji] = useState<"cetak" | "laci" | null>(null);
  const bisaUbah = user.level !== "Kasir";

  useEffect(() => setV(setting), [setting]);
  // Tombol tema di header bisa dipakai saat layar ini terbuka; pilihan Tema ikut, supaya Simpan tidak mengembalikannya.
  useEffect(() => setTema(theme), [theme]);
  useEffect(() => {
    void api.daftarPrinter().then(setPrinters).catch(() => undefined);
  }, []);

  // Esc menutup layar ini. Dialog yang sedang terbuka menangkap Esc lebih dulu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); go("home"); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const set = (k: string, val: unknown) => setV((x) => ({ ...x, [k]: val }));
  const setLocalVal = (k: LocalKey, val: string) => setL((x) => ({ ...x, [k]: val }));
  const setLocalChk = (k: LocalKey) => (on: boolean) => setLocalVal(k, on ? "1" : "0");

  const simpan = async () => {
    try {
      if (bisaUbah) {
        const data: Row = { ...v };
        for (const k of ANGKA) data[k] = Number(String(v[k] ?? "").replace(",", ".")) || 0;
        await api.saveSettings(data);
        await reloadSetting();
      }
      saveLocal(l);
      void terapkanUkuran(l.ukuranTampilan);
      setTheme(tema);
      setMulaiUlang(true);
    } catch (e) {
      msg.alert(errText(e));
    }
  };
  useBelumDisimpan("pengaturan", !mulaiUlang && (beda(v, setting) || beda(l, muatLokal()) || tema !== theme));
  const batal = () => { setV(setting); setL(muatLokal()); setTema(theme); };
  const pilihLogo = async () => { const p = await pilihGambar(); if (p) setLocalVal("logo", p); };

  const tesCetak = async () => {
    if (sibukUji) return;
    const tujuan = l.portPrinter.trim();
    if (!tujuan && l.jnsPort !== "USB") {
      msg.alert("Nama port belum diisi. Ketik nama port printer Anda, misalnya LPT1.");
      return;
    }
    const namaTujuan = tujuan || "printer bawaan Windows";
    setSibukUji("cetak");
    try {
      const w = kertasStruk(l.ukuranKertas).kolom;
      const garis = "-".repeat(w);
      const nama = String(v.namausaha || "KASIRJET");
      const isi = [nama, garis, "TES CETAK STRUK", `Printer: ${namaTujuan}`, `Port: ${l.jnsPort} (${l.jnsPrinter})`, garis, "Printer struk siap dipakai."].join("\n");
      await api.cetakLangsung(l.jnsPort, tujuan, isi, true);
      toast.success(`Tes cetak sudah dikirim ke ${tujuan ? `"${tujuan}"` : "printer bawaan Windows"}.`);
    } catch (e) {
      msg.alert(errText(e));
    } finally {
      setSibukUji(null);
    }
  };

  const tesBukaLaci = async () => {
    if (sibukUji) return;
    setSibukUji("laci");
    try {
      const tujuan = tujuanLaci(l.portDrawer, l.portPrinter);
      const kode = l.kodeDrawer.trim() || KODE_DRAWER_BAWAAN;
      await api.bukaLaci(l.jnsPort, tujuan, kode);
      toast.success("Perintah buka laci sudah dikirim.");
    } catch (e) {
      msg.alert(errText(e));
    } finally {
      setSibukUji(null);
    }
  };

  const bitChecked = (col: string, mask: number) => (Number(v[col]) & mask) !== 0;
  const setBit = (col: string, mask: number, on: boolean) =>
    set(col, on ? Number(v[col]) | mask : Number(v[col]) & ~mask);
  const chkChecked = (col: string) => Number(v[col]) === 1;
  const setChk = (col: string, on: boolean) => set(col, on ? 1 : 0);
  /** Isian teks yang disimpan di tseting. */
  const teks = (col: string, cls = "") => (
    <Input value={String(v[col] ?? "")} disabled={!bisaUbah} onChange={(e) => set(col, e.target.value)} className={cn("h-8 text-xs", cls)} />
  );
  const angka = (col: string, saring = false) => (
    <Input value={String(v[col] ?? "")} disabled={!bisaUbah} onChange={(e) => set(col, saring ? e.target.value.replace(/\D/g, "") : e.target.value)}
      className="h-8 text-right text-xs tabular-nums" />
  );

  /** Mematikan login berbahaya: tanya dulu, karena siapa pun lalu masuk sebagai Manager tanpa kata sandi (`masuk_bawaan`). */
  const ubahLogin = (on: boolean) => {
    if (on) return setChk("aktiflogin", true);
    msg.confirm(
      "Kalau pilihan ini dimatikan, siapa pun yang membuka KasirJet akan masuk sebagai Manager tanpa kata sandi. Tetap matikan?",
      () => setChk("aktiflogin", false), "Matikan login", undefined, "Ya, matikan",
    );
  };
  const loginMati = !chkChecked("aktiflogin");

  const penandaToko = !bisaUbah && <Penanda ikon={<LockIcon />}>Akun Kasir tidak bisa mengubah pengaturan toko. Minta bantuan Admin atau Manager.</Penanda>;

  return (
    <div className="vb-modern flex h-full min-h-0 flex-col justify-between bg-background font-sans text-xs text-foreground" data-form="FrmZPengaturan">
      <div className="flex min-h-0 flex-1 flex-col px-tepi pt-tepi-atas pb-3">
        <div className="flex gap-1 border-b border-border" data-vb="xTab" role="tablist">
          {TABS.map((t, i) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={i === tab}
              data-slot="tab-trigger"
              onClick={() => setTab(i)}
              className={`-mb-px rounded-t-md border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                i === tab
                  ? "border-border border-b-card bg-card text-primary"
                  : "border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="tp-scroll @container min-h-0 flex-1 rounded-b-md rounded-tr-md border border-t-0 border-border bg-card p-5">
          {tab === 0 && (
            <div className="flex flex-col gap-5" data-vb="picTab(0)">
              {penandaToko}
              <div className={DUA_KOLOM}>
                <Bagian judul="Info usaha">
                  <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                    <Isian vb="tNamaUsaha" label="Nama usaha" className="sm:col-span-2">{teks("namausaha")}</Isian>
                    <Isian vb="tBidangUsaha" label="Bidang usaha">{teks("bidangusaha")}</Isian>
                    <Isian vb="tPemilik" label="Nama pemilik">{teks("pemilik")}</Isian>
                    <Isian vb="tAlamat" label="Alamat" className="sm:col-span-2">{teks("alamat")}</Isian>
                    <Isian vb="tKota" label="Kota">{teks("kota")}</Isian>
                    <div className="grid grid-cols-2 gap-4">
                      <Isian vb="tProvinsi" label="Provinsi">{teks("provinsi")}</Isian>
                      <Isian vb="tKodePos" label="Kode pos">{teks("kodepos")}</Isian>
                    </div>
                    <Isian vb="tNoTlp" label="No. telepon">{teks("tlp")}</Isian>
                    <Isian vb="tFax" label="Fax">{teks("fax")}</Isian>
                    <Isian vb="tEmail" label="Email">{teks("email")}</Isian>
                    <Isian vb="tWeb" label="Website">{teks("website")}</Isian>
                    <Isian vb="tLogo" label="File logo" className="sm:col-span-2" ket="Logo hanya berlaku untuk komputer ini.">
                      <div className="flex gap-1">
                        <Input aria-label="File logo" value={l.logo} onChange={(e) => setLocalVal("logo", e.target.value)} className="h-8 flex-1 text-xs" />
                        <Button type="button" variant="outline" size="sm" data-vb="cOpenLogo" title="Pilih file logo" aria-label="Pilih file logo" className="h-8 px-2" onClick={() => void pilihLogo()}>...</Button>
                      </div>
                    </Isian>
                  </div>
                </Bagian>
                <Bagian judul="Tulisan di struk">
                  <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                    <Isian vb="tHeader1" label="Atas struk, baris 1">{teks("header1")}</Isian>
                    <Isian vb="tFooter1" label="Bawah struk, baris 1">{teks("footer1")}</Isian>
                    <Isian vb="tHeader2" label="Atas struk, baris 2">{teks("header2")}</Isian>
                    <Isian vb="tFooter2" label="Bawah struk, baris 2">{teks("footer2")}</Isian>
                  </div>
                </Bagian>
              </div>
            </div>
          )}

          {tab === 1 && (
            <div className="flex flex-col gap-5" data-vb="picTab(1)">
              {penandaToko}
              <div className={DUA_KOLOM}>
                <Bagian judul="Kasir">
                  <CheckRow vb="chkIzinHrg" label="Kasir boleh mengubah harga jual" checked={chkChecked("izinharga")} onChange={(on) => setChk("izinharga", on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkIzinDiskon" label="Kasir boleh mengisi diskon" checked={chkChecked("izindiskon")} onChange={(on) => setChk("izindiskon", on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkIzinStokMinus" label="Boleh menjual barang yang stoknya sudah habis" checked={chkChecked("izinstokmin")} onChange={(on) => setChk("izinstokmin", on)} disabled={!bisaUbah} />
                </Bagian>
                <Bagian judul="Harga dan promo">
                  <CheckRow vb="chkAktifPromo" label="Aktifkan promo penjualan" checked={chkChecked("aktifpromo")} onChange={(on) => setChk("aktifpromo", on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkAktifLevel" label="Aktifkan harga level pelanggan" checked={chkChecked("aktiflevel")} onChange={(on) => setChk("aktiflevel", on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkAktifSatuan" label="Aktifkan multi satuan barang" checked={chkChecked("aktifsatuan")} onChange={(on) => setChk("aktifsatuan", on)} disabled={!bisaUbah} />
                </Bagian>
                <Bagian judul="Piutang pelanggan">
                  <CheckRow vb="chkKonfirmasiKredit" label="Tanya dulu kalau piutang pelanggan melewati batas kredit" checked={chkChecked("konfirmasikredit")} onChange={(on) => setChk("konfirmasikredit", on)} disabled={!bisaUbah} />
                  <Isian vb="tJthTempo" label="Tempo piutang (hari)" className="w-40">{angka("tempopiutang", true)}</Isian>
                </Bagian>
                <Bagian judul="Poin member">
                  <CheckRow vb="chkAktifPoin" label="Aktifkan poin member" checked={chkChecked("aktifpoin")} onChange={(on) => setChk("aktifpoin", on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkAktifPoinTrans" label="Hitung poin dari total transaksi" checked={chkChecked("aktiftranspoin")} onChange={(on) => setChk("aktiftranspoin", on)} disabled={!bisaUbah} />
                  <div className="grid grid-cols-2 gap-2">
                    <Isian vb="tMinTransPoin" label="Minimal transaksi poin">{angka("mintranspoin")}</Isian>
                    <Isian vb="tJmlPoin" label="Jumlah poin didapat">{angka("jmlpointrans")}</Isian>
                  </div>
                  <CheckRow vb="chkBerlakuKelipatan" label="Berlaku kelipatan total belanja" checked={chkChecked("berlakukelipatanpoin")} onChange={(on) => setChk("berlakukelipatanpoin", on)} disabled={!bisaUbah} />
                </Bagian>
              </div>
            </div>
          )}

          {tab === 2 && (
            <div className="flex flex-col gap-5" data-vb="picTab(2)">
              {penandaToko}
              <div className={DUA_KOLOM}>
                <Bagian judul="Pembelian">
                  <CheckRow vb="chkUpdateharga" label="Update harga beli saat pembelian" checked={bitChecked("updateharga", 1)} onChange={(on) => setBit("updateharga", 1, on)} disabled={!bisaUbah} />
                  <CheckRow vb="chkUpdatehargaJual" label="Update harga jual dari margin saat pembelian" checked={bitChecked("updateharga", 2)} onChange={(on) => setBit("updateharga", 2, on)} disabled={!bisaUbah} />
                </Bagian>
                <Bagian judul="Kas">
                  <CheckRow vb="chkHubungkanKas" label="Catat penjualan, pembelian, retur, dan pelunasan ke Transaksi Kas" checked={chkChecked("aktiftranskas")} onChange={(on) => setChk("aktiftranskas", on)} disabled={!bisaUbah} />
                </Bagian>
                {bisaUbah && (
                  <Bagian judul="Pembayaran non tunai">
                    <p className="text-xs text-foreground">Atur jenis pembayaran non tunai yang bisa dipilih kasir di jendela Pembayaran.</p>
                    <div>
                      <Button type="button" variant="outline" size="sm" className="h-8 text-xs font-medium" onClick={() => go("nontunai")}>
                        Jenis Non Tunai
                      </Button>
                    </div>
                  </Bagian>
                )}
              </div>
            </div>
          )}

          {tab === 3 && (
            <div className="flex flex-col gap-5" data-vb="picTab(3)">
              {penandaToko}
              <div className={DUA_KOLOM}>
                <Bagian judul="Login">
                  <CheckRow vb="chkAktifLogin" label="Minta nama pengguna dan kata sandi setiap KasirJet dibuka" checked={!loginMati} onChange={ubahLogin} disabled={!bisaUbah} />
                  {loginMati && (
                    <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      <TriangleAlertIcon className="mt-px size-3.5 shrink-0" aria-hidden />
                      <span>Siapa pun yang membuka KasirJet akan masuk sebagai Manager.</span>
                    </p>
                  )}
                </Bagian>
                <Bagian judul="Kata sandi Anda">
                  <p className="text-xs text-foreground">Ganti kata sandi akun yang sedang Anda pakai.</p>
                  <div>
                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs font-medium" onClick={() => setProfil(true)}>
                      Profil Pengguna
                    </Button>
                  </div>
                </Bagian>
              </div>
            </div>
          )}

          {tab === 4 && (
            <div className="flex flex-col gap-5" data-vb="picTab(4)">
              <Penanda ikon={<MonitorIcon />}>Pengaturan di tab ini hanya berlaku untuk komputer ini.</Penanda>
              <div className={DUA_KOLOM}>
                <Bagian judul="Printer struk">
                  <div className="grid grid-cols-2 gap-2.5">
                    <Isian vb="cUkuranKertas" label="Ukuran kertas" htmlFor="pengaturan-kertas">
                      <NativeSelect id="pengaturan-kertas" value={l.ukuranKertas} onChange={(e) => setLocalVal("ukuranKertas", e.target.value)} className="w-full">
                        {UKURAN_KERTAS.map((x) => <NativeSelectOption key={x} value={x}>{x}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian vb="cJnsPrinter" label="Cara mencetak struk" htmlFor="pengaturan-cara-cetak">
                      <NativeSelect id="pengaturan-cara-cetak" value={l.jnsPrinter} onChange={(e) => setLocalVal("jnsPrinter", e.target.value)} className="w-full">
                        {JENIS_PRINTER.map((x) => <NativeSelectOption key={x} value={x}>{LABEL_JENIS_PRINTER[x]}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian vb="cJnsPort" label="Sambungan printer" htmlFor="pengaturan-sambungan">
                      <NativeSelect id="pengaturan-sambungan" value={l.jnsPort} onChange={(e) => setLocalVal("jnsPort", e.target.value)} className="w-full">
                        {JENIS_PORT.map((x) => <NativeSelectOption key={x} value={x}>{x}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian vb="tPortPrinter" label="Nama printer" htmlFor="pengaturan-printer">
                      <Input id="pengaturan-printer" value={l.portPrinter} list="daftar-printer-sistem" placeholder="Kosong = printer bawaan Windows" onChange={(e) => setLocalVal("portPrinter", e.target.value)} className="h-8 text-xs" />
                    </Isian>
                    <Isian vb="cbFormatQty" label="Angka jumlah di struk" htmlFor="pengaturan-angka-jml">
                      <NativeSelect id="pengaturan-angka-jml" value={l.formatQty} onChange={(e) => setLocalVal("formatQty", e.target.value)} className="w-full tabular-nums">
                        {FORMAT_QTY.map((x) => <NativeSelectOption key={x} value={x}>{formatPola(x, CONTOH_QTY)}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian vb="cbFormatHrg" label="Angka harga di struk" htmlFor="pengaturan-angka-hrg">
                      <NativeSelect id="pengaturan-angka-hrg" value={l.formatHrg} onChange={(e) => setLocalVal("formatHrg", e.target.value)} className="w-full tabular-nums">
                        {FORMAT_HRG.map((x) => <NativeSelectOption key={x} value={x}>{formatPola(x, CONTOH_HRG)}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                  </div>
                  <datalist id="daftar-printer-sistem">
                    {printers.map((p) => <option key={p} value={p} />)}
                  </datalist>
                  <CheckRow vb="chkKonfirmasiCetak" label="Tanya dulu sebelum mencetak struk" checked={l.tanyaCetakStruk === "1"} onChange={setLocalChk("tanyaCetakStruk")} />
                  <div>
                    <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 text-xs" disabled={sibukUji !== null} onClick={() => void tesCetak()}>
                      {sibukUji === "cetak" ? "Mengirim..." : "Tes Cetak"}
                    </Button>
                  </div>
                </Bagian>

                <div className="flex flex-col gap-7">
                  <Bagian judul="Laci kasir">
                    <CheckRow vb="chkDrawer" label="Buka laci kasir setiap penjualan disimpan" checked={l.drawer === "1"} onChange={setLocalChk("drawer")} />
                    <div>
                      <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 text-xs" disabled={sibukUji !== null} onClick={() => void tesBukaLaci()}>
                        {sibukUji === "laci" ? "Membuka..." : "Tes Buka Laci"}
                      </Button>
                    </div>
                    <details className="group" data-slot="collapsible">
                      <summary data-slot="collapsible-trigger" className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                        <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
                        Lanjutan
                      </summary>
                      <div className="mt-2 grid grid-cols-2 gap-2.5">
                        <Isian vb="tPortDrawer" label="Sambungan laci" htmlFor="pengaturan-port-laci" ket="Kosongkan kalau laci tersambung ke printer struk.">
                          <Input id="pengaturan-port-laci" value={l.portDrawer} list="daftar-printer-sistem" onChange={(e) => setLocalVal("portDrawer", e.target.value)} className="h-8 text-xs" />
                        </Isian>
                        <Isian vb="tKodeDrawer" label="Kode buka laci" htmlFor="pengaturan-kode-laci" ket="Ubah hanya kalau laci tidak terbuka.">
                          <Input id="pengaturan-kode-laci" value={l.kodeDrawer} placeholder={KODE_DRAWER_BAWAAN} onChange={(e) => setLocalVal("kodeDrawer", e.target.value)} className="h-8 text-xs tabular-nums" />
                        </Isian>
                      </div>
                    </details>
                  </Bagian>

                  <Bagian judul="Layar kasir">
                    <Isian vb="cmbModeScan" label="Tempat scan barcode" htmlFor="pengaturan-scan" className="w-56">
                      <NativeSelect id="pengaturan-scan" value={l.modeScan} onChange={(e) => setLocalVal("modeScan", e.target.value)} className="w-full">
                        {LABEL_MODE_SCAN.map((x, i) => <NativeSelectOption key={x} value={String(i)}>{x}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <CheckRow vb="chkKursor" label="Pindah ke kolom Jml setelah barang di-scan" checked={l.kursor === "1"} onChange={setLocalChk("kursor")} />
                    <CheckRow vb="chkDefaultJmlByr" label="Isi jumlah bayar dengan total belanja" checked={l.defaultJmlByr === "1"} onChange={setLocalChk("defaultJmlByr")} />
                  </Bagian>
                </div>

                <Bagian judul="Tampilan" className="@3xl:col-span-2">
                  <div className="flex flex-wrap items-end gap-x-4 gap-y-2.5">
                    <Isian vb="cmbHome" label="Layar pertama setelah masuk" htmlFor="pengaturan-home" className="w-44">
                      <NativeSelect id="pengaturan-home" value={l.home} onChange={(e) => setLocalVal("home", e.target.value)} className="w-full">
                        {HOME.map(([val]) => <NativeSelectOption key={val} value={val}>{val}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian vb="cmbUkuranTampilan" label="Ukuran tampilan" htmlFor="pengaturan-ukuran" className="w-44">
                      <NativeSelect id="pengaturan-ukuran" value={l.ukuranTampilan} onChange={(e) => setLocalVal("ukuranTampilan", e.target.value)} className="w-full"
                        title="Memperbesar huruf, tabel, dan tombol di semua layar komputer ini">
                        {UKURAN_TAMPILAN.map(([val, t]) => <NativeSelectOption key={val} value={val}>{t}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                    <Isian label="Tema" htmlFor="pengaturan-tema" className="w-32">
                      <NativeSelect id="pengaturan-tema" value={tema} onChange={(e) => setTema(e.target.value as Theme)} className="w-full">
                        {TEMA.map(([val, label]) => <NativeSelectOption key={val} value={val}>{label}</NativeSelectOption>)}
                      </NativeSelect>
                    </Isian>
                  </div>
                  <CheckRow vb="chkAutoLoad" label="Tampilkan semua barang begitu Data Barang atau Cari Barang dibuka" checked={l.tampilkanSemuaBarang === "1"} onChange={setLocalChk("tampilkanSemuaBarang")}
                    ket="Di Cari Barang, daftarnya paling banyak 500 barang dan langsung tersaring sambil Anda mengetik." />
                </Bagian>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-bilah px-tepi py-2.5" data-vb="Picture1">
        <div className="flex items-center gap-2">
          <Button type="button" variant="destructive" size="default" data-vb="cBatal" className="h-8 px-2.5 text-xs font-semibold" onClick={batal}>
            Batal
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="default" data-vb="cTutup" className="h-8 gap-1.5 px-2.5 text-xs font-medium" onClick={() => go("home")}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" variant="default" size="default" data-vb="cSimpan" className="h-8 px-4 text-xs font-semibold" onClick={() => void simpan()}>
            Simpan
          </Button>
        </div>
      </div>

      {msg.node}
      {mulaiUlang && (
        <ModalFrame title="KasirJet" onClose={() => window.location.reload()} width={400}
          footer={<Button type="button" autoFocus onClick={() => window.location.reload()}>Muat Ulang</Button>}>
          <div className="flex flex-col gap-3 text-sm">
            <p>Pengaturan tersimpan.</p>
            <p>Aplikasi akan dimuat ulang supaya pengaturan baru berlaku.</p>
          </div>
        </ModalFrame>
      )}
      {profil && <Profil onClose={() => setProfil(false)} />}
    </div>
  );
}

/** FrmZEditProfil: kode, nama, nama user, dan kata sandi akun yang sedang masuk. */
function Profil({ onClose }: { onClose: () => void }) {
  const { user } = useApp();
  const msg = useMsgBox();
  const [sandi, setSandi] = useState("");

  const simpan = async () => {
    if (!sandi) return msg.alert("Kata sandi baru belum diisi.");
    try {
      await api.changePassword("", sandi);
      setSandi("");
      msg.kabar("Kata sandi Anda sudah diganti.");
    } catch (e) {
      msg.alert(errText(e));
    }
  };

  return (
    <ModalFrame title="Profil Pengguna" width={400} onClose={onClose}>
      <div className="flex flex-col font-sans text-xs text-foreground" data-form="FrmZEditProfil">
        <div className={cn("flex flex-col gap-3.5", DIALOG_ISI)}>
        <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/40 p-2.5">
          <div>
            <div className="text-xs text-muted-foreground">Kode Karyawan</div>
            <div className="font-semibold text-foreground" data-vb="lblKode">{user.kodekaryawan || "-"}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Nama Karyawan</div>
            <div className="font-semibold text-foreground" data-vb="lblNama">{user.namakaryawan || "-"}</div>
          </div>
        </div>
        <div className="flex flex-col gap-1" data-vb="tNamaUser">
          <Label className="text-xs font-medium text-foreground">Nama Pengguna</Label>
          <Input aria-label="Nama Pengguna" readOnly value={user.iduser} className="h-8 bg-muted text-xs" />
        </div>
        <div className="flex flex-col gap-1" data-vb="tSandi">
          <Label className="text-xs font-medium text-foreground">Kata Sandi Baru</Label>
          <div className="flex gap-1.5">
            <Input aria-label="Kata Sandi Baru"
              type="password"
              value={sandi}
              autoComplete="new-password"
              placeholder="Ketik kata sandi baru"
              onChange={(e) => setSandi(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void simpan()}
              className="h-8 flex-1 text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="default"
              data-vb="cCek"
              className="h-8 px-2.5 text-xs"
              title="Kenapa kata sandi tidak terlihat?"
              aria-label="Kenapa kata sandi tidak terlihat?"
              onClick={() => msg.alert("Kata sandi Anda disimpan dalam bentuk terenkripsi, jadi tidak bisa ditampilkan. Kalau lupa, isi kata sandi baru lalu simpan.")}
            >
              <CircleHelpIcon className="size-3.5" />
            </Button>
          </div>
        </div>
        </div>
        <div className={DIALOG_KAKI}>
          <Button type="button" variant="outline" size="default" data-vb="cTutup" className="h-8 px-3 text-xs font-medium" onClick={onClose}>
            Tutup
          </Button>
          <Button type="button" variant="default" size="default" data-vb="cSimpan" className="h-8 px-4 text-xs font-semibold" onClick={() => void simpan()}>
            Simpan
          </Button>
        </div>
      </div>
      {msg.node}
    </ModalFrame>
  );
}
