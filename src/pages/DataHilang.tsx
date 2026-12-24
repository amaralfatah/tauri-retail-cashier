import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { lokasiHilang, type DataToko } from "@/api/lokasi";
import { errText } from "../api";
import { pilihBackup, pilihFolder } from "../api/dialog";
import { folderBackup } from "../api/keuangan";
import { DaftarDataToko } from "../components/DaftarDataToko";
import { Alert } from "../components/Modal";
import { useMsgBox } from "../vb/VbGrid";
import { Kartu } from "./PilihanAwal";

/**
 * Folder data toko tidak bisa dibuka, mis. hard disknya terlepas. KasirJet tidak membuat data baru yang kosong; pengguna memasang lagi
 * drivenya, menunjuk folder lain, atau memulihkan file backup. `folder` kosong bila catatan lokasinya sendiri yang rusak.
 */
export function DataHilang(props: { folder: string; onSelesai: () => void }) {
  const msg = useMsgBox();
  const [err, setErr] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [temuan, setTemuan] = useState<DataToko[]>([]);
  const [dipilih, setDipilih] = useState("");
  const [folderCadangan, setFolderCadangan] = useState("");

  useEffect(() => {
    let batal = false;
    void lokasiHilang.cari().then((r) => {
      if (batal || !r) return;
      setTemuan(r.data);
      setDipilih(r.data[0]?.folder ?? "");
      setFolderCadangan(r.folderBackup ?? "");
    }).catch(() => undefined);
    return () => { batal = true; };
  }, []);

  const jalan = async (f: () => Promise<void>) => {
    if (sibuk) return;
    setSibuk(true);
    setErr("");
    try { await f(); props.onSelesai(); } catch (e) { setErr(errText(e)); } finally { setSibuk(false); }
  };
  const pilih = async () => {
    const f = await pilihFolder();
    if (f) await jalan(() => lokasiHilang.pakai(f));
  };
  const pulihkan = async () => {
    const f = await pilihBackup(folderBackup.get() || folderCadangan || undefined);
    if (f) msg.confirm("KasirJet akan memakai data dari file backup ini dan menyimpannya di drive Windows. Transaksi yang dibuat setelah backup itu tidak ikut. Lanjutkan?",
      () => void jalan(() => lokasiHilang.pulihkan(f)), "Pulihkan backup", undefined, "Ya, pulihkan");
  };
  const ada = temuan.length > 0;

  return (
    <Kartu judul="Data toko belum bisa dibuka"
      kaki={<>
        <Button type="button" variant="outline" className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => void pulihkan()}>Pulihkan backup</Button>
        <Button type="button" variant="outline" className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => void pilih()}>Pilih folder data</Button>
        <Button type="button" key={ada ? "lain" : "utama"} variant={ada ? "outline" : "default"} autoFocus={!ada} className="h-8 text-xs font-semibold" disabled={sibuk} onClick={() => void jalan(lokasiHilang.cobaLagi)}>Coba lagi</Button>
        {ada && (
          <Button type="button" autoFocus className="h-8 text-xs font-semibold" disabled={sibuk || !dipilih} onClick={() => void jalan(() => lokasiHilang.pakai(dipilih))}>
            Pakai data ini
          </Button>
        )}
      </>}>
      {props.folder
        ? <p>Data toko Anda disimpan di <strong className="break-all">{props.folder}</strong>, tetapi KasirJet tidak menemukannya di sana.</p>
        : <p>KasirJet tidak bisa membaca catatan tempat data toko Anda disimpan.</p>}
      <p>KasirJet tidak membuat data baru, supaya data Anda tidak tertukar dengan data kosong.</p>
      {ada ? (
        <>
          <p>Kami menemukan data toko di tempat lain. Kalau ini data toko Anda, pakai data ini.</p>
          <DaftarDataToko data={temuan} dipilih={dipilih} onPilih={setDipilih} disabled={sibuk} />
        </>
      ) : (
        <p>Pastikan hard disk tempat data itu terpasang, lalu tekan Coba lagi. Kalau hard disknya rusak, pulihkan data Anda dari file backup.</p>
      )}
      {err && <Alert>{err}</Alert>}
      {msg.node}
    </Kartu>
  );
}
