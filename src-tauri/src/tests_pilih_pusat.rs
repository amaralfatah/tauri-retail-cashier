//! Uji memilih Pusat dari daftar (rancangan 5.6): alamat yang diperiksa, panggilan UDP, permintaan izin, dan komputer kasir
//! yang menemukan Pusat lagi setelah alamatnya berubah.

use crate::jaringan::klien::Status;
use crate::jaringan::permintaan::{DaftarPermintaan, Jawaban, MAKS_PERMINTAAN, MASA_DIAM, MASA_TOLAK};
use crate::jaringan::temu::*;
use crate::tests_klien::{data_pusat, jalan, kasir_baru, nyalakan, tunggu};
use serde_json::{json, Value};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::{Duration, Instant};

fn ip(t: &str) -> IpAddr {
    t.parse().unwrap()
}
const KUNCI_A: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const KUNCI_B: &str = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

/* ---- mencari di jaringan ---- */

#[test]
fn alamat_yang_diperiksa_hanya_jaringan_toko() {
    let (a, kurang) = alamat_dipindai(&[(ip("192.168.10.5"), 24), (ip("127.0.0.1"), 8), (ip("fe80::1"), 64)]);
    assert_eq!(a.len(), 253); // 254 alamat dikurangi komputer ini
    assert!(!a.contains(&Ipv4Addr::new(192, 168, 10, 5)) && !a.contains(&Ipv4Addr::new(192, 168, 10, 0)) && !a.contains(&Ipv4Addr::new(192, 168, 10, 255)));
    assert!(!kurang);

    // Kabel langsung dan alamat internet tidak diperiksa satu per satu: pakai panggilan UDP.
    assert_eq!(alamat_dipindai(&[(ip("169.254.20.7"), 16)]), (vec![], true));
    assert_eq!(alamat_dipindai(&[(ip("8.8.8.8"), 24)]), (vec![], true));

    // Jaringan besar: hanya /24 di sekitar komputer ini.
    let (a, kurang) = alamat_dipindai(&[(ip("10.1.2.3"), 8)]);
    assert_eq!(a.len(), 253);
    assert!(kurang && a.iter().all(|x| x.octets()[..3] == [10, 1, 2]));

    // Dua kartu di jaringan yang sama tidak diperiksa dua kali, dan jumlahnya dibatasi.
    assert_eq!(alamat_dipindai(&[(ip("192.168.1.2"), 24), (ip("192.168.1.3"), 24)]).0.len(), 252);
    let banyak: Vec<_> = (0..20).map(|n| (IpAddr::V4(Ipv4Addr::new(192, 168, n, 1)), 24)).collect();
    let (a, kurang) = alamat_dipindai(&banyak);
    assert!(a.len() == 2048 && kurang);
}

#[test]
fn panggilan_dikirim_ke_seluruh_jaringan_setiap_kartu() {
    let p = alamat_panggilan(&[(ip("169.254.20.7"), 16), (ip("127.0.0.1"), 8), (ip("192.168.1.9"), 24)]);
    assert_eq!(p.len(), 2);
    assert_eq!(p[0], (Ipv4Addr::new(169, 254, 20, 7), vec![Ipv4Addr::BROADCAST, Ipv4Addr::new(169, 254, 255, 255)]));
    assert_eq!(p[1].1[1], Ipv4Addr::new(192, 168, 1, 255));
}

#[test]
fn pusat_ditemukan_lewat_alamat_dan_lewat_panggilan() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    let mati = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap(); // langsung ditutup lagi

    let ketemu = jalan(periksa_alamat(vec![mati, server.alamat]));
    assert_eq!(ketemu.len(), 1);
    assert_eq!((ketemu[0].nama_komputer.as_str(), ketemu[0].alamat.as_str()), ("PUSAT-UJI", "127.0.0.1"));

    assert_eq!(jalan(panggil(Ipv4Addr::LOCALHOST, vec![server.alamat])), vec![ip("127.0.0.1")]);

    // Server ditutup: panggilan tidak dijawab lagi.
    let alamat = server.alamat;
    drop(server);
    std::thread::sleep(Duration::from_millis(100));
    assert!(jalan(panggil(Ipv4Addr::LOCALHOST, vec![alamat])).is_empty());
}

#[test]
fn pusat_yang_terlihat_lewat_dua_kartu_hanya_tampil_sekali() {
    let p = |n: &str, a: &str| PusatDitemukan { nama_toko: "Toko".into(), nama_komputer: n.into(), alamat: a.into() };
    let r = rapikan(vec![p("TOKO-PC", "192.168.1.2"), p("GUDANG", "192.168.1.3"), p("toko-pc", "10.0.0.2")]);
    assert_eq!(r.iter().map(|x| x.nama_komputer.as_str()).collect::<Vec<_>>(), ["GUDANG", "TOKO-PC"]);
}

/* ---- permintaan izin ---- */

fn angka(j: Jawaban) -> String {
    match j {
        Jawaban::Menunggu { angka } => angka,
        x => panic!("{x:?}"),
    }
}

#[test]
fn izin_terikat_pada_kunci_bukan_pada_nama_atau_alamat() {
    let (d, t) = (DaftarPermintaan::default(), Instant::now());
    let a = angka(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_A, t));
    assert_eq!(a.len(), 4);
    assert_eq!(angka(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_A, t)), a); // angka tetap selama satu permintaan
    let daftar = d.daftar(t);
    assert_eq!(daftar.len(), 1);
    assert_eq!((daftar[0]["namaKomputer"].as_str(), daftar[0]["angka"].as_str()), (Some("KASIR-1"), Some(a.as_str())));

    d.jawab(daftar[0]["id"].as_u64().unwrap(), true, t).unwrap();
    // Perangkat lain dengan nama yang sama tidak ikut diizinkan.
    assert!(matches!(d.tanya("KASIR-1", ip("10.0.0.3"), KUNCI_B, t), Jawaban::Menunggu { .. }));
    assert!(matches!(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_A, t), Jawaban::Diizinkan { .. }));
    // Kunci lain dari alamat yang sama mulai dari menunggu lagi, dan izin yang lama hilang.
    assert!(matches!(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_B, t), Jawaban::Menunggu { .. }));
    assert!(matches!(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_A, t), Jawaban::Menunggu { .. }));
}

#[test]
fn permintaan_ditolak_ditinggalkan_dan_dibatasi() {
    let (d, t) = (DaftarPermintaan::default(), Instant::now());
    d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_A, t);
    let id = d.daftar(t)[0]["id"].as_u64().unwrap();
    d.jawab(id, false, t).unwrap();
    assert!(d.daftar(t).is_empty());
    assert_eq!(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_B, t), Jawaban::Ditolak);
    assert!(d.jawab(id, true, t).is_err(), "yang sudah ditolak tidak bisa diizinkan lewat tombol yang tertinggal");
    let nanti = t + MASA_TOLAK + Duration::from_secs(1);
    assert!(matches!(d.tanya("KASIR-1", ip("10.0.0.2"), KUNCI_B, nanti), Jawaban::Menunggu { .. }));

    // Kasir yang berhenti bertanya hilang dari daftar dan tidak bisa diizinkan lagi.
    let id = d.daftar(nanti)[0]["id"].as_u64().unwrap();
    let lewat = nanti + MASA_DIAM + Duration::from_secs(1);
    assert!(d.daftar(lewat).is_empty());
    assert!(d.jawab(id, true, lewat).is_err());

    for n in 0..MAKS_PERMINTAAN {
        assert!(matches!(d.tanya("X", IpAddr::V4(Ipv4Addr::new(10, 0, 1, n as u8)), KUNCI_A, lewat), Jawaban::Menunggu { .. }));
    }
    assert_eq!(d.tanya("X", ip("10.0.2.1"), KUNCI_A, lewat), Jawaban::Penuh);
}

#[test]
fn kasir_memilih_pusat_lalu_tersambung_setelah_diizinkan() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    let kasir = kasir_baru(server.alamat.port());
    // Nama komputer dari daftar tidak dikenal resolver; alamat dari daftar yang dipakai.
    kasir.klien.atur_pusat_di("PUSAT-UJI", Some(ip("127.0.0.1")), None).unwrap();

    assert!(jalan(kasir.klien.minta_izin(false)).is_err(), "harus dimulai dulu");
    let v = jalan(kasir.klien.minta_izin(true)).unwrap();
    assert_eq!(v["status"], "menunggu", "{v}");
    let daftar = server.pusat.permintaan.daftar(Instant::now());
    assert_eq!((daftar.len(), &daftar[0]["angka"], &daftar[0]["namaKomputer"]), (1, &v["angka"], &json!("KASIR-UJI")));
    assert_ne!(kasir.klien.status(), Status::Tersambung);
    let perangkat = || data.db.lock().unwrap().query_row("SELECT COUNT(*), COALESCE(SUM(aktif),0) FROM perangkat", [], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).unwrap();
    assert_eq!(perangkat(), (0, 0), "belum ada token sebelum Manager mengizinkan");

    server.pusat.permintaan.jawab(daftar[0]["id"].as_u64().unwrap(), true, Instant::now()).unwrap();
    assert_eq!(jalan(kasir.klien.minta_izin(false)).unwrap()["status"], "tersambung");
    assert_eq!(kasir.klien.status(), Status::Tersambung);
    assert_eq!(perangkat(), (1, 1));
    kasir.perintah("login", json!({ "iduser": "kasir1", "password": "rahasia" })).unwrap();
}

#[test]
fn kasir_yang_ditolak_mendapat_pesan() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    let kasir = kasir_baru(server.alamat.port());
    jalan(kasir.klien.minta_izin(true)).unwrap();
    let id = server.pusat.permintaan.daftar(Instant::now())[0]["id"].as_u64().unwrap();
    server.pusat.permintaan.jawab(id, false, Instant::now()).unwrap();
    let v = jalan(kasir.klien.minta_izin(false)).unwrap();
    assert!(v["status"] == "ditolak" && v["pesan"].as_str().unwrap().contains("ditolak di Pusat"), "{v}");
    assert_ne!(kasir.klien.status(), Status::Tersambung);
}

/// Jawaban pertama sesudah diizinkan hilang di jalan: kasir bertanya lagi, dan hanya satu perangkat yang aktif.
#[test]
fn jawaban_izin_yang_hilang_tidak_meninggalkan_perangkat_ganda() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    let http = crate::jaringan::klien::klien_http();
    let minta = |ip: &str, kunci: &str| -> (u16, Value) {
        jalan(async {
            let r = http.post(format!("http://{}/api/v1/minta", server.alamat)).header("x-uji-ip", ip).json(&json!({ "namaKomputer": "K", "kunci": kunci })).send().await.unwrap();
            (r.status().as_u16(), r.json().await.unwrap())
        })
    };
    assert_eq!(minta("127.0.0.2", KUNCI_A).1["hasil"]["status"], "menunggu");
    let id = server.pusat.permintaan.daftar(Instant::now())[0]["id"].as_u64().unwrap();
    server.pusat.permintaan.jawab(id, true, Instant::now()).unwrap();
    let (a, b) = (minta("127.0.0.2", KUNCI_A).1, minta("127.0.0.2", KUNCI_A).1);
    assert!(a["hasil"]["token"].is_string() && b["hasil"]["token"].is_string() && a["hasil"]["token"] != b["hasil"]["token"]);
    let aktif: i64 = data.db.lock().unwrap().query_row("SELECT COUNT(*) FROM perangkat WHERE aktif = 1", [], |r| r.get(0)).unwrap();
    assert_eq!(aktif, 1);

    // Dari jaringan lain, atau dengan kunci yang terlalu pendek, permintaan tidak pernah sampai ke Manager.
    let (st, v) = minta("10.9.9.9", KUNCI_A);
    assert_eq!((st, v["kode"].as_str()), (403, Some("perlu-kode")));
    assert_eq!(minta("127.0.0.3", "pendek").0, 400);
    assert!(server.pusat.permintaan.daftar(Instant::now()).is_empty());
}

#[test]
fn masa_terima_otomatis_tidak_perlu_izin_lagi() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    server.pusat.buka_terima_otomatis(Duration::from_secs(60));
    let kasir = kasir_baru(server.alamat.port());
    assert_eq!(jalan(kasir.klien.minta_izin(true)).unwrap()["status"], "tersambung");
    assert!(server.pusat.permintaan.daftar(Instant::now()).is_empty());
}

/* ---- alamat Pusat berubah ---- */

#[test]
fn alamat_pusat_berubah_ditemukan_lagi_menurut_namanya() {
    let data = data_pusat();
    let server = nyalakan(&data, 0);
    let kasir = kasir_baru(server.alamat.port());
    kasir.klien.atur_pusat_di("PUSAT-UJI", Some(ip("127.0.0.1")), None).unwrap();
    let (kode, _) = server.pusat.kode_baru().unwrap();
    jalan(kasir.klien.sambung(Some(kode))).unwrap();
    assert!(!jalan(kasir.klien.cari_ulang()), "tanpa pencari tidak ada yang dicari");

    // Klien yang sama setelah dinyalakan ulang: alamat tersimpan sudah tidak berlaku.
    let port = server.alamat.port();
    kasir.pengaturan.lock().unwrap().kasir.as_mut().unwrap().ip_terakhir = Some("127.0.0.99".into());
    let bangun = |nama: &'static str| {
        let hasil = PusatDitemukan { nama_toko: String::new(), nama_komputer: nama.into(), alamat: SocketAddr::from(([127, 0, 0, 1], port)).ip().to_string() };
        let pencari: Pencari = Arc::new(move |_| { let h = hasil.clone(); Box::pin(async move { vec![h] }) });
        let jeda = crate::jaringan::klien::Jeda { tersambung: Duration::from_millis(50), terputus_awal: Duration::from_millis(20), terputus_maks: Duration::from_millis(40) };
        Arc::new(crate::jaringan::klien::Klien::baru(kasir.klien_berkas(), kasir.pengaturan.clone(), "KASIR-UJI".into(), Arc::new(|_| {}), jeda).dengan_pencari(pencari))
    };
    let lain = bangun("KOMPUTER-LAIN");
    assert!(!jalan(lain.cari_ulang()), "komputer dengan nama lain tidak dipakai");

    let baru = bangun("pusat-uji");
    baru.selaraskan();
    assert!(tunggu(|| baru.status() == Status::Tersambung, 30), "{:?}", baru.status());
    assert_eq!(kasir.pengaturan.lock().unwrap().kasir.as_ref().unwrap().ip_terakhir.as_deref(), Some("127.0.0.1"));
}

/* ---- menyambungkan ulang dari layar Login ---- */

fn di_berkas(kasir: &crate::tests_klien::Kasir) -> crate::jaringan::mode::Sambungan {
    crate::jaringan::mode::Pengaturan::muat(&kasir.klien_berkas()).kasir.unwrap()
}

/// KasirJet di Pusat dipasang ulang (database baru): kasir ditolak, lalu disambungkan ulang tanpa login.
#[test]
fn kasir_disambungkan_ulang_setelah_pusat_dipasang_ulang() {
    let lama = data_pusat();
    let mut server = nyalakan(&lama, 0);
    let port = server.alamat.port();
    let kasir = kasir_baru(port);
    let (kode, _) = server.pusat.kode_baru().unwrap();
    jalan(kasir.klien.sambung(Some(kode))).unwrap();
    let token_lama = di_berkas(&kasir).token;
    assert!(token_lama.is_some());
    server.henti();
    assert!(tunggu(|| std::net::TcpStream::connect(("127.0.0.1", port)).is_err(), 5));

    let baru = data_pusat();
    let server = nyalakan(&baru, port);
    let login = || kasir.perintah("login", json!({ "iduser": "kasir1", "password": "rahasia" }));
    assert!(login().is_err());
    assert_eq!(kasir.klien.status(), Status::Ditolak);

    // Percobaan yang dibatalkan mengembalikan keadaan semula, dan pusat.json tidak pernah kehilangan sambungan lama.
    kasir.klien.sambung_ulang("PUSAT-UJI", Some(ip("127.0.0.1"))).unwrap();
    assert_eq!(jalan(kasir.klien.minta_izin(true)).unwrap()["status"], "menunggu");
    assert_eq!(kasir.klien.status_json()["sudahDisambung"], true, "layar pilihan awal tidak boleh muncul selama menunggu");
    assert_eq!(di_berkas(&kasir).token, token_lama);
    kasir.klien.batal_sambung_ulang();
    assert_eq!(kasir.klien.status(), Status::Ditolak);
    assert_eq!(kasir.pengaturan.lock().unwrap().kasir.as_ref().unwrap().token, token_lama);

    // Salah pilih Pusat dulu, lalu yang benar: yang diingat tetap sambungan awal.
    kasir.klien.sambung_ulang("SALAH", Some(ip("127.0.0.1"))).unwrap();
    assert_eq!(jalan(kasir.klien.minta_izin(true)).unwrap()["status"], "tidak-terjangkau");
    kasir.klien.sambung_ulang("PUSAT-UJI", Some(ip("127.0.0.1"))).unwrap();
    assert_eq!(jalan(kasir.klien.minta_izin(true)).unwrap()["status"], "menunggu");
    for p in server.pusat.permintaan.daftar(Instant::now()) {
        let _ = server.pusat.permintaan.jawab(p["id"].as_u64().unwrap(), true, Instant::now());
    }
    assert_eq!(jalan(kasir.klien.minta_izin(false)).unwrap()["status"], "tersambung");
    login().unwrap();
    let token_baru = di_berkas(&kasir).token;
    assert!(token_baru.is_some() && token_baru != token_lama);

    // Batal yang datang terlambat tidak merusak sambungan baru.
    kasir.klien.batal_sambung_ulang();
    assert_eq!(kasir.klien.status(), Status::Tersambung);
    assert_eq!(di_berkas(&kasir).token, token_baru);
}

/// Pusat memang hanya sedang mati: mencoba menyambungkan ulang tidak membuat kasir perlu izin lagi.
#[test]
fn sambung_ulang_yang_gagal_tidak_menghilangkan_sambungan_yang_masih_sah() {
    let data = data_pusat();
    let mut server = nyalakan(&data, 0);
    let port = server.alamat.port();
    let kasir = kasir_baru(port);
    let (kode, _) = server.pusat.kode_baru().unwrap();
    jalan(kasir.klien.sambung(Some(kode))).unwrap();
    server.henti();
    assert!(tunggu(|| kasir.klien.status() == Status::Terputus, 5));
    kasir.klien.sambung_ulang("127.0.0.1", None).unwrap();
    assert_eq!(jalan(kasir.klien.minta_izin(true)).unwrap()["status"], "tidak-terjangkau");
    kasir.klien.batal_sambung_ulang();
    let _server = nyalakan(&data, port);
    assert!(tunggu(|| kasir.klien.status() == Status::Tersambung, 5));
    kasir.perintah("login", json!({ "iduser": "kasir1", "password": "rahasia" })).unwrap();
}

/// Atur ulang dari layar Login: hanya saat Pusat tidak bisa dipakai masuk, dan data toko di komputer ini tidak disentuh.
#[test]
fn atur_ulang_kasir_hanya_saat_tidak_bisa_masuk() {
    use crate::jaringan::{kendali::Kendali, klien::Klien, mode::Mode};
    let data = data_pusat();
    let mut server = nyalakan(&data, 0);
    let port = server.alamat.port();
    let folder = std::env::temp_dir().join(format!("kasirjet-atur-ulang-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    let berkas = folder.join("pusat.json");
    std::fs::write(folder.join("tokopro.db"), "data lama").unwrap();

    let kendali = Kendali::baru(berkas.clone());
    let (b, p) = kendali.bersama();
    let klien = std::sync::Arc::new(Klien::baru(b, p, "KASIR-UJI".into(), std::sync::Arc::new(|_| {}), Default::default()));
    assert!(jalan(crate::kasir_atur_ulang_di(&kendali, &klien)).is_err(), "bukan komputer kasir");
    klien.atur_pusat("127.0.0.1", Some(port)).unwrap();
    let (kode, _) = server.pusat.kode_baru().unwrap();
    jalan(klien.sambung(Some(kode))).unwrap();

    let err = jalan(crate::kasir_atur_ulang_di(&kendali, &klien)).unwrap_err();
    assert!(err.contains("sudah tersambung") && berkas.exists() && kendali.mode() == Mode::Kasir, "{err}");

    server.henti();
    assert!(tunggu(|| std::net::TcpStream::connect(("127.0.0.1", port)).is_err(), 5));
    jalan(crate::kasir_atur_ulang_di(&kendali, &klien)).unwrap();
    assert!(!kendali.ada_berkas() && kendali.mode() == Mode::Tunggal);
    assert!(folder.join("pusat-lama.json").exists());
    assert_eq!(std::fs::read_to_string(folder.join("tokopro.db")).unwrap(), "data lama");
    // Pemeriksaan yang tertinggal tidak menulis pusat.json lagi, jadi pilihan awal tetap muncul saat dibuka ulang.
    jalan(klien.periksa());
    assert!(!berkas.exists());
    let _ = std::fs::remove_dir_all(&folder);
}
