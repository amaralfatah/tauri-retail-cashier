//! Inventori: stok awal (transaksi SA), data label barcode/price tag, dan katalog barang.

use crate::auth::{Session, User};
use crate::db::{e, round2, rows, Db, Res};
use crate::promo;
use crate::trans::{check_date, next_id, next_number};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use perintah_macro::perintah;

#[derive(Deserialize)]
pub struct StokAwalItem {
    pub kodebarang: String,
    pub stokawal: f64,
}

/// Catat stok awal seperti aslinya (FrmTransStokAwal.SimpanData): header `kode` "SA" dengan `jenis` "Sales Order"
/// (salinan dari form order di aslinya), lalu satu baris detail untuk setiap baris tabel. Tidak ada pemeriksaan level,
/// jasa, nilai minus, atau baris yang nilainya tidak berubah. Trigger `transaksidetil_insert` mengisi `mdbarang.stokawal`
/// dengan jumlah di baris SA lalu menghitung ulang STOKAKHIR = AWAL + MASUK - KELUAR + OPNAME.
pub fn stok_awal(conn: &mut Connection, user: &User, tgl: &str, catatan: &str, items: &[StokAwalItem]) -> Res<Value> {
    if items.is_empty() {
        return Err("Belum ada barang yang diisi. Silakan tambahkan barang dulu.".into());
    }
    check_date(tgl)?;
    let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(e)?;
    let notrans = next_number(&tx, "transaksi", "notrans", "SA", tgl)?;
    tx.execute(
        "INSERT INTO transaksi (tid,notrans,tgltrans,kode,jenis,kodekaryawan,catatan,tahun,bulan,tglupload,jamupload)
         VALUES (?1,?2,?3,'SA','Sales Order',?4,?5,?6,?7,date('now','localtime'),time('now','localtime'))",
        params![next_id(&tx, "transaksi", "tid")?, notrans, tgl, user.kodekaryawan, catatan, &tgl[0..4], &tgl[5..7]],
    )
    .map_err(e)?;
    let mut n = 0;
    let mut total = 0.0;
    for it in items {
        let (nama, satuan, lama, hrgbeli): (String, String, f64, f64) = tx
            .query_row(
                "SELECT COALESCE(namabarang,''), COALESCE(kodesatuan,''), COALESCE(stokawal,0), COALESCE(hrgbeli,0) FROM mdbarang WHERE kodebarang = ?1",
                params![it.kodebarang],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .map_err(|_| format!("Barang {} tidak ditemukan.", it.kodebarang))?;
        n += 1;
        let sub = round2(it.stokawal * hrgbeli);
        total += sub;
        tx.execute(
            "INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,namabarang,kodesatuan,jml,hrgbeli,satuanjual,jmljual,konversi,stokasal,subtotal)
             VALUES (?1,'SA',?2,?3,?4,?5,?6,?7,?5,?6,1,?8,?9)",
            params![notrans, n, it.kodebarang, nama, satuan, it.stokawal, hrgbeli, lama, sub],
        )
        .map_err(e)?;
    }
    tx.execute("UPDATE transaksi SET jmltrans=?1, totaltrans=?1 WHERE notrans=?2", params![round2(total), notrans]).map_err(e)?;
    tx.commit().map_err(e)?;
    Ok(json!({ "notrans": notrans, "jumlah": n }))
}

/// Kasir yang dipilih lewat tombol Cari Kasir menjadi pencatat di header (kodekaryawan); kosong berarti user yang masuk.
fn dengan_kasir(user: &User, kodekasir: Option<String>) -> User {
    let mut u = user.clone();
    if let Some(k) = kodekasir.map(|k| k.trim().to_string()).filter(|k| !k.is_empty()) { u.kodekaryawan = k; }
    u
}

#[perintah]
pub fn save_stok_awal(db: &Db, session: &Session, tgl: String, catatan: String, items: Vec<StokAwalItem>, kodekasir: Option<String>) -> Res<Value> {
    let user = session.user()?;
    let mut conn = db.lock()?;
    crate::auth::require_menu(&conn, &user, "mnInvStokAwal")?;
    stok_awal(&mut conn, &dengan_kasir(&user, kodekasir), &tgl, &catatan, &items)
}

#[derive(Deserialize)]
pub struct OpnameBaris {
    pub kodebarang: String,
    /// Stok Buku seperti yang tampil di tabel saat barang dimasukkan.
    pub stokbuku: f64,
    pub stokfisik: f64,
}

/// Catat stok opname seperti aslinya (FrmTransStokOpname.SimpanData): header `kode` "OP" dengan `jenis` "Stok Opname",
/// detail hanya untuk baris yang Selisih Stok-nya tidak nol (`jml` = selisih, `stokasal` = stok buku). Tidak ada pemeriksaan level,
/// jasa, atau baris ganda. Trigger menambahkan `jml` ke `mdbarang.stokopname` lalu menghitung ulang stok akhir.
pub fn opname(conn: &mut Connection, user: &User, tgl: &str, catatan: &str, items: &[OpnameBaris]) -> Res<Value> {
    check_date(tgl)?;
    let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(e)?;
    let notrans = next_number(&tx, "transaksi", "notrans", "OP", tgl)?;
    tx.execute(
        "INSERT INTO transaksi (tid,notrans,tgltrans,kode,jenis,kodekaryawan,catatan,tahun,bulan,tglupload,jamupload)
         VALUES (?1,?2,?3,'OP','Stok Opname',?4,?5,?6,?7,date('now','localtime'),time('now','localtime'))",
        params![next_id(&tx, "transaksi", "tid")?, notrans, tgl, user.kodekaryawan, catatan, &tgl[0..4], &tgl[5..7]],
    )
    .map_err(e)?;
    let mut n = 0;
    for it in items {
        let selisih = round2(it.stokfisik - it.stokbuku);
        if selisih == 0.0 {
            continue;
        }
        let (nama, satuan, hrgbeli): (String, String, f64) = tx
            .query_row(
                "SELECT COALESCE(namabarang,''), COALESCE(kodesatuan,''), COALESCE(hrgbeli,0) FROM mdbarang WHERE kodebarang = ?1",
                params![it.kodebarang],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .map_err(|_| format!("Barang {} tidak ditemukan.", it.kodebarang))?;
        n += 1;
        tx.execute(
            "INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,namabarang,kodesatuan,jml,hrgbeli,satuanjual,jmljual,konversi,stokasal,subtotal)
             VALUES (?1,'OP',?2,?3,?4,?5,?6,?7,?5,?6,1,?8,?9)",
            params![notrans, n, it.kodebarang, nama, satuan, selisih, hrgbeli, it.stokbuku, round2(selisih * hrgbeli)],
        )
        .map_err(e)?;
    }
    if n == 0 {
        return Err("Semua stok fisik sama dengan stok buku, jadi tidak ada yang perlu disimpan.".into());
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "notrans": notrans, "jumlah": n }))
}

#[perintah]
pub fn save_opname_stok(db: &Db, session: &Session, tgl: String, catatan: String, items: Vec<OpnameBaris>, kodekasir: Option<String>) -> Res<Value> {
    let user = session.user()?;
    let mut conn = db.lock()?;
    crate::auth::require_menu(&conn, &user, "mnInvStokOpname")?;
    opname(&mut conn, &dengan_kasir(&user, kodekasir), &tgl, &catatan, &items)
}

/// Cari satu barang untuk tabel cetak label: kode atau barcode persis, tanpa syarat aktif dan tanpa barcode2 (seperti query aslinya).
pub fn label_find(conn: &Connection, code: &str) -> Res<Option<Value>> {
    let k = code.trim().to_uppercase();
    Ok(rows(
        conn,
        "SELECT kodebarang, COALESCE(barcode,'') AS barcode, COALESCE(namabarang,'') AS namabarang, COALESCE(hrgjual,0) AS hrgjual, COALESCE(stokakhir,0) AS stokakhir
         FROM mdbarang WHERE kodebarang <> '' AND (UPPER(kodebarang) = ?1 OR UPPER(COALESCE(barcode,'')) = ?1) ORDER BY kodebarang LIMIT 1",
        params![k],
    )?
    .into_iter()
    .next())
}

#[perintah]
pub fn label_barang_find(db: &Db, code: String) -> Res<Option<Value>> {
    label_find(&*db.lock()?, &code)
}

/// Data label: harga jual, harga promo, dan keterangan promo yang berlaku pada `tgl`.
pub fn label_data(conn: &Connection, kodes: &[String], tgl: &str) -> Res<Vec<Value>> {
    let mut out = Vec::new();
    for k in kodes {
        let Some(mut b) = rows(conn, "SELECT kodebarang, COALESCE(barcode,'') AS barcode, COALESCE(namabarang,'') AS namabarang, COALESCE(hrgjual,0) AS hrgjual FROM mdbarang WHERE kodebarang = ?1", params![k])?
            .into_iter()
            .next()
        else {
            continue;
        };
        let (harga, ket) = promo::label_promo(conn, k, tgl)?;
        b["hrgpromo"] = json!(harga);
        b["ketpromo"] = json!(ket);
        out.push(b);
    }
    Ok(out)
}

#[perintah]
pub fn barang_label(db: &Db, kodes: Vec<String>, tgl: String) -> Res<Vec<Value>> {
    label_data(&*db.lock()?, &kodes, &tgl)
}

/// Daftar untuk Katalog Barang, dengan nama kelompok, kategori, dan pemasok. Seperti aslinya: semua barang termasuk
/// yang nonaktif, urut kode, tanpa batas jumlah baris.
pub fn katalog(conn: &Connection, search: &str) -> Res<Vec<Value>> {
    let s = format!("%{}%", search.trim().to_uppercase());
    rows(
        conn,
        "SELECT b.kodebarang, b.barcode, b.namabarang, b.jenis, b.kodekelompok, k.namakelompok, b.kodekategori, t.namakategori,
                b.kodepemasok, p.namapemasok, b.kodesatuan, b.hrgjual, b.stokakhir, b.rak, b.aktif
         FROM mdbarang b
         LEFT JOIN mdkelompok k ON k.kodekelompok = b.kodekelompok
         LEFT JOIN mdkategori t ON t.kodekategori = b.kodekategori
         LEFT JOIN mdpemasok p ON p.kodepemasok = b.kodepemasok
         WHERE b.kodebarang <> ''
           AND (UPPER(b.kodebarang) LIKE ?1 OR UPPER(COALESCE(b.barcode,'')) LIKE ?1 OR UPPER(COALESCE(b.namabarang,'')) LIKE ?1)
         ORDER BY b.kodebarang",
        params![s],
    )
}

#[perintah]
pub fn katalog_barang(db: &Db, search: Option<String>) -> Res<Vec<Value>> {
    katalog(&*db.lock()?, &search.unwrap_or_default())
}

/* ---------------- Riwayat stok ---------------- */

/// Jenis transaksi yang mengubah stok, dengan aturan yang sama seperti trigger `transaksidetil_insert`
/// dan `alat::hitung_ulang_stok`. SO dan PO (order) tidak mengubah stok, jadi tidak ikut.
fn nama_jenis_stok(kode: &str) -> &'static str {
    match kode {
        "TJ" => "Penjualan",
        "TB" => "Pembelian",
        "RJ" => "Retur Penjualan",
        "RB" => "Retur Pembelian",
        "OP" => "Stok Opname",
        "SA" => "Stok Awal",
        _ => "",
    }
}

/// (masuk, keluar) satu baris transaksi. OP berisi selisih: plus masuk, minus keluar. SA tidak menambah atau mengurangi.
fn mutasi(kode: &str, jml: f64) -> (f64, f64) {
    match kode {
        "TB" | "RJ" => (jml, 0.0),
        "TJ" | "RB" => (0.0, jml),
        "OP" if jml >= 0.0 => (jml, 0.0),
        "OP" => (0.0, -jml),
        _ => (0.0, 0.0),
    }
}

fn cek_tgl_filter(tgl: &str, nama: &str) -> Res<()> {
    if tgl.is_empty() || chrono::NaiveDate::parse_from_str(tgl, "%Y-%m-%d").is_ok() {
        Ok(())
    } else {
        Err(format!("Tanggal {nama} tidak valid. Silakan pilih tanggalnya lagi."))
    }
}

/// Riwayat stok satu barang dari `transaksidetil` (tanpa tabel baru).
///
/// Sisa = `mdbarang.stokawal` + semua mutasi sampai baris itu, jadi baris terakhir sama dengan `stokakhir`
/// (bila `sampai` kosong atau sampai hari ini). Urutannya: baris "Stok awal", lalu baris yang notanya tidak ada
/// (data Toko Pro lama, selalu tampil supaya Sisa tetap cocok), lalu satu baris ringkas untuk mutasi sebelum `dari`,
/// lalu transaksi dalam periode. Baris SA hanya keterangan: trigger mengganti `stokawal`, bukan menambahnya.
/// Total masuk dan keluar menjumlahkan semua baris yang tampil (termasuk ringkasan), jadi stok awal + masuk - keluar
/// = Sisa di baris terakhir. `cocok` = jumlah mutasi sama dengan kolom stok masuk, keluar, opname, dan akhir di `mdbarang`.
pub fn riwayat(conn: &Connection, kodebarang: &str, dari: &str, sampai: &str) -> Res<Value> {
    let (dari, sampai) = (dari.trim(), sampai.trim());
    cek_tgl_filter(dari, "mulai")?;
    cek_tgl_filter(sampai, "akhir")?;
    let barang = rows(
        conn,
        "SELECT kodebarang, COALESCE(namabarang,'') AS namabarang, COALESCE(kodesatuan,'') AS kodesatuan, COALESCE(jenis,'') AS jenis,
                COALESCE(stokawal,0) AS stokawal, COALESCE(stokmasuk,0) AS stokmasuk, COALESCE(stokkeluar,0) AS stokkeluar,
                COALESCE(stokopname,0) AS stokopname, COALESCE(stokakhir,0) AS stokakhir
         FROM mdbarang WHERE kodebarang = ?1",
        params![kodebarang],
    )?
    .into_iter()
    .next()
    .ok_or_else(|| format!("Barang {kodebarang} tidak ditemukan. Mungkin sudah dihapus; klik Muat Ulang di Data Barang."))?;
    let f = |k: &str| barang[k].as_f64().unwrap_or(0.0);
    if barang["jenis"] != "Barang" {
        return Ok(json!({ "barang": barang, "jasa": true, "baris": [], "total": { "masuk": 0.0, "keluar": 0.0 }, "sisa": 0.0, "cocok": true }));
    }

    struct Baris { kode: String, jml: f64, notrans: String, ada: bool, tgl: String, nama: String, catatan: String }
    let semua: Vec<Baris> = {
        let mut st = conn.prepare(
            "SELECT d.kode, COALESCE(d.jml,0), COALESCE(d.notrans,''), t.notrans IS NOT NULL, SUBSTR(COALESCE(t.tgltrans,''),1,10) AS tgl,
                    CASE WHEN d.kode IN ('TJ','RJ') THEN COALESCE(p.namapelanggan, t.kodepelanggan, '')
                         WHEN d.kode IN ('TB','RB') THEN COALESCE(s.namapemasok, t.kodepemasok, '') ELSE '' END,
                    COALESCE(t.catatan,'')
             FROM transaksidetil d
             LEFT JOIN transaksi t ON t.notrans = d.notrans
             LEFT JOIN mdpelanggan p ON p.kodepelanggan = t.kodepelanggan
             LEFT JOIN mdpemasok s ON s.kodepemasok = t.kodepemasok
             WHERE d.kodebarang = ?1 AND d.kode IN ('TJ','RB','TB','RJ','OP','SA')
             ORDER BY (t.notrans IS NULL OR tgl = '') DESC, tgl, d.rowid",
        ).map_err(e)?;
        st.query_map(params![kodebarang], |r| {
            Ok(Baris { kode: r.get(0)?, jml: r.get(1)?, notrans: r.get(2)?, ada: r.get(3)?, tgl: r.get(4)?, nama: r.get(5)?, catatan: r.get(6)? })
        })
        .map_err(e)?
        .collect::<Result<_, _>>()
        .map_err(e)?
    };

    let ada_sa = semua.iter().any(|b| b.kode == "SA");
    let mut sisa = round2(f("stokawal"));
    let mut out = vec![json!({
        "baris": "awal", "tgl": "", "notrans": "", "adanota": false, "kode": "", "jenis": "Stok awal", "nama": "",
        "masuk": 0.0, "keluar": 0.0, "jml": 0.0, "sisa": sisa,
        "ket": if ada_sa { "Angka stok awal saat ini" } else { "" },
    })];
    let (mut tot_masuk, mut tot_keluar) = (0.0, 0.0);
    let (mut semua_masuk, mut semua_keluar, mut semua_opname) = (0.0, 0.0, 0.0);
    // Mutasi sebelum tanggal mulai: (masuk, keluar, sisa). Baris diurutkan menurut tanggal, jadi semuanya
    // berurutan dan ringkasannya ditulis tepat sebelum baris pertama dalam periode.
    let mut sebelum: Option<(f64, f64, f64)> = None;
    let ringkas = |(m, k, s): (f64, f64, f64)| json!({
        "baris": "sebelum", "tgl": dari, "notrans": "", "adanota": false, "kode": "", "jenis": "Sebelum periode", "nama": "",
        "masuk": round2(m), "keluar": round2(k), "jml": 0.0, "sisa": s, "ket": "",
    });
    for b in &semua {
        let (masuk, keluar) = mutasi(&b.kode, b.jml);
        match b.kode.as_str() {
            "TB" | "RJ" => semua_masuk += b.jml,
            "TJ" | "RB" => semua_keluar += b.jml,
            "OP" => semua_opname += b.jml,
            _ => {}
        }
        sisa = round2(sisa + masuk - keluar);
        let bertanggal = b.ada && !b.tgl.is_empty();
        if bertanggal && !sampai.is_empty() && b.tgl.as_str() > sampai {
            continue; // tetap dihitung untuk `cocok`, tetapi tidak tampil
        }
        if bertanggal && !dari.is_empty() && b.tgl.as_str() < dari {
            let s = sebelum.get_or_insert((0.0, 0.0, 0.0));
            *s = (s.0 + masuk, s.1 + keluar, sisa);
            continue;
        }
        if let Some(s) = sebelum.take() {
            (tot_masuk, tot_keluar) = (tot_masuk + s.0, tot_keluar + s.1);
            out.push(ringkas(s));
        }
        tot_masuk += masuk;
        tot_keluar += keluar;
        out.push(json!({
            "baris": if b.ada { "nota" } else { "tanpanota" }, "tgl": if b.ada { b.tgl.as_str() } else { "" },
            "notrans": b.notrans, "adanota": b.ada, "kode": b.kode, "jenis": nama_jenis_stok(&b.kode), "nama": b.nama,
            "masuk": round2(masuk), "keluar": round2(keluar), "jml": round2(b.jml), "sisa": sisa, "ket": b.catatan,
        }));
    }
    if let Some(s) = sebelum.take() {
        (tot_masuk, tot_keluar) = (tot_masuk + s.0, tot_keluar + s.1);
        out.push(ringkas(s));
    }
    let akhir_riwayat = round2(f("stokawal") + semua_masuk - semua_keluar + semua_opname);
    let beda = |a: f64, b: f64| (a - b).abs() > 0.0049;
    let cocok = !(beda(semua_masuk, f("stokmasuk")) || beda(semua_keluar, f("stokkeluar")) || beda(semua_opname, f("stokopname")) || beda(akhir_riwayat, f("stokakhir")));
    let sisa_tampil = out.last().and_then(|b| b["sisa"].as_f64()).unwrap_or(0.0);
    Ok(json!({
        "barang": barang, "jasa": false, "baris": out,
        "total": { "masuk": round2(tot_masuk), "keluar": round2(tot_keluar) }, "sisa": sisa_tampil, "cocok": cocok,
    }))
}

#[perintah]
pub fn riwayat_stok(db: &Db, session: &Session, kodebarang: String, tgl_dari: Option<String>, tgl_sampai: Option<String>) -> Res<Value> {
    let user = session.user()?;
    let conn = db.lock()?;
    crate::auth::require_menu(&conn, &user, "mnMDDataBarang")?;
    riwayat(&conn, &kodebarang, &tgl_dari.unwrap_or_default(), &tgl_sampai.unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn conn() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(include_str!("schema.sql")).unwrap();
        c.execute_batch(
            "INSERT INTO tseting (namausaha, aktifpromo) VALUES ('Toko', 1);
             INSERT INTO mdkelompok VALUES ('K1','Sabun');
             INSERT INTO mdpemasok (kodepemasok,namapemasok) VALUES ('P1','PT Maju');
             INSERT INTO mdbarang (kodebarang,namabarang,barcode,jenis,kodekelompok,kodepemasok,kodesatuan,hrgbeli,hrgjual,stokawal,stokakhir,rak)
               VALUES ('A1','Sabun Mandi','899001','Barang','K1','P1','PCS',5000,6000,100,100,'R1');
             INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan,hrgjual) VALUES ('J1','Ongkos kirim','Jasa','KALI',10000);
             INSERT INTO mdbarang (kodebarang,namabarang,jenis,kodesatuan,aktif) VALUES ('X1','Barang lama','Barang','PCS',0);",
        )
        .unwrap();
        c
    }

    fn user(level: &str) -> User {
        User { iduser: "u".into(), kodekaryawan: "E1".into(), namakaryawan: "Uji".into(), level: level.into(), must_change: false }
    }

    fn si(k: &str, v: f64) -> StokAwalItem {
        StokAwalItem { kodebarang: k.into(), stokawal: v }
    }

    fn angka(c: &Connection, col: &str) -> f64 {
        c.query_row(&format!("SELECT {col} FROM mdbarang WHERE kodebarang='A1'"), [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn stok_awal_menjaga_rumus_stok_akhir() {
        let mut c = conn();
        // sudah ada transaksi: keluar 5, opname +2
        c.execute("UPDATE mdbarang SET stokkeluar = 5, stokopname = 2, stokakhir = 97 WHERE kodebarang='A1'", []).unwrap();
        let r = stok_awal(&mut c, &user("Manager"), "2026-11-22", "hitung ulang", &[si("A1", 120.0)]).unwrap();
        assert_eq!(r["notrans"], "SA2611-00001");
        assert_eq!(angka(&c, "stokawal"), 120.0);
        assert_eq!(angka(&c, "stokakhir"), 120.0 + angka(&c, "stokmasuk") - 5.0 + 2.0);
        assert_eq!(angka(&c, "stokakhir"), 117.0);
        let (kode, jenis, total): (String, String, f64) = c.query_row("SELECT kode, jenis, totaltrans FROM transaksi", [], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap();
        assert_eq!((kode.as_str(), jenis.as_str(), total), ("SA", "Sales Order", 600000.0));
        let asal: f64 = c.query_row("SELECT stokasal FROM transaksidetil", [], |r| r.get(0)).unwrap();
        assert_eq!(asal, 100.0);
        // nomor berikutnya naik
        let r2 = stok_awal(&mut c, &user("Manager"), "2026-11-22", "", &[si("A1", 10.0)]).unwrap();
        assert_eq!(r2["notrans"], "SA2611-00002");
        assert_eq!(angka(&c, "stokakhir"), 7.0);
    }

    #[test]
    fn stok_awal_tanpa_penolakan_seperti_aslinya() {
        let mut c = conn();
        // Kasir, jasa, nilai minus, baris tidak berubah, dan baris ganda semuanya diterima.
        let r = stok_awal(&mut c, &user("Kasir"), "2026-11-22", "", &[si("A1", 100.0), si("A1", 40.0), si("J1", 5.0), si("A1", -1.0)]).unwrap();
        assert_eq!(r["jumlah"], 4);
        let n: i64 = c.query_row("SELECT COUNT(*) FROM transaksidetil", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 4);
        assert_eq!(angka(&c, "stokawal"), -1.0);
        assert!(stok_awal(&mut c, &user("Manager"), "salah", "", &[si("A1", 5.0)]).is_err());
        assert!(stok_awal(&mut c, &user("Manager"), "2026-11-22", "", &[]).is_err());
        assert!(stok_awal(&mut c, &user("Manager"), "2026-11-22", "", &[si("ZZ", 5.0)]).unwrap_err().contains("tidak ditemukan"));
        let t: i64 = c.query_row("SELECT COUNT(*) FROM transaksi", [], |r| r.get(0)).unwrap();
        assert_eq!(t, 1, "kegagalan tidak menyimpan sebagian");
    }

    fn ob(k: &str, buku: f64, fisik: f64) -> OpnameBaris {
        OpnameBaris { kodebarang: k.into(), stokbuku: buku, stokfisik: fisik }
    }

    #[test]
    fn opname_jenis_stok_opname_lewati_selisih_nol_tanpa_tolak_kasir() {
        let mut c = conn();
        let r = opname(&mut c, &user("Kasir"), "2026-11-22", "hitung", &[ob("A1", 100.0, 90.0), ob("J1", 0.0, 0.0), ob("A1", 100.0, 100.0), ob("A1", 100.0, 105.0)]).unwrap();
        assert_eq!(r["notrans"], "OP2611-00001");
        assert_eq!(r["jumlah"], 2);
        let jenis: String = c.query_row("SELECT jenis FROM transaksi", [], |r| r.get(0)).unwrap();
        assert_eq!(jenis, "Stok Opname");
        assert_eq!(angka(&c, "stokopname"), -5.0);
        assert_eq!(angka(&c, "stokakhir"), 95.0);
        let asal: f64 = c.query_row("SELECT stokasal FROM transaksidetil WHERE nourut=1", [], |r| r.get(0)).unwrap();
        assert_eq!(asal, 100.0);
        // jasa ikut tercatat bila selisihnya tidak nol, tanpa mengubah stok
        opname(&mut c, &user("Manager"), "2026-11-22", "", &[ob("J1", 0.0, 3.0)]).unwrap();
        // semua selisih nol: tidak ada yang disimpan
        assert!(opname(&mut c, &user("Manager"), "2026-11-22", "", &[ob("A1", 95.0, 95.0)]).unwrap_err().contains("sama"));
        let t: i64 = c.query_row("SELECT COUNT(*) FROM transaksi", [], |r| r.get(0)).unwrap();
        assert_eq!(t, 2);
    }

    #[test]
    fn data_label_dan_katalog() {
        let c = conn();
        let l = label_data(&c, &["A1".into(), "ZZ".into()], "2026-11-22").unwrap();
        assert_eq!(l.len(), 1);
        assert_eq!((l[0]["hrgjual"].as_f64(), l[0]["hrgpromo"].as_f64()), (Some(6000.0), Some(0.0)));
        c.execute("INSERT INTO mdbarangdiskon (kodebarang,namabarang,hrgnormal,diskon,hrgdiskon,tglawal,tglakhir) VALUES ('A1','Sabun Mandi',6000,50,3000,'2026-11-01','2026-11-30')", []).unwrap();
        let l = label_data(&c, &["A1".into()], "2026-11-22").unwrap();
        assert_eq!(l[0]["hrgpromo"], 3000.0);
        assert_eq!(l[0]["ketpromo"], "Berlaku : 01/11/26 - 30/11/26");

        let k = katalog(&c, "sabun").unwrap();
        assert_eq!(k.len(), 1);
        assert_eq!((k[0]["namakelompok"].as_str(), k[0]["namapemasok"].as_str(), k[0]["rak"].as_str()), (Some("Sabun"), Some("PT Maju"), Some("R1")));
        assert_eq!(katalog(&c, "899001").unwrap().len(), 1);
        let semua = katalog(&c, "").unwrap();
        assert_eq!(semua.len(), 3, "barang nonaktif dan jasa ikut");
        assert_eq!(semua[0]["kodebarang"], "A1");
        assert_eq!(semua[2]["kodebarang"], "X1");

        // cari label: nonaktif ikut, barcode2 tidak
        c.execute("UPDATE mdbarang SET barcode2='B2X' WHERE kodebarang='A1'", []).unwrap();
        assert_eq!(label_find(&c, "x1").unwrap().unwrap()["kodebarang"], "X1");
        assert_eq!(label_find(&c, "899001").unwrap().unwrap()["kodebarang"], "A1");
        assert!(label_find(&c, "B2X").unwrap().is_none());
        // persis, bukan sebagian
        assert!(label_find(&c, "899").unwrap().is_none());
        assert!(label_find(&c, "TIDAKADA").unwrap().is_none());
    }

    fn nota(c: &Connection, no: &str, kode: &str, tgl: &str, kb: &str, jml: f64) {
        let (pel, pem) = if matches!(kode, "TJ" | "RJ" | "SO") { ("C1", "") } else { ("", "P1") };
        c.execute("INSERT INTO transaksi (notrans,tgltrans,kode,kodepelanggan,kodepemasok,catatan) VALUES (?1,?2,?3,?4,?5,'')", params![no, tgl, kode, pel, pem]).unwrap();
        c.execute("INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,jml) VALUES (?1,?2,1,?3,?4)", params![no, kode, kb, jml]).unwrap();
    }

    /// Juga memeriksa bilah total: stok awal + masuk - keluar = Sisa di baris terakhir.
    fn sisa(r: &Value) -> Vec<f64> {
        let t = |k: &str| r["total"][k].as_f64().unwrap();
        assert_eq!(round2(r["barang"]["stokawal"].as_f64().unwrap() + t("masuk") - t("keluar")), r["sisa"].as_f64().unwrap(), "total seimbang");
        r["baris"].as_array().unwrap().iter().map(|b| b["sisa"].as_f64().unwrap()).collect()
    }

    #[test]
    fn riwayat_stok_semua_jenis_sisa_akhir_sama_dengan_stok_akhir() {
        let mut c = conn();
        c.execute("INSERT INTO mdpelanggan (kodepelanggan,namapelanggan) VALUES ('C1','Bu Ani')", []).unwrap();
        nota(&c, "TB1", "TB", "2026-09-05", "A1", 20.0);
        nota(&c, "TJ1", "TJ", "2026-09-10", "A1", 5.0);
        nota(&c, "RJ1", "RJ", "2026-09-11", "A1", 1.0);
        nota(&c, "RB1", "RB", "2026-09-12", "A1", 2.0);
        nota(&c, "SO1", "SO", "2026-09-13", "A1", 7.0); // order: tidak mengubah stok, tidak tampil
        nota(&c, "TJ2", "TJ", "2026-09-14", "J1", 1.0); // barang lain
        opname(&mut c, &user("Manager"), "2026-10-01", "hitung rak", &[ob("A1", 114.0, 110.0)]).unwrap();
        stok_awal(&mut c, &user("Manager"), "2026-10-02", "", &[si("A1", 120.0)]).unwrap();
        assert_eq!(angka(&c, "stokakhir"), 130.0, "120 + 21 - 7 - 4");

        let r = riwayat(&c, "A1", "", "").unwrap();
        let jenis: Vec<&str> = r["baris"].as_array().unwrap().iter().map(|b| b["jenis"].as_str().unwrap()).collect();
        assert_eq!(jenis, ["Stok awal", "Pembelian", "Penjualan", "Retur Penjualan", "Retur Pembelian", "Stok Opname", "Stok Awal"]);
        // Sisa dihitung dari stok awal yang tersimpan sekarang (120), seperti rumus stok akhir.
        assert_eq!(sisa(&r), [120.0, 140.0, 135.0, 136.0, 134.0, 130.0, 130.0]);
        assert_eq!(r["sisa"], angka(&c, "stokakhir"));
        assert_eq!(r["cocok"], true);
        assert_eq!((r["total"]["masuk"].as_f64(), r["total"]["keluar"].as_f64()), (Some(21.0), Some(11.0)));
        let b = &r["baris"];
        assert_eq!((b[1]["nama"].as_str(), b[2]["nama"].as_str()), (Some("PT Maju"), Some("Bu Ani")));
        assert_eq!((b[5]["masuk"].as_f64(), b[5]["keluar"].as_f64(), b[5]["ket"].as_str()), (Some(0.0), Some(4.0), Some("hitung rak")));
        // SA hanya keterangan: tidak masuk, tidak keluar, nilainya di `jml`.
        assert_eq!((b[6]["masuk"].as_f64(), b[6]["keluar"].as_f64(), b[6]["jml"].as_f64()), (Some(0.0), Some(0.0), Some(120.0)));
        assert_eq!(b[6]["notrans"], "SA2610-00001");
        assert_eq!(b[0]["ket"], "Angka stok awal saat ini");
    }

    #[test]
    fn riwayat_stok_tanpa_nota_dan_filter_tanggal() {
        let c = conn();
        // Baris dari Toko Pro lama yang notanya sudah tidak ada: tetap mengurangi stok.
        c.execute_batch("PRAGMA foreign_keys = OFF; INSERT INTO transaksidetil (notrans,kode,nourut,kodebarang,jml) VALUES ('HILANG','TJ',1,'A1',3); PRAGMA foreign_keys = ON;").unwrap();
        nota(&c, "TB1", "TB", "2026-08-01", "A1", 10.0);
        nota(&c, "TB2", "TB", "2026-08-20", "A1", 5.0);
        nota(&c, "TJ1", "TJ", "2026-09-15 10:30:00", "A1", 4.0);
        nota(&c, "TB3", "TB", "2026-12-01", "A1", 1.0);
        assert_eq!(angka(&c, "stokakhir"), 109.0);

        // Tanpa filter: tanpa nota di atas, tanpa tanggal; baris terakhir = stok akhir.
        let r = riwayat(&c, "A1", "", "").unwrap();
        assert_eq!(sisa(&r), [100.0, 97.0, 107.0, 112.0, 108.0, 109.0]);
        assert_eq!((r["baris"][1]["baris"].as_str(), r["baris"][1]["tgl"].as_str(), r["baris"][1]["adanota"].as_bool()), (Some("tanpanota"), Some(""), Some(false)));
        assert_eq!(r["baris"][1]["notrans"], "HILANG");
        assert_eq!(r["baris"][4]["tgl"], "2026-09-15");

        // Dengan periode: mutasi sebelum tanggal mulai diringkas, tanpa nota tetap tampil, setelah tanggal akhir tidak tampil.
        let r = riwayat(&c, "A1", "2026-09-01", "2026-11-30").unwrap();
        let baris = r["baris"].as_array().unwrap();
        let macam: Vec<&str> = baris.iter().map(|b| b["baris"].as_str().unwrap()).collect();
        assert_eq!(macam, ["awal", "tanpanota", "sebelum", "nota"]);
        assert_eq!(sisa(&r), [100.0, 97.0, 112.0, 108.0]);
        assert_eq!((baris[2]["masuk"].as_f64(), baris[2]["tgl"].as_str()), (Some(15.0), Some("2026-09-01")));
        assert_eq!((r["total"]["masuk"].as_f64(), r["total"]["keluar"].as_f64()), (Some(15.0), Some(7.0)), "ringkasan + tanpa nota + periode");
        assert_eq!(r["cocok"], true, "baris di luar periode tetap dihitung");

        // Sampai hari ini: baris terakhir sama dengan stok akhir walaupun ada yang diringkas.
        let r = riwayat(&c, "A1", "2026-09-01", "").unwrap();
        assert_eq!(r["sisa"], angka(&c, "stokakhir"));
        // Semua transaksi sebelum tanggal mulai: ringkasannya menjadi baris terakhir.
        let r = riwayat(&c, "A1", "2027-01-01", "").unwrap();
        assert_eq!(sisa(&r), [100.0, 97.0, 109.0]);
        assert_eq!(r["sisa"], angka(&c, "stokakhir"));
    }

    #[test]
    fn riwayat_stok_tidak_cocok_jasa_dan_salah_isi() {
        let c = conn();
        nota(&c, "TJ1", "TJ", "2026-09-10", "A1", 5.0);
        assert_eq!(riwayat(&c, "A1", "", "").unwrap()["cocok"], true);
        // Angka di Data Barang diubah tanpa transaksi: riwayat tidak cocok sampai stok dihitung ulang.
        c.execute("UPDATE mdbarang SET stokkeluar = 0, stokakhir = 100 WHERE kodebarang = 'A1'", []).unwrap();
        assert_eq!(riwayat(&c, "A1", "", "").unwrap()["cocok"], false);
        crate::alat::hitung_ulang_stok(&c).unwrap();
        let r = riwayat(&c, "A1", "", "").unwrap();
        assert_eq!((r["cocok"].as_bool(), r["sisa"].as_f64()), (Some(true), Some(95.0)));

        nota(&c, "TJ2", "TJ", "2026-09-10", "J1", 2.0);
        let j = riwayat(&c, "J1", "", "").unwrap();
        assert_eq!((j["jasa"].as_bool(), j["baris"].as_array().map(Vec::len)), (Some(true), Some(0)));
        assert!(riwayat(&c, "ZZ", "", "").unwrap_err().contains("tidak ditemukan"));
        assert!(riwayat(&c, "A1", "kemarin", "").unwrap_err().contains("mulai"));
        assert!(riwayat(&c, "A1", "", "2026-13-01").unwrap_err().contains("akhir"));
    }
}
