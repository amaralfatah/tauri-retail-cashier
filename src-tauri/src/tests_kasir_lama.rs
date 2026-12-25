//! Perilaku kasir, pembelian, retur, dan kas yang disamakan dengan Toko Pro lama.

use crate::auth::User;
use crate::retur::{retur_beli_barang, retur_sumber, retur_transaksi, ReturBrgInput, ReturInput, ReturLine};
use crate::trans::{self, HargaJual, Item, TransInput};
use crate::db;
use rusqlite::Connection;
use serde_json::Value;

struct Dir(std::path::PathBuf);
impl Dir {
    fn new() -> Self {
        use std::sync::atomic::{AtomicU32, Ordering};
        static N: AtomicU32 = AtomicU32::new(0);
        let p = std::env::temp_dir().join(format!("kasirjet-uji-lama-{}-{}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
        std::fs::create_dir_all(&p).unwrap();
        Dir(p)
    }
}
impl Drop for Dir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn setup() -> (Connection, Dir) {
    let dir = Dir::new();
    let conn = db::open(&dir.0.join("t.db")).unwrap();
    conn.execute("UPDATE tseting SET aktiftranskas = 1", []).unwrap();
    conn.execute_batch(
        "INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan,hrgbeli,hrgjual,marginpersen,marginnilai,stokawal,stokakhir)
           VALUES ('A1','Kopi','Barang','PCS',1000,1500,50,500,100,100);
         INSERT INTO mdpelanggan (kodepelanggan,namapelanggan,\"level\",limitkredit) VALUES ('C1','Bu Rina','Level 1',500000);
         INSERT INTO mdpemasok (kodepemasok,namapemasok) VALUES ('S1','CV Maju');
         INSERT INTO mdkaryawan (kodekaryawan,namakaryawan) VALUES ('E1','Pemilik'), ('E2','Kasir Dua');",
    ).unwrap();
    (conn, dir)
}

fn mgr() -> User {
    User { iduser: "u".into(), kodekaryawan: "E1".into(), namakaryawan: "Pemilik".into(), level: "Manager".into(), must_change: false }
}

fn item(satuan: &str, konversi: f64, jml: f64, harga: f64) -> Item {
    Item { kodebarang: "A1".into(), namabarang: "Kopi".into(), kodesatuan: "PCS".into(), satuanjual: satuan.into(), konversi, jmljual: jml, harga, disknilai: 0.0, hrgnormal: 0.0 }
}

fn input(items: Vec<Item>, bayar: f64) -> TransInput {
    TransInput {
        tgl: "2026-12-25".into(), kodepelanggan: String::new(), kodepemasok: String::new(), kodesales: String::new(), catatan: String::new(),
        items, diskonpersen: 0.0, diskonnilai: 0.0, biaya: 0.0, carabayar: "Tunai".into(), jmlbayar: bayar,
        jenisnontunai: String::new(), kartu: String::new(), norefkartu: String::new(), jthtempo: String::new(), update_hrgbeli: false, lanjutkredit: false, bayarnontunai: 0.0, hargajual: vec![], uangmuka: 0.0, kodekasir: String::new(),
    }
}

fn retur(asal: &str, jml: f64, dasar: bool) -> ReturInput {
    ReturInput { tgl: "2026-12-25".into(), asal: asal.into(), catatan: String::new(), items: vec![ReturLine { nourut: 1, jml, dasar }], potong_piutang: false, kodekasir: "E2".into() }
}

fn angka(c: &Connection, sql: &str) -> f64 {
    c.query_row(sql, [], |r| r.get::<_, Option<f64>>(0)).unwrap().unwrap_or(0.0)
}

fn teks(c: &Connection, sql: &str) -> String {
    c.query_row(sql, [], |r| r.get(0)).unwrap()
}

fn nomor(v: &Value) -> String {
    v["notrans"].as_str().unwrap().to_string()
}

#[test]
fn kas_mencatat_kasir_yang_dipilih_di_layar() {
    let (mut c, _d) = setup();
    let mut i = input(vec![item("PCS", 1.0, 2.0, 1500.0)], 3000.0);
    i.kodekasir = "E2".into();
    let asal = nomor(&trans::penjualan(&mut c, &mgr(), &i).unwrap());
    trans::pembelian(&mut c, &mgr(), &TransInput { kodekasir: "E2".into(), ..input(vec![item("PCS", 1.0, 1.0, 1000.0)], 1000.0) }).unwrap();
    retur_transaksi(&mut c, &mgr(), &retur(&asal, 1.0, false), false).unwrap();
    let b = ReturBrgInput { tgl: "2026-12-25".into(), kodepemasok: "S1".into(), kodesales: "E1".into(), catatan: String::new(), items: vec![item("PCS", 1.0, 1.0, 1000.0)], kodekasir: "E2".into() };
    let rb = nomor(&retur_beli_barang(&mut c, &mgr(), &b).unwrap());
    assert_eq!(angka(&c, "SELECT COUNT(*) FROM keuangan"), 4.0);
    assert_eq!(angka(&c, "SELECT COUNT(*) FROM keuangan WHERE kodekaryawan = 'E2' AND namakaryawan = 'Kasir Dua'"), 4.0);
    assert_eq!(teks(&c, &format!("SELECT kodesales FROM transaksi WHERE notrans = '{rb}'")), "E1", "sales retur per barang ikut tersimpan");
}

#[test]
fn bayar_campuran_dicatat_non_tunai_dengan_nama_banknya() {
    let (mut c, _d) = setup();
    trans::penjualan(&mut c, &mgr(), &input(vec![item("PCS", 1.0, 1.0, 1500.0)], 2000.0)).unwrap();
    let mut i = input(vec![item("PCS", 1.0, 10.0, 1500.0)], 5000.0);
    i.carabayar = "Non Tunai".into();
    i.bayarnontunai = 10000.0;
    i.jenisnontunai = "Transfer".into();
    i.kartu = "Bank A".into();
    trans::penjualan(&mut c, &mgr(), &i).unwrap();
    assert_eq!(teks(&c, "SELECT group_concat(carabayar, '|') FROM (SELECT carabayar FROM transaksi ORDER BY notrans)"), "Tunai|Non Tunai");
    assert_eq!(teks(&c, "SELECT group_concat(keterangan, '|') FROM (SELECT keterangan FROM keuangan ORDER BY idkas)"), "Penerimaan Penjualan|Penerimaan Penjualan via Transfer Bank A");
    assert_eq!(angka(&c, "SELECT SUM(masuk) FROM keuangan"), 16500.0, "uang tunai dan transfernya masuk kas");
}

#[test]
fn diskon_persen_dibulatkan_ke_rupiah() {
    let (mut c, _d) = setup();
    let mut i = input(vec![item("PCS", 1.0, 1.0, 1550.0)], 2000.0);
    i.diskonpersen = 2.5; // 38,75
    let r = trans::penjualan(&mut c, &mgr(), &i).unwrap();
    assert_eq!((r["total"].as_f64(), angka(&c, "SELECT diskonnilai FROM transaksi")), (Some(1511.0), 39.0));
}

#[test]
fn pembelian_tunai_menyimpan_uang_dan_kembalinya() {
    let (mut c, _d) = setup();
    trans::pembelian(&mut c, &mgr(), &input(vec![item("PCS", 1.0, 9.0, 1000.0)], 10000.0)).unwrap();
    assert_eq!((angka(&c, "SELECT jmlbayar FROM transaksi"), angka(&c, "SELECT sisa FROM transaksi")), (10000.0, 1000.0));
    assert_eq!(angka(&c, "SELECT keluar FROM keuangan"), 9000.0, "yang keluar dari kas tetap sebesar belanjanya");
}

/// Layar mengirim `hargajual` hanya untuk baris yang harga jualnya diketik di nota.
#[test]
fn harga_jual_mengikuti_margin_kalau_tidak_diketik() {
    let (mut c, _d) = setup();
    c.execute("UPDATE tseting SET updateharga = 3", []).unwrap();
    let mut i = input(vec![item("PCS", 1.0, 5.0, 1200.0)], 6000.0);
    i.update_hrgbeli = true;
    trans::pembelian(&mut c, &mgr(), &i).unwrap();
    assert_eq!((angka(&c, "SELECT hrgbeli FROM mdbarang"), angka(&c, "SELECT hrgjual FROM mdbarang")), (1200.0, 1800.0), "margin 50% dari harga beli baru");
    i.hargajual = vec![HargaJual { kodebarang: "A1".into(), hrgjual: 1900.0 }];
    trans::pembelian(&mut c, &mgr(), &i).unwrap();
    assert_eq!(angka(&c, "SELECT hrgjual FROM mdbarang"), 1900.0, "yang diketik di nota menang");
}

#[test]
fn barcode_kembar_memilih_barang_yang_terakhir_terjual() {
    let (mut c, _d) = setup();
    c.execute_batch(
        "UPDATE mdbarang SET barcode = '899123';
         INSERT INTO mdbarang (kodebarang,namabarang,barcode,jenis,kodesatuan,hrgbeli,hrgjual,stokawal,stokakhir) VALUES ('A2','Kopi Baru','899123','Barang','PCS',1000,1600,50,50);
         INSERT INTO mdbarang (kodebarang,namabarang,barcode,jenis,kodesatuan,hrgbeli,hrgjual,stokawal,stokakhir,aktif) VALUES ('A3','Kopi Mati','899123','Barang','PCS',1000,1600,50,50,0);",
    ).unwrap();
    let kena = |c: &Connection| trans::cari_satu_kasir(c, "899123").unwrap().unwrap()["kodebarang"].as_str().unwrap().to_string();
    assert_eq!(kena(&c), "A1", "belum ada yang terjual: yang didaftarkan lebih dulu");
    let mut baru = item("PCS", 1.0, 1.0, 1600.0);
    baru.kodebarang = "A2".into();
    trans::penjualan(&mut c, &mgr(), &input(vec![baru], 1600.0)).unwrap();
    assert_eq!(kena(&c), "A2");
}

#[test]
fn kemasan_bisa_diretur_sebagian_per_pcs() {
    let (mut c, _d) = setup();
    let asal = nomor(&trans::penjualan(&mut c, &mgr(), &input(vec![item("BND10", 10.0, 2.0, 13333.0)], 30000.0)).unwrap());
    let s = retur_sumber(&c, &asal, "TJ").unwrap();
    assert_eq!((s["detail"][0]["isi"].as_f64(), s["faktor"].as_f64()), (Some(10.0), Some(1.0)));

    // 3 PCS dari satu BND10: uang kembali 3 x 1.333,30.
    let r = retur_transaksi(&mut c, &mgr(), &retur(&asal, 3.0, true), false).unwrap();
    assert_eq!(r["total"], 3999.9);
    let (satuan, jml, jmljual): (String, f64, f64) =
        c.query_row("SELECT satuanjual, jml, jmljual FROM transaksidetil WHERE kode = 'RJ'", [], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap();
    assert_eq!((satuan.as_str(), jml, jmljual), ("PCS", 3.0, 3.0));
    assert_eq!(angka(&c, "SELECT stokakhir FROM mdbarang"), 83.0);
    assert!((angka(&c, "SELECT jmlretur FROM transaksidetil WHERE kode = 'TJ'") - 0.3).abs() < 1e-9, "nota asal mencatat dalam satuan yang dijual");

    // 10 PCS utuh dicatat sebagai satu kemasan, jadi uangnya persis harga kemasannya.
    let r = retur_transaksi(&mut c, &mgr(), &retur(&asal, 10.0, true), false).unwrap();
    assert_eq!(r["total"], 13333.0);

    let lebih = retur_transaksi(&mut c, &mgr(), &retur(&asal, 8.0, true), false).unwrap_err();
    assert!(lebih.contains("(7 PCS)"), "{lebih}");
    retur_transaksi(&mut c, &mgr(), &retur(&asal, 7.0, true), false).unwrap();
    assert_eq!(angka(&c, "SELECT stokakhir FROM mdbarang"), 100.0);
    assert!(retur_transaksi(&mut c, &mgr(), &retur(&asal, 1.0, true), false).is_err(), "semuanya sudah kembali");
}

#[test]
fn retur_menampilkan_bagian_diskon_nota() {
    let (mut c, _d) = setup();
    let mut i = input(vec![item("PCS", 1.0, 10.0, 1500.0)], 15000.0);
    i.diskonnilai = 1500.0;
    let asal = nomor(&trans::penjualan(&mut c, &mgr(), &i).unwrap());
    let faktor = retur_sumber(&c, &asal, "TJ").unwrap()["faktor"].as_f64().unwrap();
    let r = retur_transaksi(&mut c, &mgr(), &retur(&asal, 2.0, false), false).unwrap();
    assert_eq!((r["total"].as_f64().unwrap(), 2.0 * 1500.0 * faktor), (2700.0, 2700.0));
}

#[test]
fn melihat_struk_dulu_tidak_menyimpan_apa_pun() {
    let (mut c, _d) = setup();
    let i = input(vec![item("PCS", 1.0, 2.0, 1500.0)], 5000.0);
    let p = trans::pratinjau(&mut c, &mgr(), &i).unwrap();
    assert_eq!((p["header"]["totaltrans"].as_f64(), p["kembali"].as_f64(), p["detail"].as_array().unwrap().len()), (Some(3000.0), Some(2000.0), 1));
    assert_eq!(angka(&c, "SELECT (SELECT COUNT(*) FROM transaksi) + (SELECT COUNT(*) FROM transaksidetil) + (SELECT COUNT(*) FROM keuangan)"), 0.0);
    assert_eq!(angka(&c, "SELECT stokakhir FROM mdbarang"), 100.0);
    let r = trans::penjualan(&mut c, &mgr(), &i).unwrap();
    assert_eq!(r["notrans"], p["header"]["notrans"], "nomornya belum terpakai");
    assert!(trans::pratinjau(&mut c, &mgr(), &input(vec![item("PCS", 1.0, 2.0, 1500.0)], 100.0)).is_err(), "uang kurang ditolak sebelum struknya tampil");
}

#[test]
fn uang_muka_order_disimpan_terpisah_dari_tunai() {
    let (mut c, _d) = setup();
    let mut i = input(vec![item("PCS", 1.0, 10.0, 1500.0)], 15000.0);
    i.uangmuka = 5000.0;
    let no = nomor(&trans::penjualan(&mut c, &mgr(), &i).unwrap());
    let h = &trans::isi_nota(&c, &no).unwrap()["header"];
    assert_eq!((h["jmlbayar"].as_f64(), h["bayarlain2"].as_f64(), h["sisa"].as_f64()), (Some(10000.0), Some(5000.0), Some(0.0)));
    assert_eq!(angka(&c, "SELECT masuk FROM keuangan"), 15000.0, "keduanya masuk kas saat order diambil");
    let f = crate::report::LapFilter { dari: "2000-01-01".into(), sampai: "2099-12-31".into(), ..Default::default() };
    assert_eq!(crate::report::lap_query(&c, "jual_detil", &f).unwrap()[0]["bayarlain2"], 5000.0, "laporan menyebut uang mukanya");
}
