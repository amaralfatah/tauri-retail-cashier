//! Pusat menyediakan file versi barunya untuk komputer kasir (rancangan 6.4), jadi komputer kasir tidak butuh internet.
//!
//! Yang disediakan hanya rilis dengan versi yang sama dengan Pusat: `latest.json` milik tag itu, dan file pemasang yang disebut di dalamnya.
//! File diambil dari GitHub sekali, diperiksa tanda tangannya, lalu disimpan di `pembaruan/v<versi>/` di folder data aplikasi.
//! Komputer kasir memeriksa tanda tangannya sekali lagi sebelum memasang, jadi jaringan toko tidak perlu dipercaya.

use crate::pembaruan_pusat::alamat_versi;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::future::Future;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

/// Pemasang Windows 64-bit dan 32-bit, disiapkan sebelum diminta supaya Pusat yang internetnya hanya menyala sebentar tetap bisa melayani kasir.
const DISIAPKAN: &[&str] = &["windows-x86_64", "windows-i686"];
const TUNDA_SIAPKAN: Duration = Duration::from_secs(20);
const JEDA_SIAPKAN: Duration = Duration::from_secs(10 * 60);
const WAKTU_KETERANGAN: Duration = Duration::from_secs(8);

/// Kenapa file versi baru belum bisa disediakan.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Gagal {
    /// Rilis versi ini tidak ada di GitHub (mis. masih draft).
    BelumTerbit,
    /// GitHub tidak bisa dihubungi, dan filenya belum tersimpan.
    TanpaInternet,
    /// Pusat tidak menyediakannya: Pusat versi lama, tidak terjangkau, atau rilisnya tidak punya file untuk komputer ini.
    TidakAda,
}

impl Gagal {
    pub fn kode(self) -> &'static str {
        match self {
            Gagal::BelumTerbit => "belum-terbit",
            Gagal::TanpaInternet => "tanpa-internet",
            Gagal::TidakAda => "tidak-ada",
        }
    }

    pub fn dari_kode(kode: &str) -> Self {
        match kode {
            "belum-terbit" => Gagal::BelumTerbit,
            "tanpa-internet" => Gagal::TanpaInternet,
            _ => Gagal::TidakAda,
        }
    }
}

/// Unduh file satu platform dari keterangan rilis dan periksa tanda tangannya. Aplikasi memakai plugin updater; tes memakai tiruan.
pub type Pengunduh = Arc<dyn Fn(Value, String) -> Pin<Box<dyn Future<Output = Result<Vec<u8>, String>> + Send>> + Send + Sync>;

pub struct Penyalur {
    folder: PathBuf,
    alamat_terbaru: String,
    versi: String,
    unduh: Pengunduh,
    /// Beberapa komputer kasir bisa meminta bersamaan; unduhannya cukup sekali.
    giliran: tokio::sync::Mutex<()>,
}

fn tulis(tujuan: &Path, isi: &[u8]) -> std::io::Result<()> {
    if let Some(f) = tujuan.parent() {
        std::fs::create_dir_all(f)?;
    }
    // Lewat file sementara, supaya komputer yang mati di tengah penulisan tidak meninggalkan file setengah jadi.
    let sementara = tujuan.with_extension("sebagian");
    std::fs::write(&sementara, isi)?;
    std::fs::rename(&sementara, tujuan)
}

impl Penyalur {
    /// `folder` khusus untuk file pembaruan; isi milik versi lain di dalamnya dihapus.
    pub fn baru(folder: PathBuf, alamat_terbaru: String, versi: &str, unduh: Pengunduh) -> Self {
        Penyalur { folder, alamat_terbaru, versi: versi.to_string(), unduh, giliran: tokio::sync::Mutex::new(()) }
    }

    fn folder_versi(&self) -> PathBuf {
        self.folder.join(format!("v{}", self.versi))
    }

    fn sah(&self, v: &Value) -> bool {
        v["version"].as_str().map(|x| x.trim_start_matches('v')) == Some(self.versi.as_str()) && v["platforms"].is_object()
    }

    /// Isi `latest.json` untuk versi Pusat. GitHub ditanya dulu, dan salinan tersimpan dipakai bila GitHub tidak terjangkau.
    pub async fn keterangan(&self) -> Result<Value, Gagal> {
        let berkas = self.folder_versi().join("latest.json");
        let alamat = alamat_versi(&self.alamat_terbaru, &self.versi).ok_or(Gagal::TidakAda)?;
        if let Ok(res) = super::klien::klien_http().get(alamat).timeout(WAKTU_KETERANGAN).send().await {
            if res.status() == reqwest::StatusCode::NOT_FOUND {
                return Err(Gagal::BelumTerbit);
            }
            if res.status().is_success() {
                if let Some(v) = res.json::<Value>().await.ok().filter(|v| self.sah(v)) {
                    let _ = tulis(&berkas, v.to_string().as_bytes());
                    return Ok(v);
                }
            }
        }
        std::fs::read(&berkas)
            .ok()
            .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
            .filter(|v| self.sah(v))
            .ok_or(Gagal::TanpaInternet)
    }

    /// File pemasang untuk satu platform di `latest.json` (mis. `windows-x86_64`), dari simpanan atau dari GitHub.
    pub async fn berkas(&self, platform: &str) -> Result<Vec<u8>, Gagal> {
        let _giliran = self.giliran.lock().await;
        let keterangan = self.keterangan().await?;
        // Nama file dari tanda tangannya: rilis yang dibangun ulang tidak pernah memakai file lama.
        let tanda = keterangan["platforms"][platform]["signature"].as_str().ok_or(Gagal::TidakAda)?;
        let nama: String = Sha256::digest(tanda.as_bytes()).iter().take(12).map(|b| format!("{b:02x}")).collect();
        let berkas = self.folder_versi().join(nama);
        if let Ok(isi) = std::fs::read(&berkas) {
            return Ok(isi);
        }
        let isi = (self.unduh)(keterangan, platform.to_string()).await.map_err(|err| {
            eprintln!("[pembaruan] Pusat gagal mengunduh {platform}: {err}");
            Gagal::TanpaInternet
        })?;
        let _ = tulis(&berkas, &isi);
        Ok(isi)
    }

    fn hapus_versi_lama(&self) {
        let sekarang = self.folder_versi();
        for f in std::fs::read_dir(&self.folder).into_iter().flatten().flatten() {
            if f.path() != sekarang && f.file_name().to_string_lossy().starts_with('v') {
                let _ = std::fs::remove_dir_all(f.path());
            }
        }
    }

    /// Siapkan file untuk komputer kasir di latar belakang, dan coba lagi sampai berhasil.
    pub async fn siapkan(&self) {
        tokio::time::sleep(TUNDA_SIAPKAN).await;
        self.hapus_versi_lama();
        loop {
            let mut lengkap = true;
            for p in DISIAPKAN {
                lengkap &= !matches!(self.berkas(p).await, Err(Gagal::BelumTerbit | Gagal::TanpaInternet));
            }
            if lengkap {
                return;
            }
            tokio::time::sleep(JEDA_SIAPKAN).await;
        }
    }
}
