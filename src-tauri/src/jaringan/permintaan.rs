//! Permintaan sambung dari komputer kasir yang memilih Pusat dari daftar (rancangan 5.6): kasir meminta, Manager di Pusat
//! menekan Izinkan atau Tolak. Hanya disimpan di memori. Waktu diberikan pemanggil supaya mudah diuji.
//!
//! Izin terikat pada `kunci` rahasia yang dibuat komputer kasir, bukan pada nama atau alamatnya: perangkat lain yang memakai nama
//! atau alamat yang sama membuat permintaan baru dan tidak mewarisi izin itu. Kedua layar menampilkan `angka` yang sama,
//! diturunkan dari `kunci`, supaya Manager bisa mencocokkan komputernya.

use crate::db::Res;
use crate::sesi::sidik;
use serde_json::{json, Value};
use std::net::IpAddr;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// Permintaan yang tidak ditanyakan lagi selama ini dianggap ditinggalkan (komputer kasir bertanya tiap 2 detik).
pub const MASA_DIAM: Duration = Duration::from_secs(15);
/// Setelah ditolak, permintaan baru dari alamat yang sama tidak ditampilkan selama ini.
pub const MASA_TOLAK: Duration = Duration::from_secs(60);
/// Permintaan yang menunggu sekaligus. Satu alamat hanya punya satu.
pub const MAKS_PERMINTAAN: usize = 10;

enum Keadaan {
    Menunggu,
    /// Diizinkan; berisi perangkat yang sudah dibuat bila jawabannya pernah dikirim.
    Diizinkan(Option<i64>),
    Ditolak(Instant),
}

struct Permintaan {
    id: u64,
    nama: String,
    ip: IpAddr,
    sidik: String,
    angka: String,
    terakhir: Instant,
    keadaan: Keadaan,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Jawaban {
    Menunggu { angka: String },
    Diizinkan { id: u64 },
    Ditolak,
    Penuh,
}

#[derive(Default)]
struct Isi {
    urut: u64,
    semua: Vec<Permintaan>,
}

#[derive(Default)]
pub struct DaftarPermintaan(Mutex<Isi>);

/// Empat angka yang tampil di komputer kasir dan di Pusat, diturunkan dari sidik kunci.
fn angka_dari(sidik: &str) -> String {
    let n = sidik.bytes().take(16).fold(0u64, |n, b| n.wrapping_mul(31).wrapping_add(b as u64));
    format!("{:04}", n % 10_000)
}

impl DaftarPermintaan {
    fn isi(&self) -> MutexGuard<'_, Isi> {
        self.0.lock().unwrap_or_else(|p| p.into_inner())
    }

    fn bersihkan(isi: &mut Isi, sekarang: Instant) {
        isi.semua.retain(|p| match p.keadaan {
            Keadaan::Ditolak(sampai) => sampai > sekarang,
            _ => sekarang.saturating_duration_since(p.terakhir) < MASA_DIAM,
        });
    }

    /// Komputer kasir meminta, atau menanyakan lagi permintaannya. `kunci` rahasia yang sama selama satu permintaan.
    pub fn tanya(&self, nama: &str, ip: IpAddr, kunci: &str, sekarang: Instant) -> Jawaban {
        let sidik = sidik(kunci);
        let mut isi = self.isi();
        Self::bersihkan(&mut isi, sekarang);
        if let Some(p) = isi.semua.iter_mut().find(|p| p.ip == ip) {
            if matches!(p.keadaan, Keadaan::Ditolak(_)) {
                return Jawaban::Ditolak;
            }
            if p.sidik == sidik {
                p.terakhir = sekarang;
                return match p.keadaan {
                    Keadaan::Diizinkan(_) => Jawaban::Diizinkan { id: p.id },
                    _ => Jawaban::Menunggu { angka: p.angka.clone() },
                };
            }
        }
        // Permintaan baru dari alamat yang sama menggantikan yang lama, dan selalu mulai dari menunggu.
        isi.semua.retain(|p| p.ip != ip);
        if isi.semua.iter().filter(|p| matches!(p.keadaan, Keadaan::Menunggu)).count() >= MAKS_PERMINTAAN {
            return Jawaban::Penuh;
        }
        isi.urut += 1;
        let (id, angka) = (isi.urut, angka_dari(&sidik));
        isi.semua.push(Permintaan { id, nama: nama.to_string(), ip, sidik, angka: angka.clone(), terakhir: sekarang, keadaan: Keadaan::Menunggu });
        Jawaban::Menunggu { angka }
    }

    /// Permintaan yang menunggu jawaban Manager.
    pub fn daftar(&self, sekarang: Instant) -> Vec<Value> {
        let mut isi = self.isi();
        Self::bersihkan(&mut isi, sekarang);
        isi.semua
            .iter()
            .filter(|p| matches!(p.keadaan, Keadaan::Menunggu))
            .map(|p| json!({ "id": p.id, "namaKomputer": p.nama, "alamat": p.ip.to_canonical().to_string(), "angka": p.angka }))
            .collect()
    }

    /// Manager menekan Izinkan atau Tolak.
    pub fn jawab(&self, id: u64, izinkan: bool, sekarang: Instant) -> Res<()> {
        let mut isi = self.isi();
        Self::bersihkan(&mut isi, sekarang);
        let p = isi
            .semua
            .iter_mut()
            .find(|p| p.id == id && matches!(p.keadaan, Keadaan::Menunggu))
            .ok_or("Permintaan ini sudah tidak ada. Coba sambungkan lagi dari komputer kasir itu.")?;
        p.keadaan = if izinkan { Keadaan::Diizinkan(None) } else { Keadaan::Ditolak(sekarang + MASA_TOLAK) };
        Ok(())
    }

    /// Buat perangkat untuk permintaan yang sudah diizinkan. `buat` menerima perangkat dari jawaban sebelumnya (bila jawaban itu
    /// hilang di jalan dan kasir bertanya lagi), supaya yang lama diganti, bukan ditambah. Daftar dikunci selama `buat` berjalan.
    pub fn terima<T>(&self, id: u64, buat: impl FnOnce(Option<i64>) -> Res<(i64, T)>) -> Res<Option<T>> {
        let mut isi = self.isi();
        let Some(p) = isi.semua.iter_mut().find(|p| p.id == id) else { return Ok(None) };
        let Keadaan::Diizinkan(lama) = p.keadaan else { return Ok(None) };
        let (perangkat, hasil) = buat(lama)?;
        p.keadaan = Keadaan::Diizinkan(Some(perangkat));
        Ok(Some(hasil))
    }
}
