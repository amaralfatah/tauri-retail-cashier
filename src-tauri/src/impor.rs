//! Impor data dari file CSV atau Excel (.xls, .xlsx): barang, pelanggan, pemasok, karyawan, kategori, kelompok, satuan.
//! Kolom dikenali dari judulnya (tanpa membedakan huruf besar/kecil): judul `Template Data.xls` dan Export Data Barang dari Toko Pro lama
//! (KODE, NAMA, KELOMPOK, HRGBELI, ...) atau nama kolom di data aslinya. Lembar Excel dipilih menurut jenis datanya, seperti aplikasi lama.

use crate::auth::Session;
use crate::database::{backup_ke, folder_bawaan, hanya_manager};
use crate::db::{e, Db, Res};
use crate::konteks::Konteks;
use rusqlite::types::Value as Sql;
use rusqlite::{params_from_iter, Connection};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use perintah_macro::perintah;

#[derive(Clone, Copy, PartialEq)]
enum Tipe {
    Teks,
    Angka,
    Tanggal,
}

struct Jenis {
    kunci: &'static str,
    nama: &'static str,
    /// Nama lembar di `Template Data.xls`; yang pertama dipakai untuk contoh file.
    lembar: &'static [&'static str],
    tabel: &'static str,
    kode: &'static str,
    wajib: &'static [&'static str],
    kolom: &'static [(&'static str, Tipe)],
}

use Tipe::{Angka as A, Tanggal as D, Teks as T};

const JENIS: &[Jenis] = &[
    Jenis {
        kunci: "barang", nama: "Data Barang", lembar: &["Barang"], tabel: "mdbarang", kode: "kodebarang", wajib: &["kodebarang", "namabarang"],
        kolom: &[
            ("kodebarang", T), ("namabarang", T), ("barcode", T), ("jenis", T), ("kodekelompok", T), ("kodekategori", T), ("kodepemasok", T),
            ("kodesatuan", T), ("rak", T), ("hrgbeli", A), ("marginpersen", A), ("marginnilai", A), ("hrgjual", A), ("stokawal", A),
            ("stokmin", A), ("stokmax", A), ("aktif", A), ("hpp", A),
            ("hrglevel1", A), ("hrglevel2", A), ("hrglevel3", A), ("hrglevel4", A), ("hrglevel5", A),
        ],
    },
    Jenis {
        kunci: "updatebarang", nama: "Update Data Barang", lembar: &["Barang"], tabel: "mdbarang", kode: "kodebarang", wajib: &["kodebarang"],
        kolom: &[
            ("kodebarang", T), ("namabarang", T), ("barcode", T), ("jenis", T), ("kodekelompok", T), ("kodekategori", T), ("kodepemasok", T),
            ("kodesatuan", T), ("rak", T), ("hrgbeli", A), ("marginpersen", A), ("marginnilai", A), ("hrgjual", A),
            ("stokmin", A), ("stokmax", A), ("aktif", A), ("hpp", A),
            ("hrglevel1", A), ("hrglevel2", A), ("hrglevel3", A), ("hrglevel4", A), ("hrglevel5", A),
        ],
    },
    Jenis {
        kunci: "stokbarang", nama: "Update Stok Barang", lembar: &["Barang"], tabel: "mdbarang", kode: "kodebarang", wajib: &["kodebarang", "stokfisik"],
        kolom: &[("kodebarang", T), ("stokfisik", A)],
    },
    Jenis {
        kunci: "pelanggan", nama: "Data Pelanggan", lembar: &["Pelanggan"], tabel: "mdpelanggan", kode: "kodepelanggan", wajib: &["kodepelanggan", "namapelanggan"],
        kolom: &[
            ("kodepelanggan", T), ("namapelanggan", T), ("alamat", T), ("kota", T), ("provinsi", T), ("tlp1", T), ("tlp2", T),
            ("email", T), ("masaaktif", D), ("level", T),
        ],
    },
    Jenis {
        kunci: "pemasok", nama: "Data Supplier", lembar: &["Supplier", "Pemasok"], tabel: "mdpemasok", kode: "kodepemasok", wajib: &["kodepemasok", "namapemasok"],
        kolom: &[
            ("kodepemasok", T), ("namapemasok", T), ("namakontak", T), ("alamat", T), ("kota", T), ("provinsi", T),
            ("tlp1", T), ("tlp2", T), ("fax", T), ("email", T),
        ],
    },
    Jenis {
        kunci: "karyawan", nama: "Data Karyawan", lembar: &["Karyawan"], tabel: "mdkaryawan", kode: "kodekaryawan", wajib: &["kodekaryawan", "namakaryawan"],
        kolom: &[
            ("kodekaryawan", T), ("namakaryawan", T), ("alamat", T), ("kota", T), ("provinsi", T), ("tlp1", T), ("tlp2", T), ("email", T), ("jabatan", T),
        ],
    },
    Jenis {
        kunci: "kategori", nama: "Data Kategori", lembar: &["Kategori"], tabel: "mdkategori", kode: "kodekategori", wajib: &["kodekategori", "namakategori"],
        kolom: &[("kodekategori", T), ("kodekelompok", T), ("namakategori", T)],
    },
    Jenis {
        kunci: "kelompok", nama: "Data Kelompok", lembar: &["Kelompok"], tabel: "mdkelompok", kode: "kodekelompok", wajib: &["kodekelompok", "namakelompok"],
        kolom: &[("kodekelompok", T), ("namakelompok", T)],
    },
    Jenis {
        kunci: "satuan", nama: "Data Satuan", lembar: &["Satuan"], tabel: "mdsatuan", kode: "kodesatuan", wajib: &["kodesatuan", "namasatuan"],
        kolom: &[("kodesatuan", T), ("namasatuan", T)],
    },
];

fn jenis(kunci: &str) -> Res<&'static Jenis> {
    JENIS.iter().find(|j| j.kunci == kunci).ok_or_else(|| "Jenis data yang akan diimpor belum dipilih.".to_string())
}

/// Judul lain untuk satu kolom, sudah dirapikan seperti `rapi`. Yang pertama judul di `Template Data.xls`, dan itu juga yang disebut di pesan.
fn judul_lain(j: &Jenis, kolom: &str) -> &'static [&'static str] {
    if kolom == j.kode {
        return if j.kunci == "karyawan" { &["nik", "kode"] } else { &["kode", "kodebrg"] };
    }
    match kolom {
        "namabarang" => &["nama", "namabrg"],
        "namapelanggan" | "namapemasok" | "namakaryawan" => &["nama", "namasupplier"],
        "namakelompok" | "namakategori" | "namasatuan" => &["nama"],
        "kodekelompok" => &["kelompok"],
        "kodekategori" => &["kategori"],
        "kodepemasok" => &["supplier", "pemasok", "kodesupplier"],
        "kodesatuan" => &["satuan"],
        "hrgbeli" => &["hargabeli"],
        "hrgjual" => &["hargajual"],
        "tlp1" => &["telp1", "telepon1"],
        "tlp2" => &["telp2", "telepon2"],
        "aktif" => &["status"],
        // Berkas lama hanya punya STOKAKHIR: dipakai sebagai stok awal.
        "stokawal" => &["stokakhir"],
        // STOKAWAL di file hasil Export Data Barang berisi stok akhir, jadi paling akhir dicoba.
        "stokfisik" => &["stok", "stokakhir", "jumlah", "jml", "qty", "stokawal"],
        _ => &[],
    }
}

/// Judul kolom untuk pesan: judul yang ada di template lama kalau ada.
fn sebutan(j: &Jenis, kolom: &str) -> String {
    match kolom {
        "stokfisik" | "stokawal" | "namakelompok" | "namakategori" | "namasatuan" | "hrgbeli" | "hrgjual" | "aktif" => kolom,
        _ => judul_lain(j, kolom).first().copied().unwrap_or(kolom),
    }
    .to_uppercase()
}

fn rapi(s: &str) -> String {
    s.trim().to_lowercase().replace([' ', '_', '.'], "")
}

/* ---------------- Membaca CSV ---------------- */

/// Pisahkan teks CSV menjadi baris dan kolom. Pemisah (koma, titik koma, atau tab) dikenali dari baris judul.
pub fn baca_csv(teks: &str) -> Vec<Vec<String>> {
    let teks = teks.trim_start_matches('\u{feff}');
    let judul = teks.lines().next().unwrap_or("");
    let sep = [',', ';', '\t'].into_iter().max_by_key(|c| judul.matches(*c).count()).filter(|c| judul.contains(*c)).unwrap_or(',');
    let mut hasil: Vec<Vec<String>> = vec![];
    let mut baris: Vec<String> = vec![];
    let mut sel = String::new();
    let mut kutip = false;
    let mut ada = false;
    let mut it = teks.chars().peekable();
    while let Some(c) = it.next() {
        if kutip {
            if c == '"' {
                if it.peek() == Some(&'"') {
                    sel.push('"');
                    it.next();
                } else {
                    kutip = false;
                }
            } else {
                sel.push(c);
            }
            continue;
        }
        match c {
            '"' => {
                kutip = true;
                ada = true;
            }
            c if c == sep => {
                baris.push(std::mem::take(&mut sel));
                ada = true;
            }
            '\r' => {}
            '\n' => {
                if ada || !sel.is_empty() {
                    baris.push(std::mem::take(&mut sel));
                    hasil.push(std::mem::take(&mut baris));
                }
                ada = false;
            }
            c => {
                sel.push(c);
                ada = true;
            }
        }
    }
    if ada || !sel.is_empty() {
        baris.push(sel);
        hasil.push(baris);
    }
    hasil
}

/// Isi satu sel Excel sebagai teks yang sama seperti yang akan terbaca dari CSV.
/// Angka memakai koma sebagai pemisah desimal supaya "1,125" tidak terbaca sebagai seribu seratus dua puluh lima.
fn sel_excel(d: &calamine::Data) -> String {
    use calamine::Data;
    match d {
        Data::Empty | Data::Error(_) => String::new(),
        Data::String(s) | Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
        Data::Int(i) => i.to_string(),
        Data::Float(f) => format!("{f}").replace('.', ","),
        Data::Bool(b) => if *b { "1".into() } else { "0".into() },
        // Tanggal Excel dihitung sebagai jumlah hari sejak 30 Desember 1899.
        Data::DateTime(dt) => chrono::NaiveDate::from_ymd_opt(1899, 12, 30)
            .and_then(|awal| awal.checked_add_signed(chrono::Duration::days(dt.as_f64().floor() as i64)))
            .map(|x| x.format("%Y-%m-%d").to_string())
            .unwrap_or_default(),
    }
}

/// Lembar yang namanya sesuai jenis datanya. File tanpa lembar seperti itu dibaca dari lembar pertama, kecuali lembar itu berisi jenis data lain.
fn pilih_lembar(j: &Jenis, ada: &[String]) -> Res<String> {
    let cocok = |j: &Jenis| ada.iter().find(|n| j.lembar.iter().any(|l| rapi(l) == rapi(n))).cloned();
    if let Some(n) = cocok(j) {
        return Ok(n);
    }
    let pertama = ada.first().ok_or_else(|| "File Excel ini tidak punya lembar kerja.".to_string())?;
    if JENIS.iter().any(|lain| lain.lembar.iter().any(|l| rapi(l) == rapi(pertama))) {
        return Err(format!("File ini tidak punya lembar bernama {}. Beri nama itu pada lembar yang ingin Anda impor, lalu coba lagi.", j.lembar[0]));
    }
    Ok(pertama.clone())
}

/// Baca satu lembar file .xls atau .xlsx. Baris kosong dilewati seperti pada CSV.
fn baca_excel(path: &Path, j: &Jenis) -> Res<Vec<Vec<String>>> {
    use calamine::{open_workbook_auto, Reader};
    let salah = || "File Excel ini tidak bisa dibaca. Pastikan filenya tidak rusak dan tidak sedang dipakai program lain.".to_string();
    let mut buku = open_workbook_auto(path).map_err(|_| salah())?;
    let nama = pilih_lembar(j, &buku.sheet_names())?;
    let area = buku.worksheet_range(&nama).map_err(|_| salah())?;
    Ok(area
        .rows()
        .map(|r| r.iter().map(sel_excel).collect::<Vec<_>>())
        .filter(|r| r.iter().any(|s| !s.trim().is_empty()))
        .collect())
}

fn baca_file(path: &str, j: &Jenis) -> Res<Vec<Vec<String>>> {
    let p = path.trim();
    if p.is_empty() {
        return Err("Lokasi file belum diisi.".into());
    }
    if !Path::new(p).is_file() {
        return Err("File tidak bisa dibuka. Periksa lokasi dan nama filenya.".into());
    }
    let kecil = p.to_lowercase();
    let data = if kecil.ends_with(".xls") || kecil.ends_with(".xlsx") {
        baca_excel(Path::new(p), j)?
    } else {
        let byte = std::fs::read(Path::new(p)).map_err(|_| "File tidak bisa dibuka. Periksa lokasi dan nama filenya.".to_string())?;
        baca_csv(&String::from_utf8_lossy(&byte))
    };
    if data.len() < 2 {
        return Err("File ini kosong atau hanya berisi judul kolom.".into());
    }
    Ok(data)
}

/// Letak tiap kolom yang dikenali di dalam file: (nama kolom, tipe, indeks di file). Nama kolom asli didahulukan, lalu `judul_lain` berurutan.
fn petakan(j: &Jenis, judul: &[String]) -> Vec<(&'static str, Tipe, usize)> {
    let judul: Vec<String> = judul.iter().map(|h| rapi(h)).collect();
    let mut out: Vec<(&'static str, Tipe, usize)> = vec![];
    for (nama, tipe) in j.kolom {
        let letak = std::iter::once(nama).chain(judul_lain(j, nama)).find_map(|n| judul.iter().position(|h| h == n));
        if let Some(i) = letak.filter(|i| !out.iter().any(|p| p.2 == *i)) {
            out.push((*nama, *tipe, i));
        }
    }
    out
}

pub fn parse_angka(s: &str) -> Option<f64> {
    let t = s.trim().trim_start_matches("Rp").trim_start_matches("rp").replace(' ', "");
    if t.is_empty() {
        return Some(0.0);
    }
    let (titik, koma) = (t.matches('.').count(), t.matches(',').count());
    let bersih = if titik > 0 && koma > 0 {
        if t.rfind('.') > t.rfind(',') { t.replace(',', "") } else { t.replace('.', "").replace(',', ".") }
    } else if koma > 0 {
        if koma == 1 { t.replace(',', ".") } else { t.replace(',', "") }
    } else if titik > 1 {
        t.replace('.', "")
    } else if titik == 1 {
        // "1.250" dianggap seribu dua ratus lima puluh; "12.5" dianggap dua belas koma lima.
        let (depan, belakang) = t.split_once('.').unwrap_or((&t, ""));
        if belakang.len() == 3 && !depan.is_empty() && depan.len() <= 3 && depan.chars().all(|c| c.is_ascii_digit()) { t.replace('.', "") } else { t.clone() }
    } else {
        t
    };
    bersih.parse::<f64>().ok().filter(|v| v.is_finite())
}

fn parse_tanggal(s: &str) -> Option<String> {
    let t = s.trim();
    for f in ["%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%d.%m.%Y"] {
        if let Ok(d) = chrono::NaiveDate::parse_from_str(t, f) {
            return Some(d.format("%Y-%m-%d").to_string());
        }
    }
    None
}

/* ---------------- Pratinjau ---------------- */

/// Baca file dan tampilkan isinya (maksimal 500 baris) sesuai kolom yang dikenali. `diabaikan`: kolom yang dikenal tetapi memang tidak diubah
/// oleh jenis impor ini, mis. stok di Update Data Barang dan nama barang di Update Stok Barang.
pub fn pratinjau(kunci: &str, path: &str) -> Res<Value> {
    let j = jenis(kunci)?;
    let data = baca_file(path, j)?;
    let peta = petakan(j, &data[0]);
    let barang = if j.tabel == "mdbarang" { petakan(jenis("barang")?, &data[0]) } else { vec![] };
    let (diabaikan, tak_dikenal): (Vec<_>, Vec<_>) = data[0]
        .iter()
        .enumerate()
        .filter(|(i, h)| !h.trim().is_empty() && !peta.iter().any(|p| p.2 == *i))
        .partition(|(i, _)| barang.iter().any(|p| p.2 == *i));
    let judul = |v: Vec<(usize, &String)>| v.into_iter().map(|(_, h)| h.clone()).collect::<Vec<_>>();
    let baris: Vec<Vec<String>> = data[1..]
        .iter()
        .take(500)
        .map(|r| peta.iter().map(|p| r.get(p.2).cloned().unwrap_or_default()).collect())
        .collect();
    Ok(json!({
        "kolom": peta.iter().map(|p| p.0).collect::<Vec<_>>(),
        "judul": peta.iter().map(|p| data[0][p.2].trim().to_string()).collect::<Vec<_>>(),
        "baris": baris,
        "jumlah": data.len() - 1,
        "wajib_hilang": wajib_hilang(j, &peta),
        "tidak_dikenal": judul(tak_dikenal),
        "diabaikan": judul(diabaikan),
    }))
}

fn wajib_hilang(j: &Jenis, peta: &[(&'static str, Tipe, usize)]) -> Vec<String> {
    j.wajib.iter().filter(|w| !peta.iter().any(|p| p.0 == **w)).map(|w| sebutan(j, w)).collect()
}

/* ---------------- Proses impor ---------------- */

#[cfg(test)]
pub fn impor(conn: &mut Connection, kunci: &str, path: &str, hapus_lama: bool, folder: &Path) -> Res<Value> {
    impor_dengan(conn, None, kunci, path, hapus_lama, folder)
}

/// Data yang sudah tersimpan untuk satu kode. Bagian harganya hanya diisi untuk barang.
#[derive(Default, Clone)]
struct Lama {
    kode: String,
    jasa: bool,
    beli: f64,
    jual: f64,
    level: [f64; 5],
}

/// Isi tabel yang akan diimpor, menurut kode tanpa membedakan huruf besar dan kecil.
fn data_lama(conn: &Connection, j: &Jenis) -> Res<HashMap<String, Lama>> {
    let sql = if j.tabel == "mdbarang" {
        "SELECT kodebarang, COALESCE(jenis,'Barang') <> 'Barang', COALESCE(hrgbeli,0), COALESCE(hrgjual,0),
                COALESCE(hrglevel1,0), COALESCE(hrglevel2,0), COALESCE(hrglevel3,0), COALESCE(hrglevel4,0), COALESCE(hrglevel5,0) FROM mdbarang".to_string()
    } else {
        format!("SELECT {}, 0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 FROM {}", j.kode, j.tabel)
    };
    let mut st = conn.prepare(&sql).map_err(e)?;
    let baris = st
        .query_map([], |r| {
            let mut level = [0.0; 5];
            for (i, l) in level.iter_mut().enumerate() {
                *l = r.get(4 + i)?;
            }
            Ok(Lama { kode: r.get(0)?, jasa: r.get(1)?, beli: r.get(2)?, jual: r.get(3)?, level })
        })
        .map_err(e)?;
    let mut out = HashMap::new();
    for b in baris {
        let b = b.map_err(e)?;
        out.insert(b.kode.to_uppercase(), b);
    }
    Ok(out)
}

/// Harga beli, harga jual, margin persen, dan margin nilai yang saling cocok, seperti di dialog Data Barang. Harga jual di file selalu menang;
/// tanpa harga jual, margin di file dipakai; tanpa keduanya harga jual lama tetap. `None` kalau file tidak mengisi harga sama sekali.
fn hitung_harga(beli: Option<f64>, jual: Option<f64>, persen: Option<f64>, nilai: Option<f64>, lama: &Lama) -> Option<[f64; 4]> {
    if beli.is_none() && jual.is_none() && persen.is_none() && nilai.is_none() {
        return None;
    }
    let b = beli.unwrap_or(lama.beli);
    let j = jual.unwrap_or_else(|| match (persen, nilai) {
        (Some(p), _) => (b + b * p / 100.0).round(),
        (None, Some(n)) => b + n,
        _ => lama.jual,
    });
    if j == 0.0 {
        return Some([b, 0.0, 0.0, 0.0]);
    }
    let selisih = j - b;
    Some([b, j, if b > 0.0 { (selisih / b * 10000.0).round() / 100.0 } else { 0.0 }, selisih])
}

/// Seperti `impor`; `user` dibutuhkan oleh Update Stok Barang untuk mencatat transaksi stok opname.
/// Pada Update, sel yang kosong berarti isinya tidak diubah.
pub fn impor_dengan(conn: &mut Connection, user: Option<&crate::auth::User>, kunci: &str, path: &str, hapus_lama: bool, folder: &Path) -> Res<Value> {
    let j = jenis(kunci)?;
    let data = baca_file(path, j)?;
    let peta = petakan(j, &data[0]);
    let ubah = matches!(j.kunci, "updatebarang" | "stokbarang");
    let berharga = matches!(j.kunci, "barang" | "updatebarang");
    let hilang = wajib_hilang(j, &peta);
    if !hilang.is_empty() {
        return Err(format!("Kolom {} tidak ada di file. Periksa judul kolom di baris pertama.", hilang.join(", ")));
    }
    if ubah && !peta.iter().any(|p| p.0 != j.kode) {
        return Err("Selain kode barang, file ini tidak punya kolom yang bisa diperbarui.".into());
    }

    // Periksa seluruh baris dulu; kalau ada yang salah, tidak ada yang disimpan.
    let lama = data_lama(conn, j)?;
    let mut salah: Vec<String> = vec![];
    let mut baris_siap: Vec<(String, Vec<(&'static str, Sql)>)> = vec![];
    let mut kode_terlihat: std::collections::HashSet<String> = Default::default();
    for (no, r) in data.iter().enumerate().skip(1) {
        let sel = |i: usize| r.get(i).map(|s| s.trim()).unwrap_or("");
        let ambil = |nama: &str| peta.iter().find(|p| p.0 == nama).map(|p| sel(p.2)).unwrap_or("");
        if r.iter().all(|s| s.trim().is_empty()) {
            continue;
        }
        let kode = ambil(j.kode).to_string();
        let tersimpan = lama.get(&kode.to_uppercase());
        let mut pesan: Vec<String> = vec![];
        for w in j.wajib {
            if ambil(w).is_empty() {
                pesan.push(format!("kolom {} belum diisi", sebutan(j, w)));
            }
        }
        if !kode.is_empty() {
            if ubah && tersimpan.is_none() {
                pesan.push(format!("kode {kode} tidak ada di Data Barang"));
            } else if j.kunci == "stokbarang" && tersimpan.is_some_and(|b| b.jasa) {
                pesan.push(format!("{kode} adalah jasa, jadi stoknya tidak bisa diubah"));
            }
            if !kode_terlihat.insert(kode.to_uppercase()) {
                pesan.push(format!("kode {kode} muncul lebih dari sekali di file"));
            } else if !hapus_lama && !ubah && tersimpan.is_some() {
                pesan.push(format!("kode {kode} sudah ada di database"));
            }
        }
        let mut nilai: Vec<(&'static str, Sql)> = vec![];
        for (nama, tipe, i) in &peta {
            let mentah = sel(*i);
            let judul = data[0][*i].trim();
            if mentah.is_empty() {
                if !ubah {
                    nilai.push((*nama, match (*nama, tipe) {
                        ("jenis", _) => Sql::Text("Barang".into()),
                        ("aktif", _) => Sql::Real(1.0),
                        (_, Tipe::Teks) => Sql::Text(String::new()),
                        (_, Tipe::Angka) => Sql::Real(0.0),
                        (_, Tipe::Tanggal) => Sql::Null,
                    }));
                }
                continue;
            }
            let isi = match (*nama, tipe) {
                ("jenis", _) => match mentah.to_lowercase().as_str() {
                    "barang" => Ok(Sql::Text("Barang".into())),
                    "jasa" => Ok(Sql::Text("Jasa".into())),
                    _ => Err("jenis harus Barang atau Jasa".into()),
                },
                ("aktif", _) => match mentah.to_lowercase().as_str() {
                    "1" | "aktif" | "ya" => Ok(Sql::Real(1.0)),
                    "0" | "nonaktif" | "tidak" => Ok(Sql::Real(0.0)),
                    _ => Err(format!("kolom {judul} harus berisi 1 (aktif) atau 0 (nonaktif)")),
                },
                (_, Tipe::Teks) => Ok(Sql::Text(mentah.to_string())),
                (_, Tipe::Angka) => parse_angka(mentah).map(Sql::Real).ok_or_else(|| format!("kolom {judul} berisi \"{mentah}\" yang bukan angka")),
                (_, Tipe::Tanggal) => parse_tanggal(mentah).map(Sql::Text).ok_or_else(|| format!("kolom {judul} berisi \"{mentah}\" yang bukan tanggal (pakai hari/bulan/tahun)")),
            };
            match isi {
                Ok(v) => nilai.push((*nama, v)),
                Err(p) => pesan.push(p),
            }
        }
        if berharga && pesan.is_empty() {
            let kosong = Lama::default();
            let dasar = tersimpan.filter(|_| ubah).unwrap_or(&kosong);
            // Sel kosong di barang baru sudah menjadi 0 di `nilai`, jadi yang benar-benar diisi dibaca dari filenya.
            let isian = |nama: &str| Some(ambil(nama)).filter(|s| !s.is_empty()).and_then(parse_angka);
            let harga = hitung_harga(isian("hrgbeli"), isian("hrgjual"), isian("marginpersen"), isian("marginnilai"), dasar);
            let pokok = harga.map_or(dasar.beli, |h| h[0]);
            for (i, kolom) in ["hrglevel1", "hrglevel2", "hrglevel3", "hrglevel4", "hrglevel5"].iter().enumerate() {
                // Seperti aplikasi lama. Harga yang memang sudah tersimpan begitu dan tidak diubah file ini tidak menghentikan impor.
                let Some(level) = isian(kolom).filter(|h| *h > 0.0 && *h < pokok) else { continue };
                if !(ubah && level == dasar.level[i] && pokok == dasar.beli) {
                    pesan.push(format!("harga level {} lebih rendah dari harga beli", i + 1));
                }
            }
            if let Some(h) = harga {
                nilai.retain(|(n, _)| !matches!(*n, "hrgbeli" | "hrgjual" | "marginpersen" | "marginnilai"));
                nilai.extend(["hrgbeli", "hrgjual", "marginpersen", "marginnilai"].into_iter().zip(h.map(Sql::Real)));
            }
        }
        if pesan.is_empty() {
            let kode = tersimpan.filter(|_| ubah).map_or(kode, |b| b.kode.clone());
            baris_siap.push((kode, nilai));
        } else if salah.len() < 15 {
            salah.push(format!("Mohon dikoreksi baris no. {} ({}): {}.", no + 1, if kode.is_empty() { "tanpa kode".to_string() } else { kode }, pesan.join("; ")));
        } else if salah.len() == 15 {
            salah.push("Dan masih ada baris lain yang perlu dibetulkan.".into());
        }
    }
    if !salah.is_empty() {
        return Err(format!("Data belum diimpor. Mohon betulkan dulu:\n{}", salah.join("\n")));
    }
    if baris_siap.is_empty() {
        return Err("Tidak ada baris data di file ini.".into());
    }
    if j.kunci == "stokbarang" {
        let user = user.ok_or("Silakan masuk dulu sebelum memperbarui stok barang.")?;
        if user.level == "Kasir" {
            return Err("Akun kasir tidak bisa mencatat stok opname.".into());
        }
        let cadangan = backup_ke(conn, folder, "sebelum-impor")?;
        let items: Vec<_> = baris_siap
            .into_iter()
            .map(|(kodebarang, nilai)| {
                let stokfisik = nilai.iter().find_map(|(n, v)| match v { Sql::Real(x) if *n == "stokfisik" => Some(*x), _ => None }).unwrap_or(0.0);
                crate::trans::OpnameItem { kodebarang, stokfisik }
            })
            .collect();
        let tgl = chrono::Local::now().format("%Y-%m-%d").to_string();
        let r = crate::trans::opname(conn, user, &tgl, "Opname From Import Excel", &items)?;
        return Ok(json!({ "jumlah": r["jumlah"], "notrans": r["notrans"], "cadangan": cadangan.display().to_string() }));
    }

    let cadangan = backup_ke(conn, folder, "sebelum-impor")?;
    let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate).map_err(e)?;
    if hapus_lama && !ubah {
        tx.execute(&format!("DELETE FROM {}", j.tabel), []).map_err(e)?;
        if j.kunci == "barang" {
            tx.execute("DELETE FROM sqlite_sequence WHERE name = 'mdbarang'", []).map_err(e)?;
        }
    }
    let mut jumlah = 0;
    for (kode, mut nilai) in baris_siap {
        let sql = if ubah {
            nilai.retain(|(n, _)| *n != j.kode);
            if nilai.is_empty() {
                continue;
            }
            let set = nilai.iter().enumerate().map(|(i, (n, _))| format!("\"{n}\" = ?{}", i + 1)).collect::<Vec<_>>().join(", ");
            let sql = format!("UPDATE {} SET {set}, tglupdate = date('now','localtime'), jamupdate = time('now','localtime') WHERE {} = ?{}", j.tabel, j.kode, nilai.len() + 1);
            nilai.push((j.kode, Sql::Text(kode)));
            sql
        } else {
            let kolom = nilai.iter().map(|(n, _)| format!("\"{n}\"")).collect::<Vec<_>>().join(",");
            let tanda = (1..=nilai.len()).map(|i| format!("?{i}")).collect::<Vec<_>>().join(",");
            format!("INSERT INTO {} ({kolom}) VALUES ({tanda})", j.tabel)
        };
        tx.prepare_cached(&sql).map_err(e)?.execute(params_from_iter(nilai.iter().map(|(_, v)| v))).map_err(e)?;
        jumlah += 1;
    }
    if j.tabel == "mdbarang" {
        if !ubah {
            // Barang baru: stok akhir = stok awal; tanpa isian, aktif dan jenis memakai bawaan.
            tx.execute("UPDATE mdbarang SET stokakhir = COALESCE(stokawal,0) + COALESCE(stokmasuk,0) - COALESCE(stokkeluar,0) + COALESCE(stokopname,0) WHERE jenis = 'Barang'", []).map_err(e)?;
        }
        samakan_barcode2(&tx)?;
    }
    tx.commit().map_err(e)?;
    Ok(json!({ "jumlah": jumlah, "cadangan": cadangan.display().to_string() }))
}

/// Kasir juga mencari barang lewat `barcode2`, yang isinya selalu sama dengan `barcode` (lihat `master::simpan_master`).
fn samakan_barcode2(tx: &rusqlite::Transaction) -> Res<()> {
    tx.execute("UPDATE mdbarang SET barcode2 = barcode WHERE COALESCE(barcode2,'') <> COALESCE(barcode,'')", []).map_err(e)?;
    Ok(())
}

/* ---------------- Contoh file ---------------- */

/// Judul kolom dan dua baris contoh, sama dengan susunan `Template Data.xls` aplikasi lama. Isinya karangan.
fn contoh(j: &Jenis) -> (&'static [&'static str], [&'static [&'static str]; 2]) {
    match j.kunci {
        "barang" | "updatebarang" => (
            &["KODE", "NAMA", "BARCODE", "KELOMPOK", "KATEGORI", "SUPPLIER", "SATUAN", "RAK", "HRGBELI", "HRGJUAL", "STOKAWAL", "STOKMIN", "STOKMAX",
              "HRG LEVEL1", "HRG LEVEL2", "HRG LEVEL3", "HRG LEVEL4", "HRG LEVEL5"],
            [
                &["0100100001", "KERIPIK SINGKONG 50GR", "8990000000011", "01", "001", "S001", "PCS", "RA-01", "3200", "4000", "10", "3", "30", "3800", "3600", "0", "0", "0"],
                &["0100100002", "KERIPIK PISANG 50GR", "8990000000028", "01", "001", "S001", "PCS", "RA-01", "3200", "4000", "10", "3", "30", "0", "0", "0", "0", "0"],
            ],
        ),
        "stokbarang" => (&["KODE", "NAMA", "STOKFISIK"], [&["0100100001", "KERIPIK SINGKONG 50GR", "25"], &["0100100002", "KERIPIK PISANG 50GR", "12"]]),
        "pelanggan" => (
            &["KODE", "NAMA", "ALAMAT", "KOTA", "PROVINSI", "TELP1", "TELP2", "EMAIL", "MASA AKTIF", "LEVEL"],
            [
                &["C001", "BU CONTOH", "JL. MELATI NO. 1", "MALANG", "JAWA TIMUR", "0812000001", "", "", "31/12/2030", "Level 1"],
                &["C002", "PAK CONTOH", "JL. MAWAR NO. 2", "MALANG", "JAWA TIMUR", "0812000002", "", "", "31/12/2030", "Level 2"],
            ],
        ),
        "pemasok" => (
            &["KODE", "NAMA", "NAMAKONTAK", "ALAMAT", "KOTA", "PROVINSI", "TELP1", "TELP2", "FAX", "EMAIL"],
            [
                &["S001", "CV. CONTOH SATU", "BU CONTOH", "JL. MERDEKA NO. 1", "MALANG", "JAWA TIMUR", "0812000003", "", "", ""],
                &["S002", "CV. CONTOH DUA", "PAK CONTOH", "JL. MERDEKA NO. 2", "MALANG", "JAWA TIMUR", "0812000004", "", "", ""],
            ],
        ),
        "karyawan" => (
            &["NIK", "NAMA", "ALAMAT", "KOTA", "PROVINSI", "TELP1", "TELP2", "EMAIL", "JABATAN"],
            [
                &["K001", "BU CONTOH", "JL. MELATI NO. 1", "MALANG", "JAWA TIMUR", "0812000005", "", "", "Kasir"],
                &["K002", "PAK CONTOH", "JL. MAWAR NO. 2", "MALANG", "JAWA TIMUR", "0812000006", "", "", "Gudang"],
            ],
        ),
        "kategori" => (&["KODE", "KODEKELOMPOK", "NAMAKATEGORI"], [&["001", "01", "MAKANAN RINGAN"], &["002", "01", "ROTI DAN BISKUIT"]]),
        "kelompok" => (&["KODE", "NAMAKELOMPOK"], [&["01", "MAKANAN"], &["02", "MINUMAN"]]),
        _ => (&["KODE", "NAMASATUAN"], [&["PCS", "PIECES"], &["LSN", "LUSIN"]]),
    }
}

/// Isi file contoh (.xlsx). Kolom teks diberi format teks, supaya nol di depan kode tidak hilang saat diketik di Excel.
fn buat_contoh(j: &Jenis) -> Res<Vec<u8>> {
    let (judul, baris) = contoh(j);
    let peta = petakan(j, &judul.iter().map(|s| s.to_string()).collect::<Vec<_>>());
    let mut wb = rust_xlsxwriter::Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name(j.lembar[0]).map_err(e)?;
    let tebal = rust_xlsxwriter::Format::new().set_bold();
    let teks = rust_xlsxwriter::Format::new().set_num_format("@");
    for (c, h) in judul.iter().enumerate() {
        let kol = c as u16;
        ws.write_with_format(0, kol, *h, &tebal).map_err(e)?;
        let angka = peta.iter().any(|p| p.2 == c && p.1 == A);
        if !angka {
            ws.set_column_format(kol, &teks).map_err(e)?;
        }
        ws.set_column_width(kol, (baris.iter().map(|b| b[c].len()).max().unwrap_or(0).max(h.len()) + 3) as f64).map_err(e)?;
        for (r, b) in baris.iter().enumerate() {
            match b[c].parse::<f64>() {
                Ok(x) if angka => ws.write(r as u32 + 1, kol, x).map_err(e)?,
                _ => ws.write_with_format(r as u32 + 1, kol, b[c], &teks).map_err(e)?,
            };
        }
    }
    wb.save_to_buffer().map_err(e)
}

/* ---------------- Perintah Tauri ---------------- */

/// Simpan contoh file impor di folder Documents; mengembalikan alamatnya.
#[perintah]
pub fn impor_contoh(k: &Konteks, session: &Session, jenis: String) -> Res<String> {
    hanya_manager(&session.user()?)?;
    let j = self::jenis(&jenis)?;
    crate::berkas::simpan_excel(k, &format!("Contoh {}", j.nama), &buat_contoh(j)?)
}

#[perintah]
pub fn impor_jenis() -> Vec<Value> {
    JENIS.iter().map(|j| json!({ "kunci": j.kunci, "nama": j.nama })).collect()
}

#[perintah]
pub fn impor_baca(session: &Session, jenis: String, path: String) -> Res<Value> {
    hanya_manager(&session.user()?)?;
    pratinjau(&jenis, &path)
}

#[perintah]
pub fn impor_proses(db: &Db, session: &Session, jenis: String, path: String, hapus_lama: bool, folder: Option<String>) -> Res<Value> {
    hanya_manager(&session.user()?)?;
    let user = session.user()?;
    let mut conn = db.lock()?;
    let f = match folder.as_deref().map(str::trim).filter(|f| !f.is_empty()) {
        Some(f) => std::path::PathBuf::from(f),
        None => folder_bawaan(&conn)?,
    };
    impor_dengan(&mut conn, Some(&user), &jenis, &path, hapus_lama, &f)
}

#[cfg(test)]
mod tests_peta {
    use super::*;

    fn teks(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn stokfisik_tidak_dipetakan_dua_kali() {
        let j = jenis("stokbarang").unwrap();
        let peta = petakan(j, &teks(&["Kode Barang", "Stok", "Stok Fisik"]));
        let fisik: Vec<_> = peta.iter().filter(|(n, _, _)| *n == "stokfisik").collect();
        assert_eq!(fisik.len(), 1);
        assert_eq!(fisik[0].2, 2, "judul stokfisik menang atas sinonim stok");
        assert_eq!(petakan(j, &teks(&["kodebarang", "Jumlah"])).iter().filter(|(n, _, _)| *n == "stokfisik").count(), 1);
    }

    #[test]
    fn judul_template_lama_dan_export_dikenali() {
        // Judul tiap lembar `Template Data.xls` aplikasi lama.
        for j in JENIS {
            let (judul, _) = contoh(j);
            let peta = petakan(j, &teks(judul));
            assert!(wajib_hilang(j, &peta).is_empty(), "{}", j.kunci);
            let lewat: Vec<_> = judul.iter().enumerate().filter(|(i, _)| !peta.iter().any(|p| p.2 == *i)).map(|(_, h)| *h).collect();
            let boleh: &[&str] = match j.kunci { "updatebarang" => &["STOKAWAL"], "stokbarang" => &["NAMA"], _ => &[] };
            assert_eq!(lewat, boleh, "{}", j.kunci);
        }
        // Export KasirJet sebelum versi ini memakai judul daftarnya.
        let peta = petakan(jenis("updatebarang").unwrap(), &teks(&["No", "Jenis", "Kode Brg.", "Nama Barang", "Hrg. Beli", "Status"]));
        assert_eq!(peta.iter().map(|p| p.0).collect::<Vec<_>>(), ["kodebarang", "namabarang", "jenis", "hrgbeli", "aktif"]);
    }

    #[test]
    fn lembar_dipilih_menurut_jenis_datanya() {
        let template = teks(&["Barang", "Kelompok", "Supplier"]);
        assert_eq!(pilih_lembar(jenis("pemasok").unwrap(), &template).unwrap(), "Supplier");
        assert_eq!(pilih_lembar(jenis("stokbarang").unwrap(), &template).unwrap(), "Barang");
        assert!(pilih_lembar(jenis("karyawan").unwrap(), &template).unwrap_err().contains("Karyawan"), "lembar Barang tidak dibaca sebagai karyawan");
        assert_eq!(pilih_lembar(jenis("karyawan").unwrap(), &teks(&["Sheet1", "Sheet2"])).unwrap(), "Sheet1");
    }

    #[test]
    fn contoh_file_bisa_langsung_diimpor() {
        for j in JENIS {
            let f = std::env::temp_dir().join(format!("kasirjet-contoh-{}-{}.xlsx", j.kunci, std::process::id()));
            std::fs::write(&f, buat_contoh(j).unwrap()).unwrap();
            let p = pratinjau(j.kunci, f.to_str().unwrap());
            let _ = std::fs::remove_file(&f);
            let p = p.unwrap();
            assert_eq!(p["jumlah"], 2, "{}", j.kunci);
            assert_eq!(p["baris"][0][0], contoh(j).1[0][0], "nol di depan kode tetap ada");
            assert!(p["wajib_hilang"].as_array().unwrap().is_empty() && p["tidak_dikenal"].as_array().unwrap().is_empty(), "{p}");
        }
    }

    #[test]
    fn harga_dan_margin_saling_cocok() {
        let lama = Lama { beli: 3200.0, jual: 4000.0, ..Default::default() };
        assert_eq!(hitung_harga(None, None, None, None, &lama), None);
        assert_eq!(hitung_harga(Some(3200.0), Some(4000.0), None, None, &Lama::default()), Some([3200.0, 4000.0, 25.0, 800.0]));
        assert_eq!(hitung_harga(Some(3300.0), None, None, None, &lama), Some([3300.0, 4000.0, 21.21, 700.0]), "harga jual tidak ikut berubah");
        assert_eq!(hitung_harga(Some(3300.0), None, Some(25.0), None, &lama), Some([3300.0, 4125.0, 25.0, 825.0]));
        assert_eq!(hitung_harga(None, None, None, Some(1000.0), &lama), Some([3200.0, 4200.0, 31.25, 1000.0]));
        assert_eq!(hitung_harga(None, Some(5000.0), Some(1.0), None, &lama), Some([3200.0, 5000.0, 56.25, 1800.0]), "harga jual menang atas margin");
    }
}
