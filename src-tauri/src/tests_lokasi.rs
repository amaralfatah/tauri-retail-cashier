//! Uji lokasi data toko (`lokasi.rs`): memindahkan ke drive lain, memakai data yang sudah ada, dan data yang tidak ditemukan.

use crate::database::{folder_bawaan, lokasi_db};
use crate::db::open;
use crate::lokasi::{drive::Drive, *};
use rusqlite::Connection;
use std::path::{Path, PathBuf};

fn tmp(nama: &str) -> PathBuf {
    use std::sync::atomic::{AtomicU32, Ordering};
    static N: AtomicU32 = AtomicU32::new(0);
    let d = std::env::temp_dir().join(format!("tokopro-lokasi-{nama}-{}-{}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    let d = std::fs::canonicalize(d).unwrap();
    // Di Windows hasilnya berawalan `\\?\`, padahal aplikasi selalu menerima alamat biasa seperti `D:\KasirJet`.
    d.to_str().and_then(|s| s.strip_prefix(r"\\?\")).map(PathBuf::from).unwrap_or(d)
}

fn isi(c: &Connection, toko: &str, barang: i64) {
    c.execute("UPDATE tseting SET namausaha = ?1", [toko]).unwrap();
    for i in 0..barang {
        c.execute("INSERT INTO mdbarang (kodebarang, namabarang) VALUES (?1, 'Barang')", [format!("{toko}-{i}")]).unwrap();
    }
}

/// `<akar>/c` = folder data aplikasi, `<akar>/d` = drive lain.
fn dua_drive(nama: &str) -> (PathBuf, PathBuf, PathBuf) {
    let akar = tmp(nama);
    let (c, d) = (akar.join("c"), akar.join("d"));
    std::fs::create_dir_all(&c).unwrap();
    std::fs::create_dir_all(&d).unwrap();
    (akar, c, d)
}

fn jumlah(c: &Connection) -> i64 {
    c.query_row("SELECT COUNT(*) FROM mdbarang", [], |r| r.get(0)).unwrap()
}

fn toko(c: &Connection) -> String {
    c.query_row("SELECT namausaha FROM tseting", [], |r| r.get(0)).unwrap()
}

#[test]
fn pindah_membawa_database_dan_foto_lalu_dibuka_dari_sana() {
    let (akar, c, d) = dua_drive("pindah");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 3);
    std::fs::create_dir_all(c.join("foto")).unwrap();
    std::fs::write(c.join("foto").join("A-1.jpg"), b"gambar").unwrap();
    let ke = d.join("KasirJet");

    let lama = pindah(&mut conn, &c, &ke).unwrap().expect("data lama disimpan sebagai cadangan");

    assert_eq!(lokasi_db(&conn).unwrap(), ke.join(NAMA_DB));
    assert_eq!(jumlah(&conn), 3);
    assert_eq!(std::fs::read(ke.join("foto").join("A-1.jpg")).unwrap(), b"gambar");
    // Data lama tidak lagi bisa terbuka sebagai data toko, tetapi salinannya utuh.
    assert!(!c.join(NAMA_DB).exists() && !c.join("foto").exists());
    assert_eq!(jumlah(&open(&lama).unwrap()), 3);
    // Tulisan baru masuk ke tempat baru, dan tempat itu yang dibuka berikutnya.
    isi(&conn, "Toko B", 1);
    drop(conn);
    assert_eq!(periksa_awal(&c), Awal::Buka(ke.join(NAMA_DB)));
    assert_eq!(jumlah(&open(&ke.join(NAMA_DB)).unwrap()), 4);
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn pindah_kembali_ke_folder_bawaan_menghapus_catatan() {
    let (akar, c, d) = dua_drive("kembali");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 2);
    pindah(&mut conn, &c, &d.join("KasirJet")).unwrap();
    pindah(&mut conn, &c, &c).unwrap();
    assert_eq!(tempat(&c).unwrap(), c);
    assert_eq!((lokasi_db(&conn).unwrap(), jumlah(&conn)), (c.join(NAMA_DB), 2));
    assert!(!d.join("KasirJet").join(NAMA_DB).exists());
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn pindah_ke_folder_berisi_data_ditolak_dan_tidak_menimpa() {
    let (akar, c, d) = dua_drive("tolak");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 1);
    let ke = d.join("KasirJet");
    std::fs::create_dir_all(&ke).unwrap();
    isi(&open(&ke.join(NAMA_DB)).unwrap(), "Toko Lain", 5);

    assert_eq!(pindah(&mut conn, &c, &ke).unwrap_err(), PESAN_SUDAH_ADA);

    assert_eq!((lokasi_db(&conn).unwrap(), toko(&conn)), (c.join(NAMA_DB), "Toko A".to_string()));
    assert_eq!(jumlah(&open(&ke.join(NAMA_DB)).unwrap()), 5);
    assert_eq!(tempat(&c).unwrap(), c);
    // File yang bukan database pun tidak ditimpa.
    let rusak = d.join("Lain");
    std::fs::create_dir_all(&rusak).unwrap();
    std::fs::write(rusak.join(NAMA_DB), b"bukan database sama sekali, isinya teks biasa").unwrap();
    assert!(pindah(&mut conn, &c, &rusak).is_err());
    assert!(std::fs::read(rusak.join(NAMA_DB)).unwrap().starts_with(b"bukan"));
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn pindah_gagal_membiarkan_data_semula() {
    let (akar, c, d) = dua_drive("gagal");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 2);
    // Catatan lokasi tidak bisa ditulis: tempatnya sudah dipakai sebuah folder.
    std::fs::create_dir_all(c.join("lokasi-data.json.tmp")).unwrap();
    let ke = d.join("KasirJet");
    let pesan = pindah(&mut conn, &c, &ke).unwrap_err();
    assert!(pesan.contains("tetap di tempat semula"), "{pesan}");
    assert_eq!((lokasi_db(&conn).unwrap(), jumlah(&conn)), (c.join(NAMA_DB), 2));
    assert!(!ke.join(NAMA_DB).exists() && !ke.join("foto").exists());
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn database_baru_yang_kosong_pindah_tanpa_meninggalkan_cadangan() {
    let (akar, c, d) = dua_drive("kosong");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    let ke = d.join("KasirJet");
    assert_eq!(pindah(&mut conn, &c, &ke).unwrap(), None);
    assert!(!c.join(NAMA_DB).exists() && !c.join("backup").exists());
    // Sisa database kosong boleh dipakai ulang, mis. bila pengambilan data lama gagal lalu diulang.
    assert_eq!(folder_kosong(&d), ke);
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn drive_tidak_terbaca_tidak_membuat_database_baru() {
    let (akar, c, d) = dua_drive("hilang");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 2);
    let ke = d.join("KasirJet");
    pindah(&mut conn, &c, &ke).unwrap();
    drop(conn);
    std::fs::rename(&d, akar.join("dicabut")).unwrap();
    assert_eq!(periksa_awal(&c), Awal::Hilang(ke.display().to_string()));
    assert!(!ke.exists() && !c.join(NAMA_DB).exists());
    // Dipasang lagi: langsung terbuka.
    std::fs::rename(akar.join("dicabut"), &d).unwrap();
    assert_eq!(periksa_awal(&c), Awal::Buka(ke.join(NAMA_DB)));
    // Catatan yang rusak juga tidak boleh berakhir dengan toko kosong.
    std::fs::write(c.join("lokasi-data.json"), "{").unwrap();
    assert_eq!(periksa_awal(&c), Awal::Hilang(String::new()));
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn cadangan_dipulihkan_ke_folder_bawaan_saat_drive_rusak() {
    let (akar, c, d) = dua_drive("pulih");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko A", 4);
    pindah(&mut conn, &c, &d.join("KasirJet")).unwrap();
    let file = crate::database::backup_ke(&conn, &c.join("backup"), "otomatis").unwrap();
    drop(conn);
    std::fs::remove_dir_all(&d).unwrap();

    let conn = pulihkan_di_bawaan(&c, &file).unwrap();
    assert_eq!((lokasi_db(&conn).unwrap(), jumlah(&conn)), (c.join(NAMA_DB), 4));
    assert_eq!(periksa_awal(&c), Awal::Buka(c.join(NAMA_DB)));
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn setelah_install_ulang_data_di_drive_lain_ditemukan_dan_dipakai() {
    let (akar, c, d) = dua_drive("ulang");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Toko Lama", 6);
    conn.execute("INSERT INTO perangkat (nama_komputer, token_hash, dibuat, terakhir_terlihat, aktif, otomatis) VALUES ('KASIR-1', 'x', 1, 1, 1, 0)", []).unwrap();
    pindah(&mut conn, &c, &d.join("KasirJet")).unwrap();
    drop(conn);
    // Database kosong dan folder lain tidak ikut ditawarkan.
    std::fs::create_dir_all(d.join("Kosong")).unwrap();
    drop(open(&d.join("Kosong").join(NAMA_DB)).unwrap());
    std::fs::create_dir_all(d.join("Foto keluarga")).unwrap();

    // Drive C diformat: folder data aplikasi baru, database baru yang kosong.
    std::fs::remove_dir_all(&c).unwrap();
    std::fs::create_dir_all(&c).unwrap();
    let mut conn = open(&c.join(NAMA_DB)).unwrap();

    let t = cari_di(&[d.clone()]);
    assert_eq!(t.iter().map(|x| (x.folder.clone(), x.nama_toko.as_str())).collect::<Vec<_>>(), vec![(d.join("KasirJet"), "Toko Lama")]);
    assert_eq!(pakai(&mut conn, &c, &t[0].folder).unwrap(), None);
    assert_eq!((toko(&conn), jumlah(&conn)), ("Toko Lama".to_string(), 6));
    assert!(punya_perangkat(&conn), "komputer ini perlu jadi Pusat lagi");
    assert_eq!(periksa_awal(&c), Awal::Buka(d.join("KasirJet").join(NAMA_DB)));
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn memakai_data_lain_menyimpan_data_sekarang_sebagai_cadangan() {
    let (akar, c, d) = dua_drive("pakai");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    isi(&conn, "Sekarang", 2);
    std::fs::create_dir_all(d.join("Lain")).unwrap();
    isi(&open(&d.join("Lain").join(NAMA_DB)).unwrap(), "Lain", 1);
    let lama = pakai(&mut conn, &c, &d.join("Lain")).unwrap().unwrap();
    assert_eq!(toko(&conn), "Lain");
    assert_eq!(toko(&open(&lama).unwrap()), "Sekarang");
    assert!(pakai(&mut conn, &c, &d.join("Lain")).is_err(), "sudah dipakai");
    assert!(pakai(&mut conn, &c, &d.join("Tidak ada")).is_err());
    assert_eq!(toko(&conn), "Lain");
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn cadangan_bawaan_terpisah_dari_data_di_drive_lain() {
    let (akar, c, d) = dua_drive("cadangan");
    let mut conn = open(&c.join(NAMA_DB)).unwrap();
    assert_eq!(folder_cadangan_di(&c, Some(&c)), c.join("backup"));
    pindah(&mut conn, &c, &d.join("KasirJet")).unwrap();
    assert_eq!(folder_cadangan_di(&d.join("KasirJet"), Some(&c)), c.join("backup"));
    // Database yang bukan milik lokasi tercatat (mis. TOKOPRO_DB) tetap dicadangkan di sampingnya.
    assert_eq!(folder_cadangan_di(&d.join("Lain"), Some(&c)), d.join("Lain").join("backup"));
    assert_eq!(folder_bawaan(&conn).unwrap(), d.join("KasirJet").join("backup"), "tanpa folder aplikasi tercatat");
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn tujuan_dan_folder_yang_ditolak() {
    let (akar, _, d) = dua_drive("tujuan");
    assert_eq!(tujuan(&d), d.join("KasirJet"));
    assert_eq!(tujuan(&d.join("kasirjet")), d.join("kasirjet"));
    std::fs::create_dir_all(d.join("Data")).unwrap();
    drop(open(&d.join("Data").join(NAMA_DB)).unwrap());
    assert_eq!(tujuan(&d.join("Data")), d.join("Data"));

    assert!(cek_folder(&d).is_ok());
    for f in ["\\\\SERVER\\data", "//server/data", "KasirJet", "/Users/a/OneDrive - Toko/KasirJet", "/Users/a/Google Drive/KasirJet", "/Users/a/Dropbox"] {
        assert!(cek_folder(Path::new(f)).is_err(), "{f}");
    }
    let _ = std::fs::remove_dir_all(akar);
}

#[test]
fn saran_memilih_drive_data_lama_lalu_drive_pertama_yang_cukup() {
    let (akar, c, d) = dua_drive("saran");
    let gb = 1024 * 1024 * 1024;
    let drive = [Drive { akar: c.clone(), bebas: gb / 2 }, Drive { akar: d.clone(), bebas: 50 * gb }, Drive { akar: akar.join("e"), bebas: 90 * gb }];
    assert_eq!(saran_dari(&drive, None), Some(d.join("KasirJet")), "partisi pemulihan yang hampir penuh dilewati");
    assert_eq!(saran_dari(&drive, Some(&akar.join("e").join("Toko").join("DATAPOS.FDB"))), Some(akar.join("e").join("KasirJet")));
    assert_eq!(saran_dari(&drive[..1], None), None);
    // Data KasirJet yang sudah ada tidak pernah ditimpa.
    std::fs::create_dir_all(d.join("KasirJet")).unwrap();
    isi(&open(&d.join("KasirJet").join(NAMA_DB)).unwrap(), "Lama", 1);
    assert_eq!(saran_dari(&drive, None), Some(d.join("KasirJet 2")));
    let _ = std::fs::remove_dir_all(akar);
}
