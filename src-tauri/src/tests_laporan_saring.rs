//! Uji saringan, urutan, potongan promo, dan ekspor Excel laporan (temuan audit 23, 24, 25, 50 sampai 56).

use crate::auth::User;
use crate::berkas::{buat_xlsx_laporan, BarisLaporan};
use crate::db;
use crate::report::{dashboard_query, lap_query, LapFilter};
use crate::trans::{self, TransInput};
use calamine::{Data, Reader};
use rusqlite::Connection;
use serde_json::{json, Value};

fn siapkan() -> (Connection, std::path::PathBuf) {
    use std::sync::atomic::{AtomicU32, Ordering};
    static N: AtomicU32 = AtomicU32::new(0);
    let dir = std::env::temp_dir().join(format!("kasirjet-uji-laporan-{}-{}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&dir).unwrap();
    let c = db::open(&dir.join("t.db")).unwrap();
    // Dua pelanggan dan dua sales bernama sama, kode berhuruf besar.
    c.execute_batch(
        "INSERT INTO mdpelanggan (kodepelanggan,namapelanggan) VALUES ('C2','Bu Rina'),('C1','Bu Rina'),('C3','Agus');
         INSERT INTO mdpemasok (kodepemasok,namapemasok) VALUES ('S1','CV Maju');
         INSERT INTO mdkaryawan (kodekaryawan,namakaryawan) VALUES ('E1','Dewi'),('E2','Andi');
         INSERT INTO mdkelompok (kodekelompok,namakelompok) VALUES ('KA','Sembako');
         INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan,kodekelompok,kodepemasok,hrgbeli,hrgjual,stokawal,stokakhir)
           VALUES ('A1','Sabun','Barang','PCS','KA','S1',8000,10000,100,100);",
    )
    .unwrap();
    (c, dir)
}

fn user() -> User {
    User { iduser: "u".into(), kodekaryawan: "E1".into(), namakaryawan: "Dewi".into(), level: "Manager".into(), must_change: false }
}

/// Satu nota berisi 10 sabun @10.000. `potongan` = potongan promo untuk seluruh baris.
fn jual(c: &mut Connection, pelanggan: &str, kasir: &str, sales: &str, potongan: f64) -> String {
    let isi: TransInput = serde_json::from_value(json!({
        "tgl": "2026-11-22", "kodepelanggan": pelanggan, "kodekasir": kasir, "kodesales": sales, "carabayar": "Tunai", "jmlbayar": 100000,
        "items": [{ "kodebarang": "A1", "namabarang": "Sabun", "kodesatuan": "PCS", "satuanjual": "PCS", "konversi": 1, "jmljual": 10, "harga": 10000, "disknilai": potongan }],
    }))
    .unwrap();
    trans::penjualan(c, &user(), &isi).unwrap()["notrans"].as_str().unwrap().to_string()
}

fn lf() -> LapFilter {
    LapFilter { dari: "2026-11-01".into(), sampai: "2026-12-31".into(), ..Default::default() }
}

fn nomor(r: &[Value]) -> Vec<&str> {
    r.iter().map(|x| x["notrans"].as_str().unwrap()).collect()
}

#[test]
fn penjualan_per_barang_disaring_pelanggan_kasir_sales_dan_supplier() {
    let (mut c, dir) = siapkan();
    let a = jual(&mut c, "C1", "E1", "E2", 0.0);
    let b = jual(&mut c, "C2", "E2", "E1", 0.0);
    let cari = |f: LapFilter| lap_query(&c, "jual_barang", &f).unwrap();
    assert_eq!(nomor(&cari(LapFilter { pelanggan: "C1".into(), ..lf() })), [a.as_str()]);
    assert_eq!(nomor(&cari(LapFilter { kasir: "E2".into(), ..lf() })), [b.as_str()]);
    assert_eq!(nomor(&cari(LapFilter { sales: "E2".into(), ..lf() })), [a.as_str()]);
    // Kode yang diketik dengan huruf kecil tetap cocok.
    assert_eq!(nomor(&cari(LapFilter { pelanggan: "c1".into(), kasir: "e1".into(), sales: "e2".into(), pemasok: "s1".into(), kelompok: "ka".into(), ..lf() })), [a.as_str()]);
    assert_eq!(nomor(&lap_query(&c, "jual_head", &LapFilter { pelanggan: "c2".into(), ..lf() }).unwrap()), [b.as_str()]);
    drop(c);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn stok_opname_disaring_supplier_barangnya() {
    let (c, dir) = siapkan();
    c.execute_batch(
        "INSERT INTO transaksi (tid,notrans,tgltrans,kode,kodekaryawan) VALUES (1,'OP2611-00001','2026-11-10','OP','E1');
         INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,namabarang,kodesatuan,jml,stokasal) VALUES ('OP2611-00001','OP',1,'A1','Sabun','PCS',5,20);",
    )
    .unwrap();
    let cari = |f: LapFilter| lap_query(&c, "opname", &f).unwrap();
    assert_eq!(cari(LapFilter { pemasok: "S1".into(), kasir: "e1".into(), ..lf() }).len(), 1);
    assert!(cari(LapFilter { pemasok: "S9".into(), ..lf() }).is_empty());
    assert!(cari(LapFilter { kasir: "E2".into(), ..lf() }).is_empty());
    drop(c);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn piutang_dan_sales_urut_kode_bukan_nama() {
    let (mut c, dir) = siapkan();
    c.execute_batch(
        "INSERT INTO trkartupiutang (nopiutang,noreftrans,kode,jenis,kodepelanggan,jthtempo,jmlpiutang,jmlterbayar,kekurangan,status) VALUES
           ('PS1','TJ1','PS','Piutang','C3','2026-12-01',1000,0,1000,0),
           ('PS2','TJ2','PS','Piutang','C2','2026-12-01',2000,0,2000,0),
           ('PS3','TJ3','PS','Piutang','C1','2026-12-05',3000,0,3000,0);",
    )
    .unwrap();
    let kode = |f: &LapFilter| -> Vec<String> { lap_query(&c, "piutang", f).unwrap().iter().map(|r| r["kodekontak"].as_str().unwrap().to_string()).collect() };
    // "Agus" (C3) menurut nama paling depan, menurut kode paling belakang.
    assert_eq!(kode(&lf()), ["C1", "C2", "C3"]);
    assert_eq!(kode(&LapFilter { pelanggan: "c3".into(), ..lf() }), ["C3"]);
    jual(&mut c, "", "E1", "E2", 0.0);
    jual(&mut c, "", "E1", "E1", 0.0);
    jual(&mut c, "", "E1", "", 0.0);
    let sales: Vec<String> = lap_query(&c, "jual_sales", &lf()).unwrap().iter().map(|r| r["kodesales"].as_str().unwrap().to_string()).collect();
    assert_eq!(sales, ["", "E1", "E2"]);
    drop(c);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn potongan_promo_dihitung_sekali_di_rincian_dan_laba() {
    let (mut c, dir) = siapkan();
    // 10 sabun @10.000 dengan potongan promo 5.000: dibayar 95.000, modal 80.000, laba 15.000.
    jual(&mut c, "", "E1", "", 5000.0);
    let rinci = &lap_query(&c, "jual_detil", &lf()).unwrap()[0];
    assert_eq!((rinci["totaltrans"].as_f64(), rinci["subtotal"].as_f64(), rinci["keuntungansubtotal"].as_f64()), (Some(95000.0), Some(95000.0), Some(15000.0)));
    assert_eq!(lap_query(&c, "jual_barang", &lf()).unwrap()[0]["subtotal"], 95000.0);
    assert_eq!(lap_query(&c, "jual_head", &lf()).unwrap()[0]["laba"], 15000.0);
    assert_eq!(lap_query(&c, "lr_detil", &lf()).unwrap()[0]["keuntungansubtotal"], 15000.0);
    assert_eq!(lap_query(&c, "lr_head", &lf()).unwrap()[0]["laba"], 15000.0);
    drop(c);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn rata_rata_ringkasan_toko_tepat_30_hari_tanpa_hari_ini() {
    let (c, dir) = siapkan();
    // Satu nota 30.000 per hari, dari 40 hari lalu sampai hari ini.
    c.execute_batch(
        "WITH RECURSIVE h(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM h WHERE n < 40)
         INSERT INTO transaksi (tid,notrans,tgltrans,kode,totaltrans) SELECT n+1, 'TJ-'||n, date('2026-12-24','-'||n||' days'), 'TJ', 30000 FROM h;
         INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,jml,jmljual,hrgjual,hrgterjual,hrgbeli) SELECT notrans,'TJ',1,'A1',1,1,30000,30000,20000 FROM transaksi;",
    )
    .unwrap();
    let d = dashboard_query(&c, "2026-12-24").unwrap();
    assert_eq!((d["rata_jual"].as_f64(), d["rata_laba"].as_f64()), (Some(30000.0), Some(10000.0)));
    assert_eq!(d["hari_jual"], 30000.0);
    drop(c);
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn ekspor_excel_menulis_angka_dan_tanggal_asli() {
    // Bentuknya sama dengan yang dikirim layar (`excelLaporan` di Preview.tsx).
    let baris: Vec<BarisLaporan> = serde_json::from_value(json!([
        { "tebal": true, "sel": ["No", "Tanggal", "Total"] },
        { "tebal": false, "sel": [{ "n": 1, "f": "rp" }, { "tgl": "2026-12-25" }, { "n": 1250000, "f": "rp" }] },
        { "tebal": false, "sel": ["00250", null, { "n": -2.5, "f": "jml" }] },
        { "tebal": true, "sel": [null, { "kanan": "Total :" }, { "n": 1249997.5, "f": "kurung" }] },
    ]))
    .unwrap();
    let isi = buat_xlsx_laporan(&["Toko Uji".into(), "Daftar Penjualan".into()], &[6.0, 14.0, 18.0], &baris).unwrap();
    let mut wb: calamine::Xlsx<_> = calamine::open_workbook_from_rs(std::io::Cursor::new(isi)).unwrap();
    let r = wb.worksheet_range("Laporan").unwrap();
    let sel = |b: u32, k: u32| r.get_value((b, k)).cloned().unwrap_or(Data::Empty);
    assert_eq!(sel(0, 0), Data::String("Toko Uji".into()));
    assert_eq!(sel(4, 2), Data::Float(1250000.0));
    assert!(matches!(sel(4, 1), Data::DateTime(_)), "{:?}", sel(4, 1));
    assert_eq!(sel(5, 0), Data::String("00250".into()), "kode barang tetap teks, nol di depan tidak hilang");
    assert_eq!(sel(5, 2), Data::Float(-2.5));
    assert_eq!(sel(6, 1), Data::String("Total :".into()));
    assert_eq!(sel(6, 2), Data::Float(1249997.5));
}

#[test]
fn hanya_laporan_yang_ditunggu_lebih_lama() {
    use crate::jaringan::klien::waktu_tunggu;
    let detik = |p: &str, baca: bool| waktu_tunggu(p, baca).as_secs();
    assert_eq!((detik("laporan_data", true), detik("dashboard_data", true)), (60, 60));
    assert_eq!((detik("barang_find_kasir", true), detik("master_list", true), detik("save_penjualan", false)), (10, 10, 30));
}
