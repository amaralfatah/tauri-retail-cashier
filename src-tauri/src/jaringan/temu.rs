//! Mencari komputer Pusat di jaringan toko, supaya kasir tinggal memilih dari daftar (rancangan 5.6).
//!
//! 1. Alamat di jaringan yang sama diperiksa satu per satu lewat port Pusat (TCP) dan `GET /halo`. Jalurnya sama dengan yang dipakai
//!    untuk menyambung, jadi tidak butuh izin firewall baru.
//! 2. Bila tidak ada yang ditemukan, atau jaringannya terlalu besar untuk diperiksa (kabel langsung tanpa router: 169.254.x.x),
//!    komputer kasir memanggil seluruh jaringan lewat UDP. Pusat menjawab dengan teks tetap, lalu datanya dibaca dari `/halo`.
//!    Pusat butuh aturan firewall UDP untuk ini (`firewall.rs`).

use super::klien::klien_http;
use super::server::{satu_subnet, Antarmuka};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::future::Future;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::{TcpStream, UdpSocket};
use tokio::time::{timeout, timeout_at, Instant};

const PANGGILAN: &[u8] = b"KASIRJET-CARI-PUSAT/1";
const SAHUTAN: &[u8] = b"KASIRJET-PUSAT-ADA/1";

/// Jaringan sampai /22 diperiksa semua alamatnya. Yang lebih besar hanya /24 di sekitar alamat komputer ini.
const AWALAN_TERBESAR: u8 = 22;
const MAKS_ALAMAT: usize = 2048;
const BERSAMAAN: usize = 128;
const WAKTU_SENTUH: Duration = Duration::from_millis(600);
const WAKTU_HALO: Duration = Duration::from_secs(3);
const WAKTU_SAHUTAN: Duration = Duration::from_millis(1500);

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PusatDitemukan {
    pub nama_toko: String,
    pub nama_komputer: String,
    pub alamat: String,
}

/// Pencari yang dipakai klien Kasir saat Pusat berpindah alamat. Tes menggantinya supaya tidak menyentuh jaringan sungguhan.
pub type Pencari = Arc<dyn Fn(u16) -> Pin<Box<dyn Future<Output = Vec<PusatDitemukan>> + Send>> + Send + Sync>;

/// Alamat yang diperiksa satu per satu, dan apakah ada jaringan yang tidak terperiksa seluruhnya.
/// Hanya alamat jaringan lokal (10.x, 172.16-31.x, 192.168.x); alamat internet tidak pernah diperiksa.
pub fn alamat_dipindai(antarmuka: &[(IpAddr, u8)]) -> (Vec<Ipv4Addr>, bool) {
    let sendiri: HashSet<IpAddr> = antarmuka.iter().map(|a| a.0).collect();
    let mut lihat = HashSet::new();
    let mut hasil = vec![];
    let mut kurang = false;
    for &(ip, awalan) in antarmuka {
        let IpAddr::V4(ip) = ip else { continue };
        if ip.is_loopback() || awalan == 0 || awalan >= 31 {
            continue;
        }
        if !ip.is_private() {
            kurang = true;
            continue;
        }
        let dipakai = if awalan < AWALAN_TERBESAR {
            kurang = true;
            24
        } else {
            awalan
        };
        let topeng = u32::MAX << (32 - dipakai as u32);
        let awal = u32::from(ip) & topeng;
        for n in awal + 1..awal | !topeng {
            let a = Ipv4Addr::from(n);
            if sendiri.contains(&IpAddr::V4(a)) || !lihat.insert(a) {
                continue;
            }
            if hasil.len() >= MAKS_ALAMAT {
                return (hasil, true);
            }
            hasil.push(a);
        }
    }
    (hasil, kurang)
}

/// Kartu jaringan yang dipakai untuk memanggil, dan alamat panggilannya.
pub fn alamat_panggilan(antarmuka: &[(IpAddr, u8)]) -> Vec<(Ipv4Addr, Vec<Ipv4Addr>)> {
    antarmuka
        .iter()
        .filter_map(|&(ip, awalan)| match ip {
            IpAddr::V4(ip) if !ip.is_loopback() && (1..31).contains(&awalan) => {
                let subnet = Ipv4Addr::from(u32::from(ip) | !(u32::MAX << (32 - awalan as u32)));
                Some((ip, vec![Ipv4Addr::BROADCAST, subnet]))
            }
            _ => None,
        })
        .collect()
}

fn potong(v: &Value) -> String {
    v.as_str().unwrap_or("").trim().chars().take(64).collect()
}

/// Tanyakan `/halo`. `None` bila yang menjawab bukan Pusat KasirJet.
async fn halo(http: &reqwest::Client, alamat: SocketAddr) -> Option<PusatDitemukan> {
    let res = http.get(format!("http://{alamat}/api/v1/halo")).timeout(WAKTU_HALO).send().await.ok()?;
    let v: Value = res.json().await.ok()?;
    let h = &v["hasil"];
    let nama = potong(&h["namaKomputer"]);
    if v["ok"] != true || nama.is_empty() || !h["jamDinding"].is_string() {
        return None;
    }
    Some(PusatDitemukan { nama_toko: potong(&h["namaToko"]), nama_komputer: nama, alamat: alamat.ip().to_string() })
}

/// Periksa semua alamat ini bersamaan (paling banyak `BERSAMAAN` sekaligus) dan kembalikan yang menjawab sebagai Pusat.
pub async fn periksa_alamat(alamat: Vec<SocketAddr>) -> Vec<PusatDitemukan> {
    let http = klien_http();
    let giliran = Arc::new(tokio::sync::Semaphore::new(BERSAMAAN));
    let tugas: Vec<_> = alamat
        .into_iter()
        .map(|a| {
            let (http, giliran) = (http.clone(), giliran.clone());
            tauri::async_runtime::spawn(async move {
                let izin = giliran.acquire_owned().await.ok()?;
                let sentuh = timeout(WAKTU_SENTUH, TcpStream::connect(a)).await;
                drop(izin);
                match sentuh {
                    Ok(Ok(soket)) => drop(soket),
                    _ => return None,
                }
                halo(&http, a).await
            })
        })
        .collect();
    let mut hasil = vec![];
    for t in tugas {
        if let Ok(Some(p)) = t.await {
            hasil.push(p);
        }
    }
    hasil
}

/// Panggil lewat UDP dari alamat `dari`, lalu kumpulkan alamat yang menyahut.
pub async fn panggil(dari: Ipv4Addr, tujuan: Vec<SocketAddr>) -> Vec<IpAddr> {
    let Ok(soket) = UdpSocket::bind((dari, 0)).await else { return vec![] };
    let _ = soket.set_broadcast(true);
    let batas = Instant::now() + WAKTU_SAHUTAN;
    // Dikirim dua kali, karena UDP bisa hilang di jalan.
    let mut hasil = vec![];
    let mut badan = [0u8; 64];
    for bagian in [batas - WAKTU_SAHUTAN / 2, batas] {
        for t in &tujuan {
            let _ = soket.send_to(PANGGILAN, t).await;
        }
        while let Ok(r) = timeout_at(bagian, soket.recv_from(&mut badan)).await {
            match r {
                Ok((n, a)) if &badan[..n] == SAHUTAN && !hasil.contains(&a.ip()) => hasil.push(a.ip()),
                Ok(_) => {}
                // Windows melaporkan "port tidak terjangkau" dari kiriman sebelumnya di sini; sahutan lain masih bisa datang.
                Err(_) => tokio::time::sleep(Duration::from_millis(20)).await,
            }
        }
    }
    hasil
}

/// Buang yang sama (satu Pusat bisa terlihat lewat kabel dan Wi-Fi sekaligus), lalu urutkan menurut nama.
pub fn rapikan(semua: Vec<PusatDitemukan>) -> Vec<PusatDitemukan> {
    let mut lihat = HashSet::new();
    let mut hasil: Vec<_> = semua.into_iter().filter(|p| lihat.insert((p.nama_komputer.to_lowercase(), p.nama_toko.clone()))).collect();
    hasil.sort_by_key(|p| (p.nama_toko.to_lowercase(), p.nama_komputer.to_lowercase()));
    hasil
}

/// Cari semua Pusat di jaringan komputer ini. Biasanya selesai dalam 1 sampai 5 detik.
pub async fn cari_pusat(port: u16, antarmuka: Vec<(IpAddr, u8)>) -> Vec<PusatDitemukan> {
    let (alamat, kurang) = alamat_dipindai(&antarmuka);
    let mut hasil = periksa_alamat(alamat.into_iter().map(|a| SocketAddr::new(a.into(), port)).collect()).await;
    // UDP hanya bila perlu: di sebagian Windows, membuka jalur UDP bisa memunculkan pertanyaan izin di komputer kasir.
    if hasil.is_empty() || kurang {
        let tugas: Vec<_> = alamat_panggilan(&antarmuka)
            .into_iter()
            .map(|(dari, tujuan)| tauri::async_runtime::spawn(panggil(dari, tujuan.into_iter().map(|t| SocketAddr::new(t.into(), port)).collect())))
            .collect();
        let mut sahut = HashSet::new();
        for t in tugas {
            sahut.extend(t.await.unwrap_or_default());
        }
        let baru = sahut
            .into_iter()
            .filter(|ip| !antarmuka.iter().any(|a| a.0 == *ip) && !hasil.iter().any(|p| p.alamat == ip.to_string()))
            .map(|ip| SocketAddr::new(ip, port))
            .collect();
        hasil.extend(periksa_alamat(baru).await);
    }
    rapikan(hasil)
}

/// Di Pusat: sahuti panggilan dari komputer di jaringan yang sama. Sahutannya tidak berisi data toko dan tidak lebih besar
/// dari panggilannya. Berjalan sampai tugasnya dihentikan.
pub async fn sahuti(soket: UdpSocket, antarmuka: Antarmuka) {
    let mut badan = [0u8; 64];
    loop {
        match soket.recv_from(&mut badan).await {
            Ok((n, dari)) if &badan[..n] == PANGGILAN && satu_subnet(dari.ip(), &antarmuka()) => {
                let _ = soket.send_to(SAHUTAN, dari).await;
            }
            Ok(_) => {}
            Err(_) => tokio::time::sleep(Duration::from_millis(50)).await,
        }
    }
}
