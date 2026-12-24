import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errText } from "../api";
import { pilihFolder } from "../api/dialog";
import { dbApi, folderBackup } from "../api/keuangan";
import { hurufDrive, lokasi as lokasiApi } from "../api/lokasi";
import { useApp } from "../appContext";
import { useBelumDisimpan } from "../lib/belumDisimpan";
import { useMsgBox } from "../vb/VbGrid";
import { useStatusPusat } from "../lib/statusPusat";
import { KunciPusat, useKunciPusat } from "../components/KunciPusat";

/** Pengaturan Database (FrmZDatabase): lokasi data toko (database dan foto) dan folder backup. Memindahkan data hanya untuk Manager. Pilihan backup otomatis ada di Alat Bantu Program, tab Backup Data. */
export function Database() {
  const { go, ditolak, user, reloadSetting } = useApp();
  const msg = useMsgBox();
  const [lokasi, setLokasi] = useState("");
  const [backup, setBackup] = useState("");
  const [tersimpan, setTersimpan] = useState("");
  const kunci = useKunciPusat();
  const pusat = useStatusPusat().komputer?.mode === "pusat";
  const [saran, setSaran] = useState("");
  /** Yang sedang dikerjakan (memindahkan data), atau kosong. */
  const [sibuk, setSibuk] = useState("");
  const manager = user.level === "Manager";

  const muat = () => dbApi.info().then((i) => {
    setLokasi(i?.path ?? "");
    setSaran(i?.saran_lokasi ?? "");
    const f = folderBackup.get() || i?.folder_backup || "";
    setBackup(f);
    setTersimpan(f);
  }).catch((e) => msg.alert(errText(e)));
  useEffect(() => { void muat(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useBelumDisimpan("database", backup.trim() !== tersimpan.trim());

  // Esc menutup layar ini. Dialog yang sedang terbuka menangkap Esc lebih dulu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !sibuk) { e.preventDefault(); go("home"); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tesKoneksi = async () => {
    try {
      const r = await dbApi.cek(false);
      msg.alert(r.ok ? "Koneksi ke database berhasil." : `Database bermasalah: ${(r.masalah ?? []).slice(0, 3).join("; ")}. Coba menu Alat Bantu Program untuk memeriksa dan memperbaikinya.`);
    } catch (e) { msg.alert(errText(e)); }
  };

  const pindahkan = (folder: string) => msg.confirm(
    `Pindahkan data toko ke ${folder}? KasirJet menyalin data dan foto barang, memeriksa salinannya, lalu memakai data di tempat baru. Selesaikan dulu transaksi yang sedang berjalan di semua komputer, dan jangan matikan komputer ini.${pusat ? " Setelah itu, komputer kasir perlu masuk lagi." : ""}`,
    () => void (async () => {
      setSibuk("Memindahkan data toko. Jangan tutup KasirJet atau matikan komputer.");
      try {
        const r = await lokasiApi.pindah(folder);
        await reloadSetting().catch(() => undefined);
        await muat();
        msg.alert(`Data toko sekarang disimpan di ${r.folder}.${r.cadangan ? ` Salinan data sebelum dipindah ada di ${r.cadangan}.` : ""}`);
      } catch (e) { msg.alert(errText(e)); } finally { setSibuk(""); }
    })(), "Pindahkan data toko",
  );

  const pakaiData = (folder: string, nama: string, waktu: string) => msg.confirm(
    `Di ${folder} sudah ada data toko${nama ? ` ${nama}` : ""}, terakhir diubah ${waktu}. Pakai data itu? Data yang sekarang dipakai disimpan sebagai salinan, lalu Anda perlu masuk lagi.`,
    () => void (async () => {
      setSibuk("Membuka data toko.");
      try {
        const r = await lokasiApi.pakai(folder);
        setTimeout(() => window.location.reload(), 2500);
        msg.alert(`KasirJet sekarang memakai data di ${r.folder}.${r.cadangan ? ` Salinan data sebelumnya ada di ${r.cadangan}.` : ""} Silakan masuk lagi.`);
      } catch (e) { setSibuk(""); msg.alert(errText(e)); }
    })(), "Pakai data lain", undefined, "Ya, pakai data itu",
  );

  const pilihLokasi = async () => {
    const p = await pilihFolder();
    if (!p) return;
    try {
      const r = await lokasiApi.periksa(p);
      if (lokasi.startsWith(r.folder) && /^[\\/][^\\/]+$/.test(lokasi.slice(r.folder.length))) msg.alert("Data toko Anda memang sudah disimpan di folder itu.");
      else if (r.data) pakaiData(r.folder, r.data.namaToko, r.data.waktu);
      else pindahkan(r.folder);
    } catch (e) { msg.alert(errText(e)); }
  };

  const simpan = () => msg.confirm("Simpan pengaturan database ini?", () => {
    folderBackup.set(backup);
    setTersimpan(backup);
    msg.kabar("Pengaturan database sudah disimpan.");
  });

  const pilihFolderBackup = async () => {
    const p = await pilihFolder();
    if (p) setBackup(p);
  };

  // Kalau data masih di drive Windows, sarannya memindahkan data, bukan backup.
  const drive = hurufDrive(lokasi);
  const satuDrive = drive !== "C" && drive === hurufDrive(backup) ? drive : "";

  if (kunci.terkunci) {
    return (
      <div className="vb-modern flex h-full flex-col justify-between gap-4 bg-background p-4 font-sans text-xs text-foreground" data-form="FrmZDatabase">
        <KunciPusat />
        <div className="flex justify-end border-t border-border pt-3">
          <Button type="button" variant="outline" size="default" data-vb="cTutup" className="h-8 gap-1.5 border-foreground/20 bg-background px-2.5 text-xs font-medium text-foreground shadow-xs" onClick={() => go("home")}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="vb-modern flex h-full flex-col justify-between gap-4 bg-background p-4 font-sans text-xs text-foreground" data-form="FrmZDatabase">
      <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-3.5">
        <div className="flex flex-col gap-1.5" data-vb="tLokasiData">
          <Label className="text-xs font-medium text-foreground">Lokasi File Data</Label>
          <div className="flex items-center gap-1.5">
            <Input aria-label="Lokasi File Data" readOnly value={lokasi} title={lokasi} className="h-7 flex-1 border-isian bg-muted/70 text-xs text-foreground/85" />
            {manager && (
              <Button type="button" variant="outline" size="sm" data-vb="cOpenFolder" className="h-7 px-2.5 text-xs"
                title="Pilih lokasi data toko" aria-label="Pilih lokasi data toko" disabled={!!sibuk} onClick={() => void pilihLokasi()}>
                ...
              </Button>
            )}
          </div>
          {sibuk && <p role="status" className="text-xs font-semibold text-foreground">{sibuk}</p>}
          {!sibuk && manager && saran && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 text-xs text-foreground">Data toko ada di drive Windows, jadi bisa ikut terhapus saat Windows dipasang ulang.</p>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => pindahkan(saran)}>Pindahkan ke {saran}</Button>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5" data-vb="tLokasiBackup">
          <Label className="text-xs font-medium text-foreground">Lokasi Folder Backup</Label>
          <div className="flex items-center gap-1.5">
            <Input aria-label="Lokasi Folder Backup"
              value={backup}
              onChange={(e) => setBackup(e.target.value)}
              placeholder="Folder tempat menyimpan cadangan database"
              className="h-7 flex-1 border-isian bg-background font-mono text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-vb="cOpenFolderBackup"
              className="h-7 px-2.5 text-xs"
              title="Pilih lokasi folder backup"
              aria-label="Pilih lokasi folder backup"
              onClick={() => void pilihFolderBackup()}
            >
              ...
            </Button>
          </div>
          {satuDrive && <p className="text-xs text-foreground">Data toko dan backup ada di drive {satuDrive} yang sama. Pilih folder backup di drive lain, supaya backup tetap ada kalau drive itu rusak.</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-foreground">Backup otomatis diatur di Alat Bantu Program, tab Backup Data.</p>
          {!ditolak?.has("mnPengaturanAlat") && (
            <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => go("alat")}>Buka Backup Data</Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="default" disabled={!!sibuk} data-vb="cBatal" className="h-8 border-destructive/40 bg-background px-2.5 text-xs font-medium text-destructive shadow-xs hover:bg-destructive/10 hover:text-destructive" onClick={() => void muat()}>
            Batal
          </Button>
          <Button type="button" variant="outline" size="default" disabled={!!sibuk} data-vb="cTes" className="h-8 border-foreground/20 bg-background px-2.5 text-xs font-medium text-foreground shadow-xs" onClick={() => void tesKoneksi()}>
            Tes Koneksi
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="default" disabled={!!sibuk} data-vb="cTutup" className="h-8 gap-1.5 border-foreground/20 bg-background px-2.5 text-xs font-medium text-foreground shadow-xs" onClick={() => go("home")}>
            <span>Tutup</span>
            <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
          </Button>
          <Button type="button" variant="default" size="default" disabled={!!sibuk} data-vb="cSimpan" className="h-8 px-3.5 text-xs font-semibold shadow-xs" onClick={simpan}>
            Simpan
          </Button>
        </div>
      </div>
      {msg.node}
    </div>
  );
}
