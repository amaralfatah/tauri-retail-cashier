import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type AkunReset } from "../api";
import { useApp } from "../appContext";
import { useStatusPusat } from "../lib/statusPusat";

/**
 * Untuk pengelola yang bukan Manager: sebut akun Manager yang ada di toko ini, dan beri jalan untuk masuk atau membuatnya.
 * Data dari Toko Pro lama sering punya `ADMIN` (Manager) dan `Admin` (dulu Supervisor), atau tidak punya Manager sama sekali.
 */
export function PetunjukManager() {
  const { user, keLupaSandi } = useApp();
  const { komputer } = useStatusPusat();
  const pengelola = !["Manager", "Kasir", "Lainnya"].includes(user.level);
  const diKasir = komputer?.mode === "kasir";
  const [akun, setAkun] = useState<AkunReset[] | null>(null);
  useEffect(() => {
    if (!pengelola || !komputer || diKasir) return;
    let batal = false;
    api.resetDaftarManager().then((d) => { if (!batal) setAkun(Array.isArray(d) ? d : []); }).catch(() => undefined);
    return () => { batal = true; };
  }, [pengelola, komputer === null, diKasir]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pengelola || diKasir || !akun?.length) return null;
  const manager = akun.filter((a) => a.level === "Manager").map((a) => a.iduser);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-border bg-muted px-3 py-2 text-xs text-foreground" data-slot="petunjuk-manager">
      <p className="min-w-0 flex-1 basis-72">
        Anda masuk sebagai <b>{user.iduser}</b> ({user.level}).{" "}
        {manager.length
          ? <>Akun Manager di toko ini: <b>{manager.join(", ")}</b>. Huruf besar dan kecil pada nama akun dibedakan.</>
          : <>Toko ini belum punya akun Manager. Minta kode dari pengembang KasirJet untuk menjadikan salah satu akun sebagai Manager.</>}
      </p>
      <Button type="button" variant="outline" size="sm" className="h-8 bg-background px-3 text-xs font-medium" onClick={keLupaSandi}>
        {manager.length ? "Lupa kata sandi Manager" : "Buat akun Manager"}
      </Button>
    </div>
  );
}
