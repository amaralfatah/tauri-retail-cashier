import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import ikon from "../../branding/kasir-jet/icon-small.svg";
import { LatarMerek } from "../components/Merek";

/**
 * FrmZSplash: layar pembuka beberapa saat sebelum halaman masuk. Lamanya tetap (`SPLASH_MS` di App.tsx), jadi tidak ada bilah kemajuan:
 * tidak ada kemajuan yang bisa diukur di sini.
 */
export function Splash(props: { namaUsaha?: string }) {
  const [versi, setVersi] = useState("");
  useEffect(() => { getVersion().then(setVersi).catch(() => undefined); }, []);
  return (
    <LatarMerek pindai className="font-heading">
      <div className="flex max-w-[90vw] flex-col items-center gap-5 text-center" data-form="FrmZSplash">
        <img src={ikon} alt="" draggable={false} className="size-24" />
        <div>
          <div className="text-5xl font-extrabold tracking-tight">KasirJet</div>
          {props.namaUsaha && <div className="mt-2 truncate text-lg font-medium" data-vb="lblDemo">{props.namaUsaha}</div>}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-6 text-center text-xs tabular-nums" data-vb="lblBuild">{versi ? `Versi ${versi}` : ""}</div>
    </LatarMerek>
  );
}
