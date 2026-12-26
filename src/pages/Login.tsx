import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { api, errText, User } from "../api";
import { Alert } from "../components/Modal";
import { LupaPasswordDialog } from "../components/LupaPasswordDialog";
import { LatarMerek, Merek } from "../components/Merek";
import { MasalahPusat, masalahLogin, SambungUlang } from "../components/SambungUlang";
import { PembaruanDialog } from "../components/PembaruanDialog";
import { dariPusat } from "../api/pusat";
import { mintaPembaruan, usePembaruan } from "../lib/pembaruan";
import { pusatLebihBaru, useStatusPusat } from "../lib/statusPusat";
import { DIALOG_ISI, DIALOG_KAKI, DIALOG_KOTAK, JudulDialog } from "../components/KerangkaDialog";

/** Pindah fokus ke kontrol bernama `name` di dalam wadah. */
function focusCtl(root: HTMLElement | null, name: string) {
  (root?.querySelector(`[data-vb="${name}"] input, [data-vb="${name}"] button`) as HTMLElement | null)?.focus();
}

function Dialog(props: { title: string; width: number; children: React.ReactNode; onClose?: () => void }) {
  return (
    <div
      style={{ width: props.width }}
      className={cn(DIALOG_KOTAK, "max-w-[95vw]")}
    >
      <JudulDialog judul={props.title} onClose={props.onClose} />
      {props.children}
    </div>
  );
}

export function Login(props: { namaUsaha?: string; lupaAwal?: boolean; onLogin: (u: User) => void; onSambungUlang: () => void }) {
  const [iduser, setIduser] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  /** Pesan `err` berasal dari sambungan ke Pusat, jadi tidak diulang bila sebabnya sudah tampil di kartu. */
  const [errPusat, setErrPusat] = useState(false);
  const [lupa, setLupa] = useState(!!props.lupaAwal);
  const [sambungUlang, setSambungUlang] = useState(false);
  const { komputer } = useStatusPusat();
  const masalah = masalahLogin(komputer);
  const { versi, mengecek } = usePembaruan();
  /** Pusat menolak login dari versi yang lebih lama, jadi Login pun mengantar ke pembaruan. */
  const perluPerbarui = komputer?.mode === "kasir" && pusatLebihBaru(komputer.kasir, versi);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!lupa) focusCtl(root.current, "tNamaUser"); }, [lupa]);

  // Toko baru: akun bawaannya belum punya kata sandi, jadi pemilik toko perlu diberi tahu cara masuk pertama kali.
  const [akunAwal, setAkunAwal] = useState(false);
  useEffect(() => { api.akunAwal().then(setAkunAwal).catch(() => undefined); }, []);

  const masuk = async () => {
    if (busy) return;
    if (perluPerbarui) { if (!mengecek) void mintaPembaruan(); return; }
    setErrPusat(false);
    if (!iduser.trim()) { setErr("Nama user belum diisi."); focusCtl(root.current, "tNamaUser"); return; }
    setBusy(true);
    setErr("");
    try {
      props.onLogin(await api.login(iduser, password));
    } catch (e) {
      setErr(errText(e));
      setErrPusat(typeof e === "string" && dariPusat(e));
      setPassword("");
      focusCtl(root.current, "tSandi");
    } finally {
      setBusy(false);
    }
  };

  const batal = async () => {
    try { await getCurrentWindow().close(); } catch { window.close(); }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); void batal(); return; }
    if (e.key !== "Enter") return;
    const name = (e.target as HTMLElement).closest("[data-vb]")?.getAttribute("data-vb");
    if (name === "tNamaUser") { e.preventDefault(); focusCtl(root.current, "tSandi"); }
    else if (name === "tSandi") { e.preventDefault(); void masuk(); }
  };

  if (lupa) return <LupaPasswordDialog onTutup={() => setLupa(false)} onSelesai={props.onLogin} />;

  return (
    <>
    <LatarMerek ref={root} className="p-3" onKeyDown={onKey}>
      <div className="vb-modern min-h-0 w-[400px] max-w-[95vw] overflow-auto rounded-xl border border-border bg-card p-7 text-foreground shadow-2xl [@media(max-height:640px)]:p-5">
        <div className="flex flex-col gap-5 font-sans text-xs text-foreground [@media(max-height:640px)]:gap-4" data-form="FrmZLogin">
          <div className="flex flex-col gap-3">
            <Merek />
            <h1 className="text-sm font-medium text-foreground" data-vb="lblNama">{props.namaUsaha || "Masuk untuk mulai bekerja"}</h1>
          </div>

          {komputer && <MasalahPusat k={komputer} onSambungUlang={() => setSambungUlang(true)} />}
          {akunAwal && (
            <p className="rounded-md border border-border bg-muted/40 p-2.5 text-xs text-foreground">
              Baru pertama kali masuk? Ketik <strong>admin</strong> di Nama User dan <strong>admin</strong> di Kata Sandi. Setelah itu Anda membuat kata sandi sendiri.
            </p>
          )}

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5" data-vb="tNamaUser">
              <Label className="text-xs font-medium text-foreground">Nama User</Label>
              <Input aria-label="Nama User"
                value={iduser}
                disabled={busy}
                onChange={(e) => setIduser(e.target.value)}
                className="h-9 border-isian bg-card text-sm"
              />
            </div>
            <div className="flex flex-col gap-1.5" data-vb="tSandi">
              <Label className="text-xs font-medium text-foreground">Kata Sandi</Label>
              <Input aria-label="Kata Sandi"
                type="password"
                value={password}
                disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 border-isian bg-card text-sm"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <div data-vb="cBatal">
              <Button type="button" variant="outline" size="default" className="h-9 min-w-20 text-xs font-medium" onClick={batal}>
                <span>Batal</span>
                <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
              </Button>
            </div>
            <div data-vb="cLogin" className="flex-1">
              <Button type="button" variant={perluPerbarui ? "outline" : "default"} size="default" disabled={busy} className="h-9 w-full text-xs font-semibold" onClick={masuk}>
                <span>Login</span>
                <Kbd className={perluPerbarui ? "border border-border bg-muted text-foreground" : "border border-primary-foreground/45 bg-transparent text-primary-foreground"}>Enter</Kbd>
              </Button>
            </div>
          </div>
          <div className="-mt-2 flex justify-center">
            <Button type="button" variant="link" size="sm" disabled={busy} className="h-6 text-xs" onClick={() => setLupa(true)}>
              Lupa kata sandi?
            </Button>
          </div>
        </div>
      </div>
      {err && !(errPusat && masalah) && <div className="w-[400px] flex-none max-w-[95vw] rounded-md bg-card"><Alert>{err}</Alert></div>}
    </LatarMerek>
    {/* Di luar LatarMerek, supaya Enter dan Esc di dialog tidak ikut ditangani layar Login. */}
    {sambungUlang && komputer && <SambungUlang k={komputer} onTutup={() => setSambungUlang(false)} onSelesai={props.onSambungUlang} />}
    <PembaruanDialog />
    </>
  );
}

/** Dialog ganti kata sandi. */
export function GantiPassword(props: { wajib?: boolean; onDone: () => void; onCancel?: () => void }) {
  const [old, setOld] = useState(props.wajib ? "admin" : "");
  const [nw, setNw] = useState("");
  const [ulang, setUlang] = useState("");
  const [err, setErr] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => { focusCtl(root.current, props.wajib ? "baru" : "lama"); }, [props.wajib]);

  const simpan = async () => {
    if (!nw) return setErr("Kata sandi baru belum diisi.");
    if (nw !== ulang) return setErr("Kata sandi baru dan ulangannya belum sama.");
    try {
      await api.changePassword(old, nw);
      props.onDone();
    } catch (e) {
      setErr(errText(e));
    }
  };

  const rows: [string, string, string, (v: string) => void][] = [];
  if (!props.wajib) rows.push(["lama", "Kata Sandi Lama", old, setOld]);
  rows.push(["baru", "Kata Sandi Baru", nw, setNw], ["ulang", "Ulangi Kata Sandi", ulang, setUlang]);

  return (
    <LatarMerek ref={root}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); void simpan(); }
        else if (e.key === "Escape" && props.onCancel) { e.preventDefault(); props.onCancel(); }
      }}>
      <Dialog title={props.wajib ? "Buat Kata Sandi Baru" : "Ganti Kata Sandi"} width={400} onClose={props.onCancel}>
        <div className={cn("flex flex-col gap-3.5 font-sans text-xs text-foreground", DIALOG_ISI)}>
          {props.wajib && (
            <div className="rounded-md border border-border bg-muted/40 p-2.5 text-xs text-muted-foreground">
              Akun Anda masih memakai kata sandi sementara. Buat kata sandi baru dulu sebelum melanjutkan.
            </div>
          )}
          {rows.map(([n, cap, val, set]) => (
            <div key={n} className="flex flex-col gap-1.5" data-vb={n}>
              <Label className="text-xs font-medium text-foreground">{cap}</Label>
              <Input aria-label={cap} type="password" value={val} onChange={(e) => set(e.target.value)} autoComplete="off" className="h-8 border-isian bg-background text-xs" />
            </div>
          ))}
        </div>
        <div className={DIALOG_KAKI}>
            {props.onCancel && (
              <Button type="button" variant="outline" size="default" className="h-8 text-xs font-medium" onClick={props.onCancel}>
                <span>Batal</span>
                <Kbd className="border border-border bg-muted text-foreground">Esc</Kbd>
              </Button>
            )}
            <Button type="button" size="default" className="h-8 text-xs font-semibold" onClick={simpan}>
              <span>Simpan</span>
              <Kbd className="border border-primary-foreground/45 bg-transparent text-primary-foreground">Enter</Kbd>
            </Button>
        </div>
      </Dialog>
      {err && <div className="w-[400px] max-w-[95vw] rounded-md bg-card"><Alert>{err}</Alert></div>}
    </LatarMerek>
  );
}
