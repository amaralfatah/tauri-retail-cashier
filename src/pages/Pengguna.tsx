import { ChevronDownIcon, ChevronRightIcon, CircleHelpIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api, errText, Row } from "../api";
import { useApp } from "../appContext";
import { Modal } from "../components/Modal";
import { PetunjukManager } from "../components/PetunjukManager";
import { useBelumDisimpan } from "../lib/belumDisimpan";
import { berkasApi } from "../api/berkas";
import { formCaption } from "../vb/VbForm";
import { allowedFor, centangTetap, MENU, MENU_AKSES, MenuNode } from "../vb/shell";
import { GridCol, ToolItem, useMsgBox, useTopEscape, VbGrid, VbToolbar } from "../vb/VbGrid";
import { useDaftarFile } from "./daftarFile";

/** Level yang bisa dipilih, sama dengan `LEVELS` di auth.rs. */
const LEVELS = ["Kasir", "Admin", "Manager"];
const KETERANGAN_LEVEL: Record<string, string> = {
  Kasir: "Untuk berjualan dan melihat laporan penjualan dan stok. Menu lain tidak bisa dibuka kasir, jadi tidak bisa Anda centang.",
  Admin: "Untuk orang kepercayaan Anda. Bisa membuka menu yang Anda centang di bawah.",
  Manager: "Untuk pemilik toko. Bisa membuka menu yang Anda centang di bawah dan menambah komputer kasir. Menu Pengaturan selalu bisa dibuka Manager.",
};
const ACTIONS = ["Baru", "Hapus", "Filter", "Refresh", "Export", "Cetak", "Tutup"];

const status = (r: Row) => (Number(r.aktif ?? 1) === 0 ? "Nonaktif" : Number(r.belum_ada_password) === 1 ? "Belum ada kata sandi" : "Aktif");

const COLS: GridCol<Row>[] = [
  { title: "No", width: 42, align: "right", render: (_, i) => i + 1 },
  { title: "Nama Pengguna", width: 130, render: (r) => r.iduser },
  { title: "Level", width: 95, render: (r) => r.level },
  { title: "Karyawan", width: 160, render: (r) => r.namakaryawan ?? "" },
  { title: "Status", width: 135, render: status },
];

/* ---- Hak akses: pohon menu dengan kotak centang ---- */
const daun = (n: MenuNode): MenuNode[] => (n.children.length ? n.children.flatMap(daun) : [n]);
const SEMUA_DAUN = MENU.flatMap(daun);

/** Menu yang dicentang untuk pengguna baru: semua, atau hanya yang boleh dibuka kasir. */
const bawaan = (level: string) => new Set(SEMUA_DAUN.filter((n) => allowedFor(level === "Kasir", n)).map((n) => n.id));

/** Samakan centang dengan yang benar-benar berlaku untuk level itu. */
const rapikanAkses = (level: string, akses: Iterable<string>) => {
  const s = new Set(akses);
  for (const d of SEMUA_DAUN) {
    const tetap = centangTetap(level, d);
    if (tetap === true) s.add(d.id);
    else if (tetap === false) s.delete(d.id);
  }
  return s;
};

function Cabang(props: { node: MenuNode; akses: Set<string>; buka: Set<string>; level: string; ubah: (ids: string[], on: boolean) => void; lipat: (id: string) => void }) {
  const { node, akses, buka } = props;
  const anak = node.children;
  // Centang induk mengikuti menu di bawahnya yang masih bisa diubah.
  const semua = daun(node);
  const bebas = semua.filter((d) => centangTetap(props.level, d) === undefined);
  const disabled = bebas.length === 0;
  const ids = (disabled ? semua : bebas).map((d) => d.id);
  const n = ids.filter((i) => akses.has(i)).length;
  const penuh = n === ids.length;
  const sebagian = n > 0 && !penuh;
  return (
    <li>
      <div className="hk-baris flex h-6 items-center">
        {anak.length ? (
          <button
            type="button"
            data-slot="tree-toggle"
            className="hk-panah flex size-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-muted-foreground hover:text-foreground"
            aria-label={`${buka.has(node.id) ? "Tutup" : "Buka"} ${node.caption}`}
            aria-expanded={buka.has(node.id)}
            onClick={() => props.lipat(node.id)}
          >
            {buka.has(node.id) ? <ChevronDownIcon className="size-3.5" /> : <ChevronRightIcon className="size-3.5" />}
          </button>
        ) : <span className="hk-panah w-6" />}
        <label data-slot="tree-label" className="flex min-h-6 cursor-pointer items-center gap-1.5 text-xs text-foreground has-disabled:cursor-default has-disabled:text-muted-foreground">
          <input
            data-slot="tree-check"
            type="checkbox"
            className="size-4 accent-primary"
            checked={penuh}
            disabled={disabled}
            ref={(el) => { if (el) el.indeterminate = sebagian; }}
            onChange={(e) => props.ubah(ids, e.target.checked)}
          />
          <span>{node.caption}</span>
        </label>
      </div>
      {anak.length > 0 && buka.has(node.id) && (
        <ul className="m-0 list-none pl-4">{anak.map((c) => <Cabang key={c.id} {...props} node={c} />)}</ul>
      )}
    </li>
  );
}

interface Isian { iduser: string; level: string; kodekaryawan: string; namakaryawan: string; password: string }
const KOSONG: Isian = { iduser: "", level: "", kodekaryawan: "", namakaryawan: "", password: "" };

/** Isian dan hak akses dalam satu teks, untuk dibandingkan dengan keadaan yang tersimpan. */
const sidik = (f: Isian, akses: Set<string>) => JSON.stringify([f.iduser, f.level, f.kodekaryawan, f.password, [...akses].sort()]);

/** FrmZPengguna (Daftar Pengguna): daftar user di kiri, isian user di kanan. */
export function Pengguna() {
  const { user, go } = useApp();
  useTopEscape(() => go("home"));
  const msg = useMsgBox();
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [f, setF] = useState<Isian>(KOSONG);
  const [baru, setBaru] = useState(true);
  const [pilihKar, setPilihKar] = useState(false);
  const [akses, setAkses] = useState<Set<string>>(() => bawaan(""));
  /** Keadaan tersimpan dari pengguna yang sedang tampil: isian dan hak aksesnya. */
  const [awalF, setAwalF] = useState<Isian>(KOSONG);
  const [awalAkses, setAwalAkses] = useState<Set<string>>(akses);
  const kotor = sidik(f, akses) !== sidik(awalF, awalAkses);
  useBelumDisimpan("pengguna", kotor);
  const [buka, setBuka] = useState<Set<string>>(new Set());
  const [bukaSemua, setBukaSemua] = useState(false);
  const [filter, setFilter] = useState({ cari: "", level: "", status: "" });
  const [showFilter, setShowFilter] = useState(false);

  const muat = useCallback(() => {
    api.listUsers().then((r) => setRows(Array.isArray(r) ? r : [])).catch((e) => msg.alert(errText(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(muat, [muat]);

  const tampil = useMemo(() => rows.filter((r) => {
    const c = filter.cari.trim().toLowerCase();
    if (c && !String(r.iduser).toLowerCase().includes(c) && !String(r.namakaryawan ?? "").toLowerCase().includes(c)) return false;
    if (filter.level && r.level !== filter.level) return false;
    return !filter.status || status(r) === filter.status;
  }), [rows, filter]);
  const file = useDaftarFile(formCaption("FrmZPengguna"), COLS, tampil, msg);

  if (user.level === "Kasir") return <div className="vbm-area" />;

  /** Tampilkan isian dan hak akses yang sama dengan yang tersimpan, jadi belum ada yang perlu disimpan. */
  const pasangIsian = (x: Isian) => { setF(x); setAwalF(x); };
  const pasangAkses = (x: Set<string>) => { setAkses(x); setAwalAkses(x); };
  /** Berpindah pengguna mengganti isian di kanan, jadi tanya dulu kalau ada perubahan yang belum disimpan. */
  const tanyaDulu = (aksi: () => void) => {
    if (!kotor) return aksi();
    msg.confirm(
      `Perubahan ${baru ? "untuk pengguna baru" : `pada pengguna ${f.iduser}`} belum disimpan dan akan hilang. Tetap lanjutkan?`,
      aksi, "Perubahan belum disimpan", undefined, "Ya, lanjutkan",
    );
  };
  const muatAkses = (id: string, level: string) => {
    berkasApi.userAkses(id)
      .then((l) => pasangAkses(rapikanAkses(level, (Array.isArray(l) ? l : []).filter((m) => Number(m.akses) > 0 && SEMUA_DAUN.some((d) => d.id === m.idmenu)).map((m) => m.idmenu))))
      .catch((e) => msg.alert(errText(e)));
  };
  const ubahAkses = (ids: string[], on: boolean) => setAkses((o) => { const n = new Set(o); ids.forEach((i) => (on ? n.add(i) : n.delete(i))); return n; });
  const lipat = (id: string) => setBuka((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });
  const semuaInduk = () => new Set(MENU_AKSES.flatMap(function induk(n: MenuNode): string[] { return n.children.length ? [n.id, ...n.children.flatMap(induk)] : []; }));

  const pilih = (key: string | null) => {
    if (!kotor) return tampilkan(key);
    if (key === sel) return;
    // Baris dipilih saat tombol mouse ditekan. Ditunda, supaya kursor tidak ditarik kembali dari dialog ke tabel.
    setTimeout(() => tanyaDulu(() => tampilkan(key)), 0);
  };
  const tampilkan = (key: string | null) => {
    setSel(key);
    const r = rows.find((x) => x.iduser === key);
    if (!r) return;
    setBaru(false);
    pasangIsian({ iduser: r.iduser, level: r.level ?? "", kodekaryawan: r.kodekaryawan ?? "", namakaryawan: r.namakaryawan ?? "", password: "" });
    muatAkses(r.iduser, r.level ?? "");
  };
  const tambah = () => { setSel(null); setBaru(true); pasangIsian(KOSONG); pasangAkses(bawaan("")); };

  const simpan = async () => {
    try {
      await api.saveUser({ iduser: f.iduser, level: f.level, kodekaryawan: f.kodekaryawan, password: f.password }, baru);
      const id = f.iduser.trim();
      await berkasApi.saveUserAkses(id, [...akses]);
      const r = await api.listUsers();
      setRows(r);
      const hit = r.find((x) => x.iduser === id);
      if (hit) {
        setSel(id);
        setBaru(false);
        setAwalAkses(akses);
        pasangIsian({ iduser: hit.iduser, level: hit.level ?? "", kodekaryawan: hit.kodekaryawan ?? "", namakaryawan: hit.namakaryawan ?? "", password: "" });
      }
      msg.kabar("Data pengguna sudah tersimpan.");
    } catch (e) {
      msg.alert(errText(e));
    }
  };

  const hapus = () => {
    if (!sel) return msg.alert("Pilih dulu pengguna yang akan dihapus.");
    msg.confirm(`Anda akan menghapus pengguna ${sel}. Pengguna yang dihapus tidak bisa dikembalikan.`, async () => {
      try {
        await api.deleteUser(sel);
        tambah();
        muat();
      } catch (e) {
        msg.alert(errText(e));
      }
    }, undefined, undefined, true);
  };

  const handlers: Record<string, () => void> = {
    Baru: () => tanyaDulu(tambah), Hapus: hapus, Filter: () => setShowFilter(true),
    Refresh: () => { setFilter({ cari: "", level: "", status: "" }); muat(); },
    Export: () => void file.ekspor(), Cetak: () => void file.cetak(), Tutup: () => go("home"),
  };
  const sepBefore = new Set(["Filter", "Export", "Tutup"]);
  const sendiri = !baru && f.iduser === user.iduser;
  const tanpaSandi = !!f.iduser && !f.password && (baru || Number(rows.find((r) => r.iduser === f.iduser)?.belum_ada_password) === 1);
  const toolItems: ToolItem[] = ACTIONS.map((c) => ({ caption: c, primary: false, onClick: handlers[c] ?? (() => undefined), sepBefore: sepBefore.has(c) }));

  return (
    <div className="vb-modern flex h-full min-h-0 flex-col bg-background font-sans text-foreground" data-form="FrmZPengguna">
      <div data-vb="tbMenu">
        <VbToolbar items={toolItems} />
      </div>
      {user.level !== "Manager" && <div className="px-tepi pt-3 empty:hidden"><PetunjukManager /></div>}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 px-tepi py-3 max-lg:grid-rows-[180px_auto] max-lg:overflow-auto lg:grid-cols-[minmax(360px,1fr)_420px]">
        <div className="min-h-0 flex-1" data-vb="lsData">
          <VbGrid cols={COLS} rows={tampil} rowKey={(r) => r.iduser} selected={sel} onSelect={pilih} />
        </div>

        <div className="flex min-h-0 flex-col gap-3 rounded-md border border-border bg-card p-3.5 text-xs max-lg:min-h-fit" data-vb="picRight">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-semibold text-foreground">{baru ? "Pengguna Baru" : `Pengguna: ${f.iduser}`}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs font-medium"
              onClick={() => setPilihKar(true)}
            >
              {f.namakaryawan
                ? <><span data-vb="lblNama">{f.namakaryawan}</span><span data-vb="lblKode" className="text-muted-foreground">({f.kodekaryawan})</span></>
                : <span data-vb="lblNama">Pilih Karyawan</span>}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1" data-vb="cLevel">
              <Label className="text-xs font-medium text-foreground">Level</Label>
              <NativeSelect aria-label="Level"
                value={f.level}
                disabled={sendiri}
                onChange={(e) => {
                  const x = e.target.value;
                  setF((o) => ({ ...o, level: x }));
                  // Hak akses mengikuti levelnya. Kembali ke level semula berarti kembali ke centang yang tersimpan.
                  setAkses(!baru && x === awalF.level ? awalAkses : bawaan(x));
                }}
                className="w-full"
              >
                <NativeSelectOption value="">Pilih level</NativeSelectOption>
                {/* Akun lama berlevel Lainnya tetap menampilkan levelnya sampai Anda menggantinya. */}
                {(LEVELS.includes(awalF.level) || !awalF.level ? LEVELS : [...LEVELS, awalF.level]).map((x) => <NativeSelectOption key={x} value={x}>{x}</NativeSelectOption>)}
              </NativeSelect>
            </div>

            <div className="flex flex-col gap-1" data-vb="tNamaUser">
              <Label className="text-xs font-medium text-foreground">Nama Pengguna</Label>
              <Input aria-label="Nama Pengguna"
                value={f.iduser}
                disabled={!baru}
                onChange={(e) => setF((o) => ({ ...o, iduser: e.target.value }))}
                placeholder="Nama untuk masuk"
                className="h-8 border-isian bg-background text-xs"
              />
            </div>

            {KETERANGAN_LEVEL[f.level] && <p className="text-xs text-muted-foreground sm:col-span-2" data-slot="keterangan-level">{KETERANGAN_LEVEL[f.level]}</p>}

            <div className="flex flex-col gap-1 sm:col-span-2" data-vb="tSandi">
              <Label className="text-xs font-medium text-foreground">Kata Sandi</Label>
              <div className="flex items-center gap-1">
                <Input aria-label="Kata Sandi"
                  type="password"
                  value={f.password}
                  disabled={sendiri}
                  autoComplete="new-password"
                  placeholder={baru ? "Sandi baru" : "(Tetap)"}
                  onChange={(e) => setF((o) => ({ ...o, password: e.target.value }))}
                  className="h-8 flex-1 border-isian bg-background text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-vb="cCek"
                  className="h-8 px-2.5 text-xs"
                  title="Kenapa kata sandi tidak terlihat?"
                  aria-label="Kenapa kata sandi tidak terlihat?"
                  onClick={() => msg.alert("Kata sandi disimpan dalam bentuk terenkripsi, jadi tidak bisa ditampilkan. Kalau pengguna lupa, isi kata sandi baru lalu klik Simpan.")}
                >
                  <CircleHelpIcon className="size-3.5" />
                </Button>
              </div>
              {/* Pemilik toko perlu tahu: selama kata sandinya kosong, siapa pun bisa masuk dengan kata sandi sementara ini (DEFAULT_PASSWORD di auth.rs). */}
              {tanpaSandi && <p className="text-xs text-muted-foreground" data-slot="keterangan-sandi">Kalau dikosongkan, kata sandi sementaranya <strong className="text-foreground">admin</strong>.</p>}
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-foreground">Hak Akses Menu</span>
            <div data-vb="chkMenu">
              <Label className="flex cursor-pointer items-center gap-1.5 text-xs font-normal text-foreground">
                <Checkbox
                  checked={bukaSemua}
                  onCheckedChange={(v) => {
                    const on = !!v;
                    setBukaSemua(on);
                    setBuka(on ? semuaInduk() : new Set());
                  }}
                />
                <span>Buka semua item menu</span>
              </Label>
            </div>
          </div>

          <div className="min-h-0 flex-1 max-lg:h-64 max-lg:flex-none" data-vb="xMenu">
            <div className="hk-pohon tp-scroll size-full rounded-md border border-border bg-background p-2 font-sans text-xs text-foreground">
              <ul className="m-0 list-none p-0">
                {MENU_AKSES.map((m) => <Cabang key={m.id} node={m} akses={akses} buka={buka} level={f.level} ubah={ubahAkses} lipat={lipat} />)}
              </ul>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="button" variant="default" size="sm" data-vb="cSimpan" className="h-8 px-4 font-semibold" onClick={() => void simpan()}>
              Simpan
            </Button>
          </div>
        </div>
      </div>

      {msg.node}
      {file.node}
      {showFilter && <FilterPengguna value={filter} onClose={() => setShowFilter(false)} onApply={(v) => { setFilter(v); setShowFilter(false); }} />}
      {pilihKar && <PilihKaryawan onClose={() => setPilihKar(false)} onPick={(k) => { setF((o) => ({ ...o, kodekaryawan: k.kodekaryawan, namakaryawan: k.namakaryawan })); setPilihKar(false); }} />}
    </div>
  );
}

function PilihKaryawan(props: { onClose: () => void; onPick: (k: { kodekaryawan: string; namakaryawan: string }) => void }) {
  const [list, setList] = useState<Row[]>([]);
  useEffect(() => { api.masterList("mdkaryawan", { limit: 5000, sort: "kodekaryawan" }).then((r) => setList(r.rows)).catch(() => undefined); }, []);
  const semua = useMemo(() => list.filter((k) => Number(k.aktif ?? 1) !== 0), [list]);
  return (
    <Modal title="Pilih Karyawan" onClose={props.onClose}>
      <div className="flex max-h-[50vh] flex-col gap-0.5 overflow-auto">
        <Button variant="ghost" className="w-full justify-start text-muted-foreground" onClick={() => props.onPick({ kodekaryawan: "-", namakaryawan: "" })}>Tanpa karyawan</Button>
        {semua.map((k) => <Button key={k.kodekaryawan} variant="ghost" className="w-full justify-start" onClick={() => props.onPick(k as any)}>{k.kodekaryawan} - {k.namakaryawan}</Button>)}
      </div>
    </Modal>
  );
}

function FilterPengguna(props: { value: { cari: string; level: string; status: string }; onApply: (v: { cari: string; level: string; status: string }) => void; onClose: () => void }) {
  const [v, setV] = useState(props.value);
  return (
    <Modal title="Filter Pengguna" onClose={props.onClose}
      footer={<><Button variant="outline" onClick={() => props.onApply({ cari: "", level: "", status: "" })}>Hapus Filter</Button><Button onClick={() => props.onApply(v)}>Tampilkan</Button></>}>
      <div className="flex min-w-70 flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-foreground">Nama pengguna atau karyawan</Label>
          <Input aria-label="Nama pengguna atau karyawan" value={v.cari} onChange={(e) => setV({ ...v, cari: e.target.value })} autoFocus />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-foreground">Level</Label>
          <NativeSelect aria-label="Level" className="w-full" value={v.level} onChange={(e) => setV({ ...v, level: e.target.value })}>
            <option value="">Semua</option>{LEVELS.map((x) => <option key={x} value={x}>{x}</option>)}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs font-medium text-foreground">Status</Label>
          <NativeSelect aria-label="Status" className="w-full" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
            <option value="">Semua</option>{["Aktif", "Nonaktif", "Belum ada kata sandi"].map((x) => <option key={x} value={x}>{x}</option>)}
          </NativeSelect>
        </div>
      </div>
    </Modal>
  );
}
