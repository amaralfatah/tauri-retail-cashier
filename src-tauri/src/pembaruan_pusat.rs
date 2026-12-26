//! Pembaruan komputer Kasir ke versi Pusat (rancangan 6.4). Plugin updater di sisi JS hanya memeriksa alamat dari
//! `tauri.conf.json` (rilis terbaru), padahal Kasir harus naik tepat ke versi Pusat. Karena itu pemeriksaan dan pemasangan lewat Rust.
//!
//! Filenya diambil dari Pusat lewat jaringan toko (`jaringan/pembaruan.rs`), jadi Kasir tidak butuh internet. Kalau Pusat tidak bisa
//! menyediakannya, Kasir mengambilnya sendiri dari `latest.json` milik tag versi Pusat di GitHub.

use crate::jaringan::klien::Klien;
use crate::jaringan::pembaruan::{Gagal, Penyalur};
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

/// Pembaruan hasil pemeriksaan terakhir, menunggu dipasang. `platform` terisi bila filenya disediakan Pusat.
struct Siap {
    update: Update,
    platform: Option<String>,
}

#[derive(Default)]
pub struct Tertunda(Mutex<Option<Siap>>);

/// Alamat rilis terbaru di `tauri.conf.json`.
fn alamat_terbaru(app: &AppHandle) -> Option<String> {
    app.config().plugins.0.get("updater").and_then(|u| u["endpoints"].get(0)).and_then(Value::as_str).map(String::from)
}

/// Penyedia file pembaruan di komputer Pusat, dengan unduhan dan pemeriksaan tanda tangan dari plugin updater.
pub fn penyalur(app: &AppHandle) -> Result<Arc<Penyalur>, String> {
    let folder = crate::konteks::folder_data_aplikasi(app)?.join("pembaruan");
    let alamat = alamat_terbaru(app).ok_or(GAGAL_CEK)?;
    let app = app.clone();
    Ok(Arc::new(Penyalur::baru(
        folder,
        alamat,
        env!("CARGO_PKG_VERSION"),
        Arc::new(move |keterangan, platform| {
            let app = app.clone();
            Box::pin(async move {
                let mut update = app
                    .updater_builder()
                    .target(platform)
                    // Versinya sama dengan Pusat, jadi tanpa ini plugin menganggapnya bukan pembaruan.
                    .version_comparator(|_, _| true)
                    .build()
                    .and_then(|u| u.restore_update(keterangan))
                    .map_err(|e| e.to_string())?
                    .ok_or("rilis tidak dikenali")?;
                update.timeout = Some(Duration::from_secs(10 * 60));
                // `download` memeriksa tanda tangan sebelum mengembalikan isinya.
                update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())
            })
        }),
    )))
}

/// Platform di `latest.json` yang filenya beralamat `alamat`.
pub fn platform_untuk(keterangan: &Value, alamat: &str) -> Option<String> {
    keterangan["platforms"].as_object()?.iter().find(|(_, v)| v["url"].as_str() == Some(alamat)).map(|(k, _)| k.clone())
}

/// Alamat `latest.json` milik tag `v<versi>`, dari alamat rilis terbaru di konfigurasi
/// (`.../releases/latest/download/latest.json` menjadi `.../releases/download/v<versi>/latest.json`).
pub fn alamat_versi(alamat_terbaru: &str, versi: &str) -> Option<String> {
    let (depan, nama) = alamat_terbaru.split_once("/releases/latest/download/")?;
    let versi = versi.trim().trim_start_matches('v');
    if versi.is_empty() || !versi.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '+') {
        return None;
    }
    Some(format!("{depan}/releases/download/v{versi}/{nama}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Info {
    version: String,
    current_version: String,
    body: Option<String>,
}

const GAGAL_CEK: &str = "Versi baru belum bisa diambil. Pastikan komputer Pusat atau komputer ini tersambung ke internet, lalu coba lagi.";

/// Sebab gagalnya pemeriksaan untuk pengguna; rincian teknisnya hanya ke stderr. `dari_pusat` = kenapa Pusat tidak bisa menyediakan filenya.
/// `ReleaseNotFound` berarti internetnya jalan, tetapi rilis versi itu tidak ada (mis. masih draft di GitHub).
pub fn pesan_gagal(e: &Error, versi: &str, dari_pusat: Option<Gagal>) -> String {
    eprintln!("[pembaruan] gagal memeriksa versi {versi}: {e} (Pusat: {dari_pusat:?})");
    if matches!(e, Error::ReleaseNotFound) || dari_pusat == Some(Gagal::BelumTerbit) {
        return format!(
            "KasirJet versi {versi}, yang dipakai Pusat, belum tersedia untuk diunduh. Coba lagi nanti. Kalau tetap tidak bisa, pasang KasirJet versi {versi} di komputer ini dengan file yang dipakai di komputer Pusat."
        );
    }
    GAGAL_CEK.into()
}

/// Cari pembaruan ke versi Pusat. `None` bila komputer ini sudah di versi itu (atau lebih baru: tidak pernah turun versi).
#[tauri::command]
pub async fn pembaruan_pusat_cek(app: AppHandle, klien: State<'_, Arc<Klien>>, tertunda: State<'_, Tertunda>) -> Result<Option<Info>, String> {
    let versi = klien.versi_pusat().ok_or("KasirJet belum tahu versi Pusat. Sambungkan komputer ini ke Pusat dulu.")?;
    let mut sebab = None;
    let mut hasil = None;
    match klien.keterangan_pembaruan().await {
        Ok(k) if k["version"].as_str().map(|v| v.trim_start_matches('v')) == Some(versi.as_str()) => {
            // `restore_update` mewajibkan tanda tangan yang memuat nomor versinya, jadi keterangan dari jaringan toko tidak bisa memasangkan
            // nomor versi baru dengan file lama.
            match app.updater_builder().build().and_then(|u| u.restore_update(k.clone())) {
                Ok(Some(update)) => hasil = platform_untuk(&k, update.download_url.as_str()).map(|p| Siap { update, platform: Some(p) }),
                Ok(None) => {}
                Err(e) => eprintln!("[pembaruan] keterangan dari Pusat tidak bisa dipakai: {e}"),
            }
        }
        Ok(_) => {}
        Err(g) => sebab = Some(g),
    }
    if hasil.is_none() {
        let gagal = |e: Error| pesan_gagal(&e, &versi, sebab);
        let alamat: tauri::Url = alamat_terbaru(&app).and_then(|t| alamat_versi(&t, &versi)).and_then(|a| a.parse().ok()).ok_or(GAGAL_CEK)?;
        hasil = app
            .updater_builder()
            .endpoints(vec![alamat])
            .map_err(gagal)?
            // Hanya untuk pemeriksaan ini; unduhannya tidak dibatasi waktu.
            .timeout(Duration::from_secs(20))
            .build()
            .map_err(gagal)?
            .check()
            .await
            .map_err(gagal)?
            .map(|update| Siap { update, platform: None });
    }
    let info = hasil.as_ref().map(|s| Info { version: s.update.version.clone(), current_version: s.update.current_version.clone(), body: s.update.body.clone() });
    *tertunda.0.lock().unwrap_or_else(|p| p.into_inner()) = hasil;
    Ok(info)
}

/// Unduh dan pasang pembaruan hasil `pembaruan_pusat_cek`: dari Pusat dulu, lalu dari GitHub bila Pusat gagal.
/// Kemajuan dikirim dengan bentuk yang sama seperti plugin updater; `Started` yang kedua berarti unduhannya diulang dari awal.
#[tauri::command]
pub async fn pembaruan_pusat_pasang(klien: State<'_, Arc<Klien>>, tertunda: State<'_, Tertunda>, kemajuan: Channel<Value>) -> Result<(), String> {
    let siap = tertunda.0.lock().unwrap_or_else(|p| p.into_inner()).take().ok_or("Belum ada pembaruan yang siap dipasang. Periksa pembaruan dulu.")?;
    let pelapor = || {
        let k = kemajuan.clone();
        let mut mulai = false;
        move |potong: usize, total: Option<u64>| {
            if !mulai {
                mulai = true;
                let _ = k.send(json!({ "event": "Started", "data": { "contentLength": total } }));
            }
            let _ = k.send(json!({ "event": "Progress", "data": { "chunkLength": potong } }));
        }
    };
    let selesai = || {
        let _ = kemajuan.send(json!({ "event": "Finished" }));
    };
    let mut isi = None;
    if let Some(p) = &siap.platform {
        match klien.berkas_pembaruan(p, pelapor()).await {
            Ok(b) => match siap.update.verify(&b) {
                Ok(()) => {
                    selesai();
                    isi = Some(b);
                }
                Err(e) => eprintln!("[pembaruan] file dari Pusat ditolak: {e}"),
            },
            Err(g) => eprintln!("[pembaruan] file tidak bisa diambil dari Pusat: {g:?}"),
        }
    }
    let hasil = match isi {
        Some(b) => siap.update.install(b),
        None => siap.update.download_and_install(pelapor(), selesai).await,
    };
    match hasil {
        Ok(()) => Ok(()),
        Err(e) => {
            *tertunda.0.lock().unwrap_or_else(|p| p.into_inner()) = Some(siap);
            Err(format!("Pembaruan belum berhasil dipasang. Coba lagi. ({e})"))
        }
    }
}
