//! Uji master barang: simpan, ganti kode, hapus (log del*.txt), dan Cari Barang mode stok minimum.

use crate::db;
use crate::master::{self, hapus_barang, simpan_master};
use rusqlite::Connection;
use serde_json::{json, Map, Value};

fn setup() -> (Connection, std::path::PathBuf) {
    let dir = std::env::temp_dir().join(format!("tokopro-barang-{}-{:?}", std::process::id(), std::thread::current().id()).replace(['(', ')'], ""));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    (db::open(&dir.join("t.db")).unwrap(), dir)
}

fn data(kode: &str, nama: &str) -> Map<String, Value> {
    let Value::Object(m) = json!({ "kodebarang": kode, "namabarang": nama, "kodesatuan": "PCS", "stokawal": 10, "stokmin": 5, "hrgbeli": 100, "hrgjual": 120 }) else { unreachable!() };
    m
}

fn n(c: &Connection, sql: &str) -> i64 {
    c.query_row(sql, [], |r| r.get(0)).unwrap()
}

#[test]
fn kode_kembar_ditolak_dengan_pesan_asli() {
    let (mut c, _d) = setup();
    let t = master::table("mdbarang").unwrap();
    simpan_master(&mut c, t, &data("A1", "Sabun"), None).unwrap();
    let err = simpan_master(&mut c, t, &data("a1", "Lain"), None).unwrap_err();
    assert_eq!(err, "Kode barang sudah digunakan pada item barang lain, gunakan kode yang lain.");
}

#[test]
fn ganti_kode_barang_ikut_mengubah_referensi_transaksi() {
    let (mut c, _d) = setup();
    let t = master::table("mdbarang").unwrap();
    simpan_master(&mut c, t, &data("A1", "Sabun"), None).unwrap();
    simpan_master(&mut c, t, &data("B2", "Sampo"), None).unwrap();
    c.execute("INSERT INTO transaksidetil (kode, nourut, kodebarang) VALUES ('TJ', 1, 'A1')", []).unwrap();
    let mut d = data("A9", "Sabun baru");
    d.remove("stokawal");
    simpan_master(&mut c, t, &d, Some("A1")).unwrap();
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mdbarang WHERE kodebarang='A9' AND namabarang='Sabun baru'"), 1);
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mdbarang WHERE kodebarang='A1'"), 0);
    assert_eq!(n(&c, "SELECT COUNT(*) FROM transaksidetil WHERE kodebarang='A9'"), 1);
    assert_eq!(n(&c, "SELECT COUNT(*) FROM transaksidetil WHERE kodebarang='A1'"), 0);
    // kode milik barang lain tidak boleh dipakai
    let err = simpan_master(&mut c, t, &data("B2", "x"), Some("A9")).unwrap_err();
    assert!(err.starts_with("Kode barang sudah digunakan"));
    // menyimpan dengan kode yang sama tetap jalan
    simpan_master(&mut c, t, &data("A9", "Sabun lagi"), Some("A9")).unwrap();
}

#[test]
fn hapus_barang_langsung_dan_mencatat_log_di_samping_database() {
    let (mut c, dir) = setup();
    let t = master::table("mdbarang").unwrap();
    simpan_master(&mut c, t, &data("A1", "Sabun"), None).unwrap();
    c.execute("INSERT INTO transaksidetil (kode, nourut, kodebarang) VALUES ('TJ', 1, 'A1')", []).unwrap();
    hapus_barang(&c, "a1").unwrap();
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mdbarang"), 0, "tanpa pemeriksaan pemakaian, seperti aslinya");
    let log: Vec<_> = std::fs::read_dir(&dir).unwrap().filter_map(|f| f.ok()).map(|f| f.file_name().to_string_lossy().to_string())
        .filter(|f| f.starts_with("del") && f.ends_with(".txt")).collect();
    assert_eq!(log.len(), 1);
    assert_eq!(log[0].len(), "del26112210.txt".len());
    assert!(std::fs::read_to_string(dir.join(&log[0])).unwrap().contains("A1"));
}

#[test]
fn cari_barang_mode_stok_minimum() {
    let (mut c, _d) = setup();
    let t = master::table("mdbarang").unwrap();
    simpan_master(&mut c, t, &data("A1", "Sabun"), None).unwrap(); // stok 10 > min 5
    let mut d = data("B2", "Sampo");
    d.insert("stokawal".into(), json!(3));
    simpan_master(&mut c, t, &d, None).unwrap();
    assert_eq!(master::cari_barang_opsi(&c, "", 50, false).unwrap().len(), 2);
    let r = master::cari_barang_opsi(&c, "", 50, true).unwrap();
    assert_eq!(r.len(), 1);
    assert_eq!(r[0]["kodebarang"], "B2");
}

#[test]
fn pelanggan_jatuh_tempo_hanya_piutang_penjualan_belum_lunas_sampai_hari_ini() {
    let (c, _d) = setup();
    c.execute_batch(
        "INSERT INTO mdpelanggan (kodepelanggan, namapelanggan) VALUES ('C001','Bu Rina'),('C002','Pak Budi'),('C003','Bu Tina');
         INSERT INTO trkartupiutang (nopiutang, kode, kodepelanggan, jthtempo, status) VALUES
           ('P1','PS','C001','2000-01-01',0),('P2','PS','C001','2000-02-01',0),('P3','PS','C002','2999-01-01',0),('P4','PS','C003','2000-01-01',1);",
    ).unwrap();
    let r = master::pelanggan_jatuh_tempo_daftar(&c, "").unwrap();
    assert_eq!(r.len(), 1, "satu baris per pelanggan, tanpa yang belum jatuh tempo atau sudah lunas");
    assert_eq!(r[0]["kodepelanggan"], "C001");
    assert!(master::pelanggan_jatuh_tempo_daftar(&c, "budi").unwrap().is_empty());
}

/// Kasir mencari di `barcode` dan `barcode2`; keduanya harus ikut berganti supaya barcode lama tidak terbaca lagi.
#[test]
fn barcode_lama_tidak_terbaca_setelah_diganti() {
    let (mut c, d) = setup();
    let t = master::table("mdbarang").unwrap();
    let mut b = data("A1", "Sabun");
    b.insert("barcode".into(), json!("111"));
    simpan_master(&mut c, t, &b, None).unwrap();
    let ketemu = |c: &Connection, kode: &str| crate::trans::cari_satu_kasir(c, kode).unwrap().is_some();
    assert!(ketemu(&c, "111"));
    b.remove("stokawal");
    b.insert("barcode".into(), json!("222"));
    simpan_master(&mut c, t, &b, Some("A1")).unwrap();
    assert!(ketemu(&c, "222") && !ketemu(&c, "111"));
    // Lewat Import Data: tambah barang baru, lalu ganti barcodenya.
    let impor = |c: &mut Connection, jenis: &str, isi: &str| {
        let f = d.join(format!("{jenis}.csv"));
        std::fs::write(&f, isi).unwrap();
        crate::impor::impor(c, jenis, f.to_str().unwrap(), false, &d.join("backup")).unwrap();
    };
    impor(&mut c, "barang", "kodebarang,namabarang,barcode,stokawal\nB1,Teh,333,5\n");
    assert!(ketemu(&c, "333"));
    impor(&mut c, "updatebarang", "kodebarang,barcode\nB1,444\n");
    assert!(ketemu(&c, "444") && !ketemu(&c, "333"));
}

#[test]
fn simpan_ditolak_kalau_data_sudah_diubah_dari_tempat_lain() {
    let (mut c, d) = setup();
    let t = master::table("mdbarang").unwrap();
    simpan_master(&mut c, t, &data("A1", "Sabun"), None).unwrap();
    let isi = |v: serde_json::Value| v.as_object().unwrap().clone();
    // Layar dibuka, lalu pembelian di komputer lain mengganti harga beli.
    let asal = isi(serde_json::json!({ "hrgbeli": c.query_row("SELECT hrgbeli FROM mdbarang", [], |r| r.get::<_, f64>(0)).unwrap(), "hrgjual": 0 }));
    let asal_rak = isi(serde_json::json!({ "rak": "" }));
    c.execute("UPDATE mdbarang SET hrgbeli = hrgbeli + 500", []).unwrap();
    let ubah = isi(serde_json::json!({ "kodebarang": "A1", "hrgjual": 9000 }));
    let err = master::simpan_master_asal(&mut c, t, &ubah, Some("A1"), Some(&asal)).unwrap_err();
    assert!(err.contains("diubah dari tempat lain"), "{err}");
    // Isian yang tidak tersentuh perubahan itu tetap bisa disimpan, dan harga belinya tidak kembali ke nilai lama.
    let beli: f64 = c.query_row("SELECT hrgbeli FROM mdbarang", [], |r| r.get(0)).unwrap();
    master::simpan_master_asal(&mut c, t, &isi(serde_json::json!({ "kodebarang": "A1", "rak": "R9" })), Some("A1"), Some(&asal_rak)).unwrap();
    let (rak, kini): (String, f64) = c.query_row("SELECT rak, hrgbeli FROM mdbarang", [], |r| Ok((r.get(0)?, r.get(1)?))).unwrap();
    assert_eq!((rak.as_str(), kini), ("R9", beli));
    // Menyimpan tanpa mengubah apa pun tetap berhasil, dan data yang sudah dihapus ketahuan.
    let kel = master::table("mdkelompok").unwrap();
    c.execute("INSERT INTO mdkelompok (kodekelompok, namakelompok) VALUES ('77','Uji')", []).unwrap();
    master::simpan_master_asal(&mut c, kel, &isi(serde_json::json!({ "kodekelompok": "77" })), Some("77"), None).unwrap();
    c.execute("DELETE FROM mdkelompok WHERE kodekelompok='77'", []).unwrap();
    assert!(master::simpan_master_asal(&mut c, kel, &isi(serde_json::json!({ "kodekelompok": "77" })), Some("77"), None).unwrap_err().contains("sudah tidak ada"));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn cari_barang_juga_mencocokkan_barcode() {
    let (c, d) = setup();
    c.execute_batch(
        "INSERT INTO mdbarang (kodebarang,namabarang,barcode,jenis,aktif,stokmin,stokakhir) VALUES
         ('A1','Teh 250 ML','8991112','Barang',1,5,3), ('A2','Kopi','8992503','Barang',1,5,6), ('A3','Gula',NULL,'Barang',0,5,1), ('A4','Beras','777','Barang',1,0,0);",
    )
    .unwrap();
    let kode = |cari: &str| master::cari_barang_opsi(&c, cari, 50, false).unwrap().iter().map(|r| r["kodebarang"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(kode("8991112"), ["A1"]);
    assert_eq!(kode("250"), ["A1", "A2"], "yang cocok namanya tetap paling atas");
    assert_eq!(kode(""), ["A1", "A2", "A3", "A4"]);
    assert_eq!(master::hitung_ringkas(&c).unwrap(), serde_json::json!({ "aktif": 3, "menipis": 1 }), "barang nonaktif dan yang tanpa batas minimum tidak dihitung");
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn foto_ikut_pindah_ke_kode_baru() {
    use crate::berkas::{foto_ganti_kode, foto_salin};
    let (_c, d) = setup();
    let (dir, asal) = (d.join("foto"), d.join("gambar.png"));
    std::fs::write(&asal, "foto A").unwrap();
    foto_salin(&dir, "A1", asal.to_str().unwrap()).unwrap();
    let sisa = d.join("sisa.jpg");
    std::fs::write(&sisa, "foto barang yang sudah dihapus").unwrap();
    foto_salin(&dir, "B/2", sisa.to_str().unwrap()).unwrap();
    assert!(foto_ganti_kode(&dir, "A1", "B/2").unwrap());
    assert_eq!(std::fs::read_to_string(dir.join("B_2.png")).unwrap(), "foto A");
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1, "foto lama di kode baru diganti, dan tidak ada sisa file");
    assert!(!foto_ganti_kode(&dir, "tanpa-foto", "C3").unwrap());
    assert!(!foto_ganti_kode(&dir, "B/2", "B_2").unwrap(), "nama filenya sama");
    assert!(foto_ganti_kode(&dir, "B_2", "b_2").unwrap());
    assert_eq!(std::fs::read_dir(&dir).unwrap().flatten().map(|f| f.file_name().to_string_lossy().into_owned()).collect::<Vec<_>>(), ["b_2.png"]);
    let _ = std::fs::remove_dir_all(d);
}
