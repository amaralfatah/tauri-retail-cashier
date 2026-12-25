import { ReactNode } from "react";
import { cn } from "cn";
import { useFokusDialog } from "../lib/fokusDialog";
import { useTopEscape } from "../vb/VbGrid";
import { DIALOG_ISI, DIALOG_KAKI, DIALOG_KOTAK, JudulDialog } from "./KerangkaDialog";

export function Modal(props: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  // Escape hanya menutup jendela paling atas, termasuk dialog VB yang sedang terbuka di bawahnya.
  useTopEscape(props.onClose);
  const fokus = useFokusDialog();

  return (
    <div className="no-print fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      onMouseDown={(ev) => ev.target === ev.currentTarget && props.onClose()}>
      <div {...fokus} role="dialog" aria-modal="true" aria-label={props.title}
        className={cn(DIALOG_KOTAK, "max-h-[92vh] w-full", props.wide ? "max-w-3xl" : "max-w-md")}>
        <JudulDialog judul={props.title} onClose={props.onClose} />
        <div className={cn("flex min-h-0 flex-col gap-3 overflow-auto text-sm", DIALOG_ISI)}>{props.children}</div>
        {props.footer && <footer className={DIALOG_KAKI}>{props.footer}</footer>}
      </div>
    </div>
  );
}

const ALERT_MODERN = {
  error: "border-destructive/30 bg-destructive/10 text-destructive",
  ok: "border-success/30 bg-success/10 text-success",
  info: "border-border bg-muted text-foreground",
} as const;

export function Alert(props: { kind?: "error" | "ok" | "info"; children: ReactNode }) {
  if (!props.children) return null;
  const kind = props.kind ?? "error";
  return <div role="alert" className={cn("rounded-md border px-3 py-2 text-sm wrap-anywhere whitespace-pre-line", ALERT_MODERN[kind])}>{props.children}</div>;
}
