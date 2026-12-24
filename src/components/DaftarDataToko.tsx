import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { DataToko } from "@/api/lokasi";
import { cn } from "cn";

/** Pilihan data toko yang ditemukan di komputer ini, yang terakhir diubah lebih dulu. */
export function DaftarDataToko(props: { data: DataToko[]; dipilih: string; onPilih: (folder: string) => void; disabled?: boolean }) {
  return (
    <RadioGroup value={props.dipilih} onValueChange={(v) => props.onPilih(String(v))} disabled={props.disabled} aria-label="Data toko yang ditemukan" className="gap-2">
      {props.data.map((d) => (
        <label key={d.folder} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3", props.dipilih === d.folder ? "border-primary ring-1 ring-primary" : "border-border")}>
          <RadioGroupItem value={d.folder} className="mt-0.5" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold text-foreground">{d.namaToko || "Tanpa nama toko"}</span>
            <span className="text-xs break-all text-foreground">{d.folder}</span>
            <span className="text-xs text-muted-foreground">Terakhir diubah {d.waktu}</span>
          </span>
        </label>
      ))}
    </RadioGroup>
  );
}
