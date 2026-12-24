//! Lokasi data toko: folder tempat `tokopro.db` dan `foto/` disimpan.
//!
//! Bawaannya folder data aplikasi (di drive C). Seperti Toko Pro lama, datanya boleh disimpan di drive lain, supaya tidak ikut hilang
//! saat Windows dipasang ulang. Folder yang dipilih dicatat di `lokasi-data.json` di folder data aplikasi; tanpa file itu, bawaannya dipakai.
//! `pusat.json`, gambar logo dan latar, serta cadangan bawaan tetap di folder data aplikasi.
//!
//! Aturan penting: kalau folder yang tercatat tidak bisa dibuka (drive dicabut atau rusak), KasirJet tidak membuat database baru yang kosong.
//! Tampilan memberi tahu pengguna, lewat `DataHilang`.

use crate::database::{cek_file_backup, database_berisi, hanya_manager, lokasi_db, periksa};
use crate::db::{e, Db, Res};
use crate::jaringan::{kendali::Kendali, klien::Klien, mode::Mode};
use crate::konteks::{folder_data_aplikasi, Konteks};
use crate::auth::Session;
use perintah_macro::perintah;
use rusqlite::{Connection, OpenFlags};
use serde_json::{json, Value};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::Manager;

pub const NAMA_DB: &str = "tokopro.db";
const BERKAS_PENUNJUK: &str = "lokasi-data.json";
const NAMA_FOLDER: &str = "KasirJet";
/// Ruang kosong minimal supaya sebuah drive disarankan. Partisi pemulihan bawaan pabrik biasanya hampir penuh.
const RUANG_MINIMAL: u64 = 2 * 1024 * 1024 * 1024;

pub const PESAN_SUDAH_ADA: &str = "Folder ini sudah berisi data KasirJet. Pilih folder lain.";
const PESAN_DRIVE: &str = "Pilih folder di drive yang ada di dalam komputer ini. Flash disk, hard disk luar, dan folder jaringan bisa terputus saat KasirJet dipakai, dan itu bisa merusak data Anda.";
const PESAN_AWAN: &str = "Folder ini disalin otomatis ke internet (mis. OneDrive atau Google Drive), dan itu bisa merusak data Anda. Pilih folder lain, mis. D:\\KasirJet.";

// ---------------------------------------------------------------- penunjuk

static FOLDER_APLIKASI: OnceLock<PathBuf> = OnceLock::new();

/// Dicatat sekali saat aplikasi dibuka, supaya cadangan bawaan bisa disimpan terpisah dari data yang ada di drive lain.
pub fn catat_folder_aplikasi(folder: &Path) {
    let _ = FOLDER_APLIKASI.set(folder.to_path_buf());
}

/// Folder cadangan bawaan untuk database di `folder_db`. Data di drive lain dicadangkan ke folder data aplikasi (drive C),
/// jadi kerusakan satu drive tidak menghapus keduanya.
pub fn folder_cadangan(folder_db: &Path) -> PathBuf {
    folder_cadangan_di(folder_db, FOLDER_APLIKASI.get().map(PathBuf::as_path))
}

pub(crate) fn folder_cadangan_di(folder_db: &Path, aplikasi: Option<&Path>) -> PathBuf {
    match aplikasi {
        Some(a) if !sama(a, folder_db) && tempat(a).is_ok_and(|t| sama(&t, folder_db)) => a.join("backup"),
        _ => folder_db.join("backup"),
    }
}

/// Folder data toko yang tercatat, atau `aplikasi` bila belum pernah dipindah. Error bila catatannya ada tetapi tidak bisa dibaca.
pub fn tempat(aplikasi: &Path) -> Res<PathBuf> {
    let teks = match std::fs::read_to_string(aplikasi.join(BERKAS_PENUNJUK)) {
        Ok(t) => t,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(aplikasi.to_path_buf()),
        Err(err) => return Err(e(err)),
    };
    let v: Value = serde_json::from_str(&teks).map_err(e)?;
    match v["folder"].as_str().map(str::trim).filter(|f| !f.is_empty()) {
        Some(f) => Ok(PathBuf::from(f)),
        None => Err("Catatan lokasi data tidak bisa dibaca.".into()),
    }
}

fn catat_tempat(aplikasi: &Path, folder: &Path) -> Res<()> {
    let berkas = aplikasi.join(BERKAS_PENUNJUK);
    if sama(aplikasi, folder) {
        return match std::fs::remove_file(&berkas) {
            Err(err) if err.kind() != std::io::ErrorKind::NotFound => Err(e(err)),
            _ => Ok(()),
        };
    }
    std::fs::create_dir_all(aplikasi).map_err(e)?;
    let teks = serde_json::to_string_pretty(&json!({ "folder": folder.display().to_string() })).map_err(e)?;
    // Tulis ke file sementara lalu ganti, supaya catatannya tidak setengah tertulis bila komputer mati.
    let sementara = berkas.with_extension("json.tmp");
    std::fs::write(&sementara, teks).map_err(e)?;
    std::fs::rename(&sementara, &berkas).map_err(e)
}

/// Folder data toko aplikasi yang sedang berjalan (tempat database dan `foto/`).
pub fn folder_toko(app: &tauri::AppHandle) -> Res<PathBuf> {
    let aplikasi = folder_data_aplikasi(app)?;
    if lewat_env() { Ok(aplikasi) } else { tempat(&aplikasi) }
}

/// `TOKOPRO_DB` (pengembangan) menentukan file databasenya sendiri, jadi lokasinya tidak bisa dipindah dari aplikasi.
fn lewat_env() -> bool {
    std::env::var("TOKOPRO_DB").is_ok()
}

#[derive(Debug, PartialEq, Eq)]
pub enum Awal {
    /// Buka (atau buat, hanya di folder bawaan) database ini.
    Buka(PathBuf),
    /// Data tercatat di folder ini, tetapi filenya tidak ada. Jangan membuat database baru.
    Hilang(String),
}

pub fn periksa_awal(aplikasi: &Path) -> Awal {
    match tempat(aplikasi) {
        Ok(f) if sama(&f, aplikasi) || f.join(NAMA_DB).is_file() => Awal::Buka(f.join(NAMA_DB)),
        Ok(f) => Awal::Hilang(f.display().to_string()),
        Err(_) => Awal::Hilang(String::new()),
    }
}

// ---------------------------------------------------------------- folder

fn sama(a: &Path, b: &Path) -> bool {
    a == b || matches!((std::fs::canonicalize(a), std::fs::canonicalize(b)), (Ok(x), Ok(y)) if x == y)
}

/// Folder yang dipakai bila pengguna memilih `dipilih`: folder itu sendiri bila bernama KasirJet atau sudah berisi data KasirJet,
/// selain itu folder `KasirJet` di dalamnya.
pub fn tujuan(dipilih: &Path) -> PathBuf {
    let bernama = dipilih.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(NAMA_FOLDER));
    if bernama || dipilih.join(NAMA_DB).is_file() { dipilih.to_path_buf() } else { dipilih.join(NAMA_FOLDER) }
}

/// Tolak tempat yang bisa terputus atau disalin program lain selagi database dipakai.
pub fn cek_folder(folder: &Path) -> Res<()> {
    let teks = folder.to_string_lossy();
    if teks.starts_with("\\\\") || teks.starts_with("//") {
        return Err(PESAN_DRIVE.into());
    }
    if !folder.is_absolute() {
        return Err("Pilih folder dengan alamat lengkap, mis. D:\\KasirJet.".into());
    }
    let awan = |n: &str| ["onedrive", "google drive", "googledrive", "dropbox", "icloud"].iter().any(|a| n.starts_with(a));
    if folder.components().any(|c| matches!(c, Component::Normal(n) if awan(&n.to_string_lossy().to_lowercase()))) {
        return Err(PESAN_AWAN.into());
    }
    if !drive::di_dalam_komputer(folder) {
        return Err(PESAN_DRIVE.into());
    }
    Ok(())
}

/// `<akar>/KasirJet`, atau `KasirJet 2`, `KasirJet 3`, dan seterusnya bila yang sebelumnya sudah berisi data toko.
pub fn folder_kosong(akar: &Path) -> PathBuf {
    (1..100)
        .map(|n| akar.join(if n == 1 { NAMA_FOLDER.to_string() } else { format!("{NAMA_FOLDER} {n}") }))
        .find(|f| !berisi_data(&f.join(NAMA_DB)))
        .unwrap_or_else(|| akar.join(NAMA_FOLDER))
}

/// Buka database lain tanpa pernah membuat file baru.
fn buka_ada(db: &Path) -> Res<Connection> {
    Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX).map_err(e)
}

/// Ada file database yang berisi data toko? File yang tidak bisa dibaca dianggap berisi, supaya tidak pernah ditimpa.
fn berisi_data(db: &Path) -> bool {
    db.exists() && buka_ada(db).map(|c| database_berisi(&c)).unwrap_or(true)
}

fn buang_db(db: &Path) {
    for akhiran in ["", "-wal", "-shm"] {
        let _ = std::fs::remove_file(PathBuf::from(format!("{}{akhiran}", db.display())));
    }
}

fn salin_folder(asal: &Path, tujuan: &Path) -> std::io::Result<()> {
    if !asal.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(tujuan)?;
    for f in std::fs::read_dir(asal)? {
        let f = f?;
        let ke = tujuan.join(f.file_name());
        if f.file_type()?.is_dir() {
            salin_folder(&f.path(), &ke)?;
        } else {
            std::fs::copy(f.path(), ke)?;
        }
    }
    Ok(())
}

// ---------------------------------------------------------------- pindah dan pakai

/// Salinan utuh dan isinya sama banyak di setiap tabel?
fn cocokkan(asal: &Connection, salinan: &Path) -> Res<()> {
    let baru = buka_ada(salinan)?;
    let masalah = periksa(&baru, true)?;
    if !masalah.is_empty() {
        return Err("salinan datanya rusak".into());
    }
    let tabel: Vec<String> = {
        let mut st = asal.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map_err(e)?;
        let v = st.query_map([], |r| r.get(0)).map_err(e)?.collect::<Result<_, _>>().map_err(e)?;
        v
    };
    for t in tabel {
        let sql = format!("SELECT COUNT(*) FROM \"{}\"", t.replace('"', "\"\""));
        let hitung = |c: &Connection| c.query_row(&sql, [], |r| r.get::<_, i64>(0)).map_err(e);
        if hitung(asal)? != hitung(&baru)? {
            return Err("isi salinan datanya tidak lengkap".into());
        }
    }
    Ok(())
}

/// Database dan foto di `folder` tidak dipakai lagi: dipindah ke folder `backup` di dalamnya, supaya tidak pernah terbuka lagi sebagai data
/// toko. Database yang masih kosong dihapus saja. Mengembalikan alamat salinan databasenya.
fn arsipkan(folder: &Path) -> Option<PathBuf> {
    let db = folder.join(NAMA_DB);
    if !berisi_data(&db) {
        buang_db(&db);
        return None;
    }
    let cadangan = folder.join("backup");
    std::fs::create_dir_all(&cadangan).ok()?;
    let nama = format!("sebelum-pindah-lokasi-{}", chrono::Local::now().format("%Y%m%d-%H%M%S"));
    let foto = folder.join("foto");
    if foto.is_dir() {
        let _ = std::fs::rename(&foto, cadangan.join(format!("foto-{nama}")));
    }
    let hasil = cadangan.join(format!("{nama}.db"));
    std::fs::rename(&db, &hasil).ok()?;
    buang_db(&db);
    Some(hasil)
}

/// Pasang `baru` sebagai database yang dipakai, tutup yang lama, lalu arsipkan file lamanya.
fn ganti(conn: &mut Connection, baru: Connection) -> Option<PathBuf> {
    let asal = lokasi_db(conn).ok().and_then(|p| p.parent().map(Path::to_path_buf));
    let lama = std::mem::replace(conn, baru);
    let _ = lama.close();
    asal.and_then(|f| arsipkan(&f))
}

/// Pindahkan data toko (database dan foto) ke folder `ke`, lalu pakai dari sana. Data lama baru dilepas setelah salinannya terbukti sama.
/// Mengembalikan alamat salinan data lama (`None` bila data lamanya kosong atau foldernya sama).
pub fn pindah(conn: &mut Connection, aplikasi: &Path, ke: &Path) -> Res<Option<PathBuf>> {
    let asal = lokasi_db(conn)?.parent().map(Path::to_path_buf).ok_or("Lokasi database tidak diketahui.")?;
    if sama(&asal, ke) {
        return Ok(None);
    }
    let gagal = |err: String| format!("Data toko belum berhasil dipindahkan ke {}, jadi data Anda tetap di tempat semula. Periksa ruang kosong di drive itu, lalu coba lagi. ({err})", ke.display());
    let db = ke.join(NAMA_DB);
    if berisi_data(&db) {
        return Err(PESAN_SUDAH_ADA.into());
    }
    std::fs::create_dir_all(ke).map_err(|_| format!("Folder {} tidak bisa dibuat. Pilih folder lain.", ke.display()))?;
    buang_db(&db);
    let sementara = ke.join("tokopro-pindah.tmp");
    buang_db(&sementara);
    let foto = ke.join("foto");
    let foto_baru = !foto.exists();
    let hasil = (|| -> Res<Connection> {
        conn.execute("VACUUM INTO ?1", [sementara.to_string_lossy().as_ref()]).map_err(e)?;
        cocokkan(conn, &sementara)?;
        salin_folder(&asal.join("foto"), &foto).map_err(e)?;
        std::fs::rename(&sementara, &db).map_err(e)?;
        let baru = crate::db::open(&db)?;
        catat_tempat(aplikasi, ke)?;
        Ok(baru)
    })();
    match hasil {
        Ok(baru) => Ok(ganti(conn, baru)),
        Err(err) => {
            buang_db(&sementara);
            buang_db(&db);
            if foto_baru {
                let _ = std::fs::remove_dir_all(&foto);
            }
            Err(gagal(err))
        }
    }
}

/// Buka data KasirJet yang sudah ada di `folder` dan catat sebagai lokasi data toko.
fn buka_dan_catat(aplikasi: &Path, folder: &Path) -> Res<Connection> {
    let db = folder.join(NAMA_DB);
    if !db.is_file() {
        return Err(format!("Tidak ada data KasirJet di {}. Pilih folder yang berisi file {NAMA_DB}.", folder.display()));
    }
    cek_file_backup(&db).map_err(|err| format!("Data di {} tidak bisa dipakai. ({err})", folder.display()))?;
    let baru = crate::db::open(&db)?;
    catat_tempat(aplikasi, folder)?;
    Ok(baru)
}

/// Pakai data KasirJet yang sudah ada di `folder` menggantikan data sekarang. Data sekarang disimpan sebagai cadangan.
pub fn pakai(conn: &mut Connection, aplikasi: &Path, folder: &Path) -> Res<Option<PathBuf>> {
    if lokasi_db(conn)?.parent().is_some_and(|p| sama(p, folder)) {
        return Err("Data di folder ini sudah dipakai sekarang.".into());
    }
    let baru = buka_dan_catat(aplikasi, folder)?;
    Ok(ganti(conn, baru))
}

/// Data tercatat di drive yang tidak bisa dibuka: mulai lagi di folder data aplikasi dari satu file cadangan.
pub fn pulihkan_di_bawaan(aplikasi: &Path, file: &Path) -> Res<Connection> {
    cek_file_backup(file)?;
    std::fs::create_dir_all(aplikasi).map_err(e)?;
    // Salin dulu: file yang dipilih bisa berada di folder yang sama dengan data yang diarsipkan.
    let sementara = aplikasi.join("tokopro-pulih.tmp");
    std::fs::copy(file, &sementara).map_err(|err| format!("File backup belum bisa disalin. Periksa ruang kosong di komputer, lalu coba lagi. ({err})"))?;
    let db = aplikasi.join(NAMA_DB);
    arsipkan(aplikasi);
    std::fs::rename(&sementara, &db).map_err(e)?;
    let baru = crate::db::open(&db)?;
    catat_tempat(aplikasi, aplikasi)?;
    Ok(baru)
}

// ---------------------------------------------------------------- cari

#[derive(Clone, Debug, PartialEq)]
pub struct DataToko {
    pub folder: PathBuf,
    pub nama_toko: String,
    /// Terakhir diubah.
    pub waktu: String,
    modif: std::time::SystemTime,
}

impl DataToko {
    fn json(&self) -> Value {
        json!({ "folder": self.folder.display().to_string(), "namaToko": self.nama_toko, "waktu": self.waktu })
    }
}

fn baca_data(folder: &Path) -> Option<DataToko> {
    let db = folder.join(NAMA_DB);
    let modif = std::fs::metadata(&db).ok().filter(|m| m.is_file())?.modified().ok()?;
    let c = buka_ada(&db).ok()?;
    // Hanya data KasirJet yang bisa dibaca dan memang berisi.
    let nama: String = c.query_row("SELECT COALESCE(namausaha, '') FROM tseting LIMIT 1", [], |r| r.get(0)).ok()?;
    if !database_berisi(&c) {
        return None;
    }
    let waktu = chrono::DateTime::<chrono::Local>::from(modif).format("%d/%m/%Y %H:%M").to_string();
    Some(DataToko { folder: folder.to_path_buf(), nama_toko: nama, waktu, modif })
}

/// Data KasirJet di `akar` (kedalaman 1 dan 2), yang terakhir diubah lebih dulu.
pub fn cari_di(akar: &[PathBuf]) -> Vec<DataToko> {
    let mut v = vec![];
    for a in akar {
        for d1 in crate::pindah_lama::sub_folder(a) {
            v.extend(baca_data(&d1));
            for d2 in crate::pindah_lama::sub_folder(&d1) {
                v.extend(baca_data(&d2));
            }
        }
    }
    v.sort_by(|a, b| b.modif.cmp(&a.modif));
    v
}

fn cari() -> Vec<DataToko> {
    cari_di(&drive::lain().into_iter().map(|d| d.akar).collect::<Vec<_>>())
}

/// Folder yang disarankan untuk data toko: di drive selain drive Windows, bila ada. `dekat` = file yang drivenya didahulukan.
pub fn saran_dari(drive: &[drive::Drive], dekat: Option<&Path>) -> Option<PathBuf> {
    let cukup = |d: &&drive::Drive| d.bebas >= RUANG_MINIMAL;
    let pilih = dekat.and_then(|p| drive.iter().filter(cukup).find(|d| p.starts_with(&d.akar))).or_else(|| drive.iter().find(cukup))?;
    Some(folder_kosong(&pilih.akar))
}

pub fn saran(dekat: Option<&Path>) -> Option<PathBuf> {
    if lewat_env() { None } else { saran_dari(&drive::lain(), dekat) }
}

/// Folder yang disarankan bila data sekarang masih di drive Windows; `None` bila sudah di drive lain atau tidak ada drive lain.
pub fn saran_untuk(folder_sekarang: &Path) -> Option<PathBuf> {
    if drive::lain().iter().any(|d| folder_sekarang.starts_with(&d.akar)) { None } else { saran(None) }
}

// ---------------------------------------------------------------- perintah (Pengaturan Database, hanya di Pusat)

/// Apa yang terjadi bila pengguna memilih `folder`: folder yang akan dipakai, dan apakah di sana sudah ada data toko.
#[perintah]
pub fn db_lokasi_periksa(session: &Session, folder: String) -> Res<Value> {
    hanya_manager(&session.user()?)?;
    let f = tujuan(Path::new(folder.trim()));
    cek_folder(&f)?;
    let data = baca_data(&f);
    if data.is_none() && berisi_data(&f.join(NAMA_DB)) {
        return Err(format!("Data di {} tidak bisa dibaca. Pilih folder lain.", f.display()));
    }
    Ok(json!({ "folder": f.display().to_string(), "data": data.map(|d| d.json()) }))
}

fn aplikasi_untuk_pindah(k: &Konteks) -> Res<PathBuf> {
    if lewat_env() {
        return Err("Lokasi database sedang ditentukan lewat TOKOPRO_DB, jadi tidak bisa diubah dari sini.".into());
    }
    folder_data_aplikasi(k.app()?)
}

/// Pindahkan data toko ke `folder` (hasil `db_lokasi_periksa`).
#[perintah]
pub fn db_pindah_lokasi(k: &Konteks, db: &Db, session: &Session, folder: String) -> Res<Value> {
    hanya_manager(&session.user()?)?;
    let folder = PathBuf::from(folder.trim());
    cek_folder(&folder)?;
    let lama = pindah(&mut *db.lock()?, &aplikasi_untuk_pindah(k)?, &folder)?;
    Ok(json!({ "folder": folder.display().to_string(), "cadangan": lama.map(|p| p.display().to_string()) }))
}

/// Pakai data KasirJet yang sudah ada di `folder`. Pengguna harus masuk lagi, karena akunnya ikut data itu.
#[perintah]
pub fn db_pakai_lokasi(k: &Konteks, db: &Db, session: &Session, folder: String) -> Res<Value> {
    hanya_manager(&session.user()?)?;
    let folder = PathBuf::from(folder.trim());
    cek_folder(&folder)?;
    let lama = pakai(&mut *db.lock()?, &aplikasi_untuk_pindah(k)?, &folder)?;
    *session.0.lock().map_err(e)? = None;
    Ok(json!({ "folder": folder.display().to_string(), "cadangan": lama.map(|p| p.display().to_string()) }))
}

// ---------------------------------------------------------------- perintah Tauri: saat pertama dibuka

fn sedang_memilih(app: &tauri::AppHandle) -> Res<()> {
    if crate::perlu_pilihan(&app.state::<Kendali>(), &app.state::<Arc<Klien>>(), &app.state::<Db>()) && app.state::<Kendali>().mode() != Mode::Kasir {
        return Ok(());
    }
    Err("Data toko di komputer ini sudah diatur. Manager bisa mengubahnya di Pengaturan, Pengaturan Database.".into())
}

/// Untuk layar pilihan awal: data KasirJet yang sudah ada di drive lain (mis. setelah Windows dipasang ulang), dan folder yang
/// disarankan untuk toko baru.
#[tauri::command]
pub async fn lokasi_awal(app: tauri::AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        if lewat_env() || sedang_memilih(&app).is_err() {
            return json!({ "data": [], "saran": null });
        }
        json!({
            "data": cari().iter().map(DataToko::json).collect::<Vec<_>>(),
            "saran": saran(None).map(|f| f.display().to_string()),
        })
    })
    .await
    .unwrap_or_else(|_| json!({ "data": [], "saran": null }))
}

/// Simpan data toko baru di folder yang disarankan `lokasi_awal`, selagi databasenya masih kosong.
#[tauri::command]
pub async fn lokasi_awal_simpan(app: tauri::AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        sedang_memilih(&app)?;
        let Some(folder) = saran_untuk(&folder_toko(&app)?) else { return Ok(None) };
        pindah(&mut *app.state::<Db>().lock()?, &folder_data_aplikasi(&app)?, &folder)?;
        Ok(Some(folder.display().to_string()))
    })
    .await
    .map_err(|err| err.to_string())?
}

/// Pakai data KasirJet yang ditemukan `lokasi_awal`. Bila data itu dulu dipakai bersama komputer kasir, komputer ini dijadikan Pusat lagi.
#[tauri::command]
pub async fn lokasi_awal_pakai(app: tauri::AppHandle, folder: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        sedang_memilih(&app)?;
        let folder = PathBuf::from(folder);
        cek_folder(&folder)?;
        let punya_kasir = {
            let db = app.state::<Db>();
            let mut conn = db.lock()?;
            pakai(&mut conn, &folder_data_aplikasi(&app)?, &folder)?;
            app.state::<crate::sesi::DaftarSesi>().muat_dari(&conn)?;
            punya_perangkat(&conn)
        };
        let mut izin_windows = None;
        if punya_kasir {
            let kendali = app.state::<Kendali>();
            kendali.atur_mode(Arc::new(app.clone()), Mode::Pusat, None)?;
            app.state::<Arc<Klien>>().inner().selaraskan();
            izin_windows = crate::jaringan::firewall::beri_izin(kendali.port_efektif()).err();
        }
        Ok(json!({ "pusat": punya_kasir, "izinWindows": izin_windows }))
    })
    .await
    .map_err(|err| err.to_string())?
}

/// Pernah ada komputer kasir yang disambungkan (dan belum diputus) ke data ini?
pub fn punya_perangkat(conn: &Connection) -> bool {
    conn.query_row("SELECT EXISTS(SELECT 1 FROM perangkat WHERE aktif = 1)", [], |r| r.get(0)).unwrap_or(false)
}

// ---------------------------------------------------------------- perintah Tauri: data tidak ditemukan

/// Folder data toko yang tercatat tetapi tidak bisa dibuka (kosong bila catatannya rusak). `None` = data sudah terbuka.
#[derive(Default)]
pub struct DataHilang(pub Mutex<Option<String>>);

impl DataHilang {
    pub fn folder(&self) -> Option<String> {
        self.0.lock().unwrap_or_else(|p| p.into_inner()).clone()
    }
}

/// Data toko akhirnya terbuka: pasang, muat sesi komputer kasir, lalu nyalakan Pusat bila komputer ini Pusat.
fn pasang(app: &tauri::AppHandle, baru: Connection) -> Res<()> {
    let db = app.state::<Db>();
    {
        let mut conn = db.lock()?;
        app.state::<crate::sesi::DaftarSesi>().muat_dari(&baru)?;
        *conn = baru;
    }
    *app.state::<DataHilang>().0.lock().map_err(e)? = None;
    let kendali = app.state::<Kendali>();
    kendali.tandai_db_dibuka(true);
    kendali.nyalakan(Arc::new(app.clone()));
    Ok(())
}

async fn saat_hilang(app: tauri::AppHandle, kerja: impl FnOnce(&Path, &str) -> Res<Connection> + Send + 'static) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let folder = app.state::<DataHilang>().folder().ok_or("Data toko sudah terbuka. Tutup KasirJet, lalu buka lagi.")?;
        let baru = kerja(&folder_data_aplikasi(&app)?, &folder)?;
        pasang(&app, baru)
    })
    .await
    .map_err(|err| err.to_string())?
}

/// Data KasirJet di drive lain (mis. karena huruf drivenya berubah), dan folder cadangan bawaan untuk pemilih file.
#[tauri::command]
pub async fn lokasi_hilang_cari(app: tauri::AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        if app.state::<DataHilang>().folder().is_none() {
            return json!({ "data": [], "folderBackup": null });
        }
        let cadangan = folder_data_aplikasi(&app).ok().map(|f| f.join("backup")).filter(|f| f.is_dir());
        json!({
            "data": cari().iter().map(DataToko::json).collect::<Vec<_>>(),
            "folderBackup": cadangan.map(|f| f.display().to_string()),
        })
    })
    .await
    .unwrap_or_else(|_| json!({ "data": [], "folderBackup": null }))
}

#[tauri::command]
pub async fn lokasi_hilang_coba(app: tauri::AppHandle) -> Result<(), String> {
    saat_hilang(app, |aplikasi, _| match periksa_awal(aplikasi) {
        Awal::Buka(db) => crate::db::open(&db),
        Awal::Hilang(f) if f.is_empty() => Err("Data toko belum ditemukan. Pilih folder datanya.".into()),
        Awal::Hilang(f) => Err(format!("Data toko di {f} masih belum bisa dibuka. Pastikan drive itu terpasang, lalu coba lagi.")),
    })
    .await
}

#[tauri::command]
pub async fn lokasi_hilang_pakai(app: tauri::AppHandle, folder: String) -> Result<(), String> {
    saat_hilang(app, move |aplikasi, _| {
        let f = tujuan(Path::new(folder.trim()));
        cek_folder(&f)?;
        buka_dan_catat(aplikasi, &f)
    })
    .await
}

#[tauri::command]
pub async fn lokasi_hilang_pulihkan(app: tauri::AppHandle, file: String) -> Result<(), String> {
    saat_hilang(app, move |aplikasi, _| pulihkan_di_bawaan(aplikasi, Path::new(file.trim()))).await
}

// ---------------------------------------------------------------- drive

pub mod drive {
    use std::path::{Path, PathBuf};

    #[derive(Clone, Debug, PartialEq, Eq)]
    pub struct Drive {
        /// Mis. `D:\`.
        pub akar: PathBuf,
        /// Ruang kosong dalam byte.
        pub bebas: u64,
    }

    /// Drive di dalam komputer selain drive Windows, urut huruf. Di luar Windows selalu kosong.
    pub fn lain() -> Vec<Drive> {
        sistem::lain()
    }

    /// Apakah `folder` ada di drive yang terpasang di dalam komputer (bukan flash disk, hard disk USB, CD, atau jaringan)?
    pub fn di_dalam_komputer(folder: &Path) -> bool {
        sistem::di_dalam_komputer(folder)
    }

    #[cfg(windows)]
    mod sistem {
        use super::Drive;
        use std::ffi::c_void;
        use std::path::{Component, Path, PathBuf, Prefix};

        const DRIVE_FIXED: u32 = 3;
        const FILE_SHARE_READ_WRITE: u32 = 0x1 | 0x2;
        const OPEN_EXISTING: u32 = 3;
        const IOCTL_STORAGE_QUERY_PROPERTY: u32 = 0x002D_1400;
        /// Letak `BusType` di `STORAGE_DEVICE_DESCRIPTOR`, dan nilai `BusTypeUsb`.
        const LETAK_BUS: usize = 28;
        const BUS_USB: u32 = 7;

        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn GetDriveTypeW(akar: *const u16) -> u32;
            fn GetDiskFreeSpaceExW(akar: *const u16, bebas: *mut u64, total: *mut u64, semua_bebas: *mut u64) -> i32;
            fn CreateFileW(nama: *const u16, akses: u32, berbagi: u32, keamanan: *const c_void, cara: u32, tanda: u32, contoh: *mut c_void) -> *mut c_void;
            fn DeviceIoControl(h: *mut c_void, kode: u32, masuk: *const c_void, n_masuk: u32, keluar: *mut c_void, n_keluar: u32, tertulis: *mut u32, tumpang: *mut c_void) -> i32;
            fn CloseHandle(h: *mut c_void) -> i32;
        }

        fn lebar(s: &str) -> Vec<u16> {
            s.encode_utf16().chain(Some(0)).collect()
        }

        /// Hard disk yang tersambung lewat USB dilaporkan Windows sebagai "fixed", jadi jenis sambungannya ditanyakan terpisah.
        /// Bila tidak bisa ditanyakan, dianggap bukan USB.
        fn lewat_usb(huruf: char) -> bool {
            let nama = lebar(&format!(r"\\.\{huruf}:"));
            // STORAGE_PROPERTY_QUERY kosong = StorageDeviceProperty, PropertyStandardQuery.
            let tanya = [0u32; 3];
            let mut jawab = [0u32; 256];
            let mut n = 0u32;
            // SAFETY: semua penunjuk mengarah ke penyangga di atas yang hidup selama panggilan, dengan ukuran yang benar.
            unsafe {
                let h = CreateFileW(nama.as_ptr(), 0, FILE_SHARE_READ_WRITE, std::ptr::null(), OPEN_EXISTING, 0, std::ptr::null_mut());
                if h.is_null() || h as isize == -1 {
                    return false;
                }
                let ok = DeviceIoControl(h, IOCTL_STORAGE_QUERY_PROPERTY, tanya.as_ptr().cast(), 12, jawab.as_mut_ptr().cast(), 1024, &mut n, std::ptr::null_mut());
                CloseHandle(h);
                ok != 0 && n as usize >= LETAK_BUS + 4 && jawab[LETAK_BUS / 4] == BUS_USB
            }
        }

        fn tetap(huruf: char) -> bool {
            let akar = lebar(&format!(r"{huruf}:\"));
            // SAFETY: `akar` adalah teks UTF-16 yang diakhiri nol.
            (unsafe { GetDriveTypeW(akar.as_ptr()) }) == DRIVE_FIXED && !lewat_usb(huruf)
        }

        fn huruf_dari(p: &Path) -> Option<char> {
            match p.components().next()? {
                Component::Prefix(x) => match x.kind() {
                    Prefix::Disk(b) | Prefix::VerbatimDisk(b) => Some((b as char).to_ascii_uppercase()),
                    _ => None,
                },
                _ => None,
            }
        }

        pub fn di_dalam_komputer(folder: &Path) -> bool {
            huruf_dari(folder).is_some_and(tetap)
        }

        pub fn lain() -> Vec<Drive> {
            let windows = std::env::var("SystemDrive").ok().and_then(|s| s.chars().next()).unwrap_or('C').to_ascii_uppercase();
            ('C'..='Z')
                .filter(|h| *h != windows && tetap(*h))
                .filter_map(|h| {
                    let akar = format!(r"{h}:\");
                    let mut bebas = 0u64;
                    // SAFETY: teks diakhiri nol; dua keluaran lain boleh null.
                    let ok = unsafe { GetDiskFreeSpaceExW(lebar(&akar).as_ptr(), &mut bebas, std::ptr::null_mut(), std::ptr::null_mut()) };
                    (ok != 0).then(|| Drive { akar: PathBuf::from(akar), bebas })
                })
                .collect()
        }
    }

    #[cfg(not(windows))]
    mod sistem {
        use super::Drive;
        use std::path::Path;

        pub fn lain() -> Vec<Drive> {
            vec![]
        }

        pub fn di_dalam_komputer(_folder: &Path) -> bool {
            true
        }
    }
}
