//! Uji Sistem: login bawaan, nama user tanpa membedakan huruf besar/kecil, satu akun per karyawan, impor update barang dan stok.

use crate::auth::{hash, masih_akun_awal, masuk, masuk_bawaan, simpan_user, verifikasi_pengelola, Session, User};
use crate::jaringan::golongan::{golongan, Golongan};
use crate::{db, impor};
use rusqlite::Connection;
use serde_json::{json, Map, Value};

fn setup() -> (Connection, std::path::PathBuf) {
    use std::sync::atomic::{AtomicU32, Ordering};
    static N: AtomicU32 = AtomicU32::new(0);
    let dir = std::env::temp_dir().join(format!("tokopro-sistem-{}-{}", std::process::id(), N.fetch_add(1, Ordering::SeqCst)));
    std::fs::create_dir_all(&dir).unwrap();
    let c = db::open(&dir.join("t.db")).unwrap();
    (c, dir)
}

fn pemilik() -> User {
    User { iduser: "bos".into(), kodekaryawan: "-".into(), namakaryawan: "Bos".into(), level: "Manager".into(), must_change: false }
}

fn map(v: Value) -> Map<String, Value> {
    v.as_object().unwrap().clone()
}

fn n(c: &Connection, sql: &str) -> f64 {
    c.query_row(sql, [], |r| r.get(0)).unwrap()
}

#[test]
fn login_bawaan_mengikuti_pengaturan_aktiflogin() {
    let (c, d) = setup();
    let s = Session::default();
    c.execute("UPDATE tseting SET aktiflogin = 1", []).unwrap();
    assert!(masuk_bawaan(&c, &s).unwrap().is_none());
    assert!(s.user().is_err());
    c.execute("UPDATE tseting SET aktiflogin = 0", []).unwrap();
    let u = masuk_bawaan(&c, &s).unwrap().unwrap();
    assert_eq!(u.iduser, "Administrator");
    assert_eq!(s.user().unwrap().level, "Manager");
    let _ = std::fs::remove_dir_all(d);
}

/// Layar masuk menyebut akun `admin` hanya selama cara itu memang berlaku, yaitu di toko baru yang kata sandinya belum dibuat.
#[test]
fn petunjuk_masuk_pertama_hanya_di_toko_baru() {
    let (c, d) = setup();
    assert!(masih_akun_awal(&c).unwrap());
    let u = masuk(&c, "admin", "admin").unwrap();
    assert!(u.must_change && u.level == "Manager", "petunjuknya harus benar-benar bisa dipakai masuk");

    // Kata sandi sudah dibuat.
    c.execute("UPDATE mduser SET pswduser = ?1", [hash("rahasia").unwrap()]).unwrap();
    assert!(!masih_akun_awal(&c).unwrap());

    // Pindahan dari Toko Pro lama: semua akunnya belum punya kata sandi, dan pemiliknya sudah punya nama user sendiri.
    c.execute_batch("UPDATE mduser SET pswduser = NULL; INSERT INTO mduser (iduser, kodekaryawan, \"level\", aktif) VALUES ('BOS', '-', 'Manager', 1)").unwrap();
    assert!(!masih_akun_awal(&c).unwrap());
    c.execute_batch("DELETE FROM mduser WHERE iduser = 'admin'").unwrap();
    assert!(!masih_akun_awal(&c).unwrap());

    // Komputer lain di jaringan tidak bisa menanyakannya.
    assert!(matches!(golongan("akun_awal"), Some(Golongan::KhususPusat)));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn nama_user_tanpa_beda_huruf_dan_satu_akun_per_karyawan() {
    let (c, d) = setup();
    c.execute_batch("INSERT INTO mdkaryawan (kodekaryawan,namakaryawan) VALUES ('E1','Ani'),('E2','Budi')").unwrap();
    simpan_user(&c, &pemilik(), &map(json!({"iduser":"Ani","level":"Admin","kodekaryawan":"E1","password":"abc"})), true).unwrap();
    assert_eq!(verifikasi_pengelola(&c, "ANI", "abc").unwrap().iduser, "Ani");
    assert_eq!(verifikasi_pengelola(&c, "ani", "abc").unwrap().iduser, "Ani");
    assert!(verifikasi_pengelola(&c, "ani", "salah").is_err());
    assert!(simpan_user(&c, &pemilik(), &map(json!({"iduser":"ANI","level":"Kasir"})), true).unwrap_err().contains("sudah dipakai"));

    // Akun baru untuk karyawan yang sama menggantikan akun lama (beserta hak aksesnya).
    c.execute("INSERT INTO mdusermenu (iduser,idmenu,akses) VALUES ('Ani','1',1)", []).unwrap();
    simpan_user(&c, &pemilik(), &map(json!({"iduser":"ani2","level":"Kasir","kodekaryawan":"E1"})), true).unwrap();
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mduser WHERE kodekaryawan='E1'"), 1.0);
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mduser WHERE iduser='Ani'"), 0.0);
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mdusermenu WHERE iduser='Ani'"), 0.0);

    // Pengguna tanpa karyawan boleh banyak, dan akun yang sedang dipakai tidak diganti diam-diam.
    simpan_user(&c, &pemilik(), &map(json!({"iduser":"t1","level":"Kasir"})), true).unwrap();
    simpan_user(&c, &pemilik(), &map(json!({"iduser":"t2","level":"Kasir"})), true).unwrap();
    let ani2 = User { iduser: "ani2".into(), level: "Admin".into(), ..pemilik() };
    assert!(simpan_user(&c, &ani2, &map(json!({"iduser":"x","level":"Kasir","kodekaryawan":"E1"})), true).is_err());
    assert_eq!(n(&c, "SELECT COUNT(*) FROM mduser WHERE iduser='ani2'"), 1.0);
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn impor_update_data_dan_stok_barang() {
    let (mut c, d) = setup();
    c.execute_batch(
        "INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan,hrgbeli,hrgjual,stokawal,stokakhir) VALUES ('A1','Sabun','Barang','PCS',5000,6000,10,10);
         INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan) VALUES ('J1','Ongkir','Jasa','KALI');",
    )
    .unwrap();
    let folder = d.join("backup");

    let f = d.join("upd.csv");
    std::fs::write(&f, "kodebarang,namabarang,rak,hrglevel1\na1,Sabun Mandi,R1,5500\n").unwrap();
    let r = impor::impor(&mut c, "updatebarang", f.to_str().unwrap(), false, &folder).unwrap();
    assert_eq!(r["jumlah"], 1);
    let nama: String = c.query_row("SELECT namabarang FROM mdbarang WHERE kodebarang='A1'", [], |r| r.get(0)).unwrap();
    assert_eq!(nama, "Sabun Mandi");
    assert_eq!(n(&c, "SELECT hrglevel1 FROM mdbarang WHERE kodebarang='A1'"), 5500.0);
    assert_eq!(n(&c, "SELECT hrgjual FROM mdbarang WHERE kodebarang='A1'"), 6000.0, "kolom yang tidak ada di file tidak berubah");

    let g = d.join("salah.csv");
    std::fs::write(&g, "kodebarang,namabarang\nA1,Baru\nZ9,Tidak ada\n").unwrap();
    let err = impor::impor(&mut c, "updatebarang", g.to_str().unwrap(), false, &folder).unwrap_err();
    assert!(err.contains("Mohon dikoreksi baris no. 3"), "{err}");

    // Update stok: dicatat sebagai stok opname OP dengan catatan dari impor.
    let s = d.join("stok.csv");
    std::fs::write(&s, "kodebarang,stok\na1,25\n").unwrap();
    let r = impor::impor_dengan(&mut c, Some(&pemilik()), "stokbarang", s.to_str().unwrap(), false, &folder).unwrap();
    assert_eq!(r["jumlah"], 1);
    assert_eq!(n(&c, "SELECT stokakhir FROM mdbarang WHERE kodebarang='A1'"), 25.0);
    let cat: String = c.query_row("SELECT catatan FROM transaksi WHERE kode='OP'", [], |r| r.get(0)).unwrap();
    assert_eq!(cat, "Opname From Import Excel");
    let j = d.join("jasa.csv");
    std::fs::write(&j, "kodebarang,stok\nJ1,5\n").unwrap();
    assert!(impor::impor_dengan(&mut c, Some(&pemilik()), "stokbarang", j.to_str().unwrap(), false, &folder).unwrap_err().contains("Mohon dikoreksi baris no. 2"));
    assert!(impor::impor(&mut c, "stokbarang", s.to_str().unwrap(), false, &folder).is_err(), "tanpa user tidak bisa mencatat opname");
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn login_akun_senama_beda_huruf() {
    use crate::auth::{hash, masuk};
    let (c, d) = setup();
    let ins = |id: &str, sandi: &str, level: &str, aktif: i64| {
        c.execute(
            "INSERT INTO mduser (iduser, pswduser, kodekaryawan, \"level\", aktif) VALUES (?1, ?2, '-', ?3, ?4)",
            rusqlite::params![id, hash(sandi).unwrap(), level, aktif],
        )
        .unwrap();
    };
    ins("ADMIN", "sandiBesar", "Manager", 1);
    ins("Admin", "sandiKecil", "Admin", 1);
    // Ketik huruf kecil semua: masuk ke akun yang passwordnya cocok.
    assert_eq!(masuk(&c, "admin", "sandiBesar").unwrap().iduser, "ADMIN");
    assert_eq!(masuk(&c, "admin", "sandiKecil").unwrap().iduser, "Admin");
    // Huruf persis sama didahulukan; password akun lain tetap diterima lewat ketikan itu.
    assert_eq!(masuk(&c, "Admin", "sandiKecil").unwrap().iduser, "Admin");
    assert_eq!(masuk(&c, "ADMIN", "sandiBesar").unwrap().iduser, "ADMIN");
    let salah = masuk(&c, "admin", "ngawur").err().unwrap();
    assert!(salah.contains("password salah"), "{salah}");
    assert_eq!(verifikasi_pengelola(&c, "admin", "sandiKecil").unwrap().iduser, "Admin");
    assert_eq!(verifikasi_pengelola(&c, "admin", "sandiBesar").unwrap().iduser, "ADMIN");
    assert!(verifikasi_pengelola(&c, "admin", "ngawur").is_err());

    // Akun nonaktif dilewati; pesan "dinonaktifkan" hanya bila semua akun yang cocok nonaktif.
    c.execute("UPDATE mduser SET aktif = 0 WHERE iduser = 'ADMIN'", []).unwrap();
    assert!(masuk(&c, "admin", "sandiBesar").err().unwrap().contains("dinonaktifkan"));
    assert!(masuk(&c, "admin", "ngawur").err().unwrap().contains("password salah"));
    assert_eq!(masuk(&c, "admin", "sandiKecil").unwrap().iduser, "Admin");
    assert!(verifikasi_pengelola(&c, "admin", "sandiBesar").is_err());
    c.execute("UPDATE mduser SET aktif = 0", []).unwrap();
    assert!(masuk(&c, "admin", "sandiKecil").err().unwrap().contains("dinonaktifkan"));
    assert!(verifikasi_pengelola(&c, "admin", "sandiKecil").is_err());
    let _ = std::fs::remove_dir_all(d);
}

fn tambah_akun(c: &Connection, id: &str, sandi: Option<&str>, level: &str, aktif: i64) {
    use crate::auth::hash;
    let h = sandi.map(|s| hash(s).unwrap());
    c.execute(
        "INSERT INTO mduser (iduser, pswduser, kodekaryawan, \"level\", aktif) VALUES (?1, ?2, '-', ?3, ?4)",
        rusqlite::params![id, h, level, aktif],
    )
    .unwrap();
}

#[test]
fn password_sementara_tidak_menangkap_login_akun_senama() {
    use crate::auth::masuk;
    let (c, d) = setup();
    c.execute("DELETE FROM mduser", []).unwrap(); // buang akun bawaan 'admin'
    tambah_akun(&c, "ADMIN", None, "Manager", 1);
    tambah_akun(&c, "Admin", Some("rahasia"), "Admin", 1);
    // Nama beda huruf dengan akun kosong: password sementara tidak diterima, akun ber-password yang menang.
    assert_eq!(masuk(&c, "admin", "rahasia").unwrap().iduser, "Admin");
    assert_eq!(masuk(&c, "Admin", "rahasia").unwrap().iduser, "Admin");
    assert!(masuk(&c, "Admin", "admin").err().unwrap().contains("password salah"));
    assert!(masuk(&c, "admin", "admin").err().unwrap().contains("password salah"));
    // Hurufnya persis sama dengan akun kosong: password sementara diterima.
    let u = masuk(&c, "ADMIN", "admin").unwrap();
    assert_eq!((u.iduser.as_str(), u.must_change), ("ADMIN", true));
    // Pengelola: sama, password sementara tidak menangkap lewat nama beda huruf.
    assert!(verifikasi_pengelola(&c, "Admin", "admin").is_err());
    assert_eq!(verifikasi_pengelola(&c, "admin", "rahasia").unwrap().iduser, "Admin");
    // Password kosong ("") diperlakukan sama dengan NULL.
    c.execute("UPDATE mduser SET pswduser = '' WHERE iduser = 'ADMIN'", []).unwrap();
    assert!(masuk(&c, "aDMIN", "admin").is_err());
    assert_eq!(masuk(&c, "ADMIN", "admin").unwrap().iduser, "ADMIN");
    // Satu-satunya akun bernama itu: ketik huruf apa pun tetap bisa (perilaku lama).
    c.execute("DELETE FROM mduser WHERE iduser = 'Admin'", []).unwrap();
    assert_eq!(masuk(&c, "admin", "admin").unwrap().iduser, "ADMIN");
    assert_eq!(masuk(&c, "Admin", "admin").unwrap().iduser, "ADMIN");
    // Dua akun kosong: hanya yang hurufnya persis sama.
    tambah_akun(&c, "Admin", None, "Admin", 1);
    assert_eq!(masuk(&c, "Admin", "admin").unwrap().iduser, "Admin");
    assert_eq!(masuk(&c, "ADMIN", "admin").unwrap().iduser, "ADMIN");
    assert!(masuk(&c, "admin", "admin").is_err());
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn pesan_dinonaktifkan_hanya_bila_password_cocok() {
    use crate::auth::masuk;
    let (c, d) = setup();
    c.execute("DELETE FROM mduser", []).unwrap(); // buang akun bawaan 'admin'
    tambah_akun(&c, "ADMIN", Some("sandiBesar"), "Manager", 0);
    tambah_akun(&c, "Admin", Some("sandiKecil"), "Admin", 1);
    assert!(masuk(&c, "ADMIN", "sandiBesar").err().unwrap().contains("dinonaktifkan"));
    assert!(masuk(&c, "admin", "sandiBesar").err().unwrap().contains("dinonaktifkan"));
    // Password tidak cocok dengan akun mana pun: pesan biasa, nama tidak bocor.
    assert!(masuk(&c, "ADMIN", "ngawur").err().unwrap().contains("password salah"));
    assert!(masuk(&c, "ADMIN", "sandiKecil").is_ok(), "password akun aktif senama tetap diterima");
    // Akun nonaktif tunggal.
    tambah_akun(&c, "budi", Some("pb"), "Kasir", 0);
    assert!(masuk(&c, "budi", "pb").err().unwrap().contains("dinonaktifkan"));
    assert!(masuk(&c, "budi", "salah").err().unwrap().contains("password salah"));
    assert!(masuk(&c, "tidakada", "x").err().unwrap().contains("password salah"));
    // Nonaktif tanpa password: pesan dinonaktifkan hanya dengan password sementara dan nama yang sah.
    tambah_akun(&c, "siti", None, "Kasir", 0);
    assert!(masuk(&c, "siti", "admin").err().unwrap().contains("dinonaktifkan"));
    assert!(masuk(&c, "siti", "lain").err().unwrap().contains("password salah"));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn verifikasi_pengelola_pilih_akun_yang_levelnya_memenuhi() {
    let (c, d) = setup();
    c.execute("DELETE FROM mduser", []).unwrap(); // buang akun bawaan 'admin'
    tambah_akun(&c, "ADMIN", Some("sama"), "Kasir", 1);
    tambah_akun(&c, "Admin", Some("sama"), "Admin", 1);
    assert_eq!(verifikasi_pengelola(&c, "admin", "sama").unwrap().iduser, "Admin");
    assert_eq!(verifikasi_pengelola(&c, "ADMIN", "sama").unwrap().iduser, "Admin");
    // Akun pengelola nonaktif tidak dihitung.
    c.execute("UPDATE mduser SET aktif = 0 WHERE iduser = 'Admin'", []).unwrap();
    let m = verifikasi_pengelola(&c, "admin", "sama").unwrap_err();
    assert!(m.contains("berlevel Kasir"), "{m}");
    // Semua akun yang cocok berlevel Kasir.
    c.execute("UPDATE mduser SET aktif = 1, \"level\" = 'Lainnya' WHERE iduser = 'Admin'", []).unwrap();
    assert!(verifikasi_pengelola(&c, "admin", "sama").unwrap_err().contains("berlevel Kasir"));
    // Password tidak cocok: pesan salah biasa.
    assert!(verifikasi_pengelola(&c, "admin", "x").unwrap_err().contains("kata sandi salah"));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn update_barang_mengubah_harga_dan_melewati_sel_kosong() {
    let (mut c, d) = setup();
    c.execute_batch(
        "INSERT INTO mdbarang (kodebarang,namabarang,barcode,jenis,kodesatuan,rak,hrgbeli,hrgjual,marginpersen,marginnilai,stokmin,stokmax,stokakhir,aktif,hrglevel1,hrglevel2) VALUES
         ('A1','Teh','111','Barang','PCS','R1',3200,4000,25,800,3,30,10,1,3800,0),
         ('A2','Kopi','222','Barang','PCS','R2',5000,6000,20,1000,2,20,5,1,4500,0);",
    )
    .unwrap();
    let folder = d.join("backup");
    let mut impor = |isi: &str| {
        let f = d.join("harga.csv");
        std::fs::write(&f, isi).unwrap();
        impor::impor(&mut c, "updatebarang", f.to_str().unwrap(), false, &folder)
    };
    // Judul seperti hasil Export. STOKAWAL tidak dipakai di sini; baris kedua hampir kosong.
    let r = impor("KODE;NAMA;BARCODE;RAK;HRGBELI;HRGJUAL;STOKAWAL;STOKMIN;STOKMAX;AKTIF\na1;;;;3300;4500;99;4;;0\nA2;Kopi Hitam;;;;;;;;\n").unwrap();
    assert_eq!(r["jumlah"], 2);
    // Satu harga saja: margin ikut dihitung, harga lainnya tetap. Harga Level 1 yang sejak dulu di bawah harga beli tidak menghentikan impor.
    impor("KODE;HRGJUAL;HRG LEVEL1\nA2;6250;4500\n").unwrap();
    // Harga level baru yang di bawah harga beli ditolak, dan tidak ada yang tersimpan.
    let err = impor("KODE;NAMA;HRG LEVEL2\nA1;Salah;3000\n").unwrap_err();
    assert!(err.contains("harga level 2 lebih rendah dari harga beli"), "{err}");
    assert!(impor("KODE;AKTIF\nA1;mungkin\n").is_err());

    let baris = |c: &rusqlite::Connection, kode: &str| -> (String, String, String, Vec<f64>) {
        c.query_row(
            "SELECT namabarang, barcode, rak, hrgbeli, hrgjual, marginpersen, marginnilai, stokmin, stokmax, stokakhir, aktif, hrglevel1 FROM mdbarang WHERE kodebarang = ?1",
            [kode],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, (3..12).map(|i| r.get::<_, f64>(i).unwrap()).collect())),
        )
        .unwrap()
    };
    assert_eq!(baris(&c, "A1"), ("Teh".into(), "111".into(), "R1".into(), vec![3300.0, 4500.0, 36.36, 1200.0, 4.0, 30.0, 10.0, 0.0, 3800.0]));
    assert_eq!(baris(&c, "A2"), ("Kopi Hitam".into(), "222".into(), "R2".into(), vec![5000.0, 6250.0, 25.0, 1250.0, 2.0, 20.0, 5.0, 1.0, 4500.0]));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn impor_file_seperti_template_toko_pro_lama() {
    let (mut c, d) = setup();
    let folder = d.join("backup");
    // Satu file dengan beberapa lembar dan judul seperti `Template Data.xls`.
    let f = d.join("template.xlsx");
    let mut wb = rust_xlsxwriter::Workbook::new();
    let mut lembar = |nama: &str, baris: &[&[&str]]| {
        let ws = wb.add_worksheet();
        ws.set_name(nama).unwrap();
        for (r, b) in baris.iter().enumerate() {
            for (k, v) in b.iter().enumerate() {
                match v.parse::<f64>() {
                    Ok(x) if !v.starts_with('0') => ws.write(r as u32, k as u16, x).unwrap(),
                    _ => ws.write(r as u32, k as u16, *v).unwrap(),
                };
            }
        }
    };
    lembar("Barang", &[
        &["KODE", "NAMA", "BARCODE", "KELOMPOK", "KATEGORI", "SUPPLIER", "SATUAN", "RAK", "HRGBELI", "HRGJUAL", "STOKAWAL", "STOKMIN", "STOKMAX", "HRG LEVEL1"],
        &["0100100001", "Contoh A", "0899", "01", "001", "S001", "PCS", "RA-01", "3200", "4000", "10", "3", "30", "3800"],
        &["0100100002", "Contoh B", "", "01", "001", "S001", "PCS", "RA-01", "0", "2500", "", "", "", ""],
    ]);
    lembar("Pelanggan", &[&["KODE", "NAMA", "TELP1", "MASA AKTIF", "LEVEL"], &["C9", "Contoh", "081", "21/01/2028", "Level 1"]]);
    wb.save(&f).unwrap();
    let f = f.to_str().unwrap();

    assert_eq!(impor::impor(&mut c, "barang", f, false, &folder).unwrap()["jumlah"], 2);
    let teks = |c: &rusqlite::Connection, sql: &str| c.query_row(sql, [], |r| r.get::<_, String>(0)).unwrap();
    assert_eq!(teks(&c, "SELECT kodekelompok || kodekategori || kodepemasok || kodesatuan || barcode FROM mdbarang WHERE kodebarang='0100100001'"), "01001S001PCS0899");
    assert_eq!(n(&c, "SELECT marginpersen FROM mdbarang WHERE kodebarang='0100100001'"), 25.0, "margin dihitung dari harganya");
    assert_eq!(n(&c, "SELECT marginnilai FROM mdbarang WHERE kodebarang='0100100001'"), 800.0);
    assert_eq!(n(&c, "SELECT stokakhir FROM mdbarang WHERE kodebarang='0100100001'"), 10.0);
    assert_eq!(n(&c, "SELECT aktif FROM mdbarang WHERE kodebarang='0100100002'"), 1.0);
    assert_eq!(impor::impor(&mut c, "pelanggan", f, false, &folder).unwrap()["jumlah"], 1);
    assert_eq!(teks(&c, "SELECT tlp1 || ' ' || masaaktif FROM mdpelanggan WHERE kodepelanggan='C9'"), "081 2028-01-21");
    // Lembar Barang tidak dibaca sebagai supplier.
    assert!(impor::impor(&mut c, "pemasok", f, false, &folder).unwrap_err().contains("Supplier"));
    let _ = std::fs::remove_dir_all(d);
}

#[test]
fn hasil_export_data_barang_bisa_diimpor_lagi() {
    let (mut c, d) = setup();
    let folder = d.join("backup");
    // Susunan Export Data Barang (`KOLOM_EXPORT` di src/pages/Master.tsx), lewat penulis Excel yang sama.
    let judul: Vec<String> = "KODE,NAMA,BARCODE,KELOMPOK,KATEGORI,SUPPLIER,SATUAN,RAK,HRGBELI,HRGJUAL,STOKAWAL,STOKMIN,STOKMAX,HRG LEVEL1,HRG LEVEL2,HRG LEVEL3,HRG LEVEL4,HRG LEVEL5".split(',').map(String::from).collect();
    let angka: Vec<bool> = (0..18).map(|i| i >= 8).collect();
    let baris: Vec<Vec<String>> = vec!["0100100001,Sabun,0899123,01,001,S001,PCS,R1,3200,4000,12;5,3,30,3800,0,0,0,0".split(',').map(|s| s.replace(';', ",")).collect()];
    let f = d.join("export.xlsx");
    std::fs::write(&f, crate::berkas::buat_xlsx("Barang", &judul, &angka, &baris).unwrap()).unwrap();
    let f = f.to_str().unwrap();
    assert_eq!(impor::impor(&mut c, "barang", f, false, &folder).unwrap()["jumlah"], 1);
    assert_eq!(n(&c, "SELECT stokakhir FROM mdbarang WHERE kodebarang='0100100001'"), 12.5);
    c.execute("UPDATE mdbarang SET hrgjual = 1, stokawal = 7, stokakhir = 7", []).unwrap();
    let p = impor::pratinjau("updatebarang", f).unwrap();
    assert_eq!(p["diabaikan"], serde_json::json!(["STOKAWAL"]));
    impor::impor(&mut c, "updatebarang", f, false, &folder).unwrap();
    assert_eq!(n(&c, "SELECT hrgjual FROM mdbarang"), 4000.0);
    assert_eq!(n(&c, "SELECT stokakhir FROM mdbarang"), 7.0, "Update Data Barang tidak menyentuh stok");
    impor::impor_dengan(&mut c, Some(&pemilik()), "stokbarang", f, false, &folder).unwrap();
    assert_eq!(n(&c, "SELECT stokakhir FROM mdbarang"), 12.5);
    let _ = std::fs::remove_dir_all(d);
}
