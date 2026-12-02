# JBSM Fleet Management

Sistem monitoring dan pemeliharaan armada berbasis web untuk **PT. Justin Bintang Samudera Mandiri (JBSM)**. Aplikasi ini membantu pencatatan kondisi truk, pelaporan keluhan sopir, pengelolaan maintenance, laporan sparepart, dokumentasi, dan pemantauan performa armada oleh pimpinan.

---

## 1. Tentang Aplikasi

JBSM Fleet Management digunakan untuk:

- Mendata armada dan sopir.
- Mencatat pemeriksaan kondisi truk sebelum beroperasi (P2H).
- Menerima laporan keluhan dari sopir.
- Mengelola proses maintenance dari keluhan sampai selesai.
- Mencatat sparepart yang dibeli dan digunakan.
- Membuat laporan maintenance, kerusakan, sparepart, dan armada.
- Menampilkan ringkasan kondisi armada untuk pimpinan.
- Menyimpan dokumentasi foto dan nota dalam satu tempat.

Aplikasi memiliki tiga peran pengguna:

| Peran | Fungsi utama |
|---|---|
| Admin | Mengelola data armada, sopir, keluhan, maintenance, laporan, dan pengaturan |
| Sopir | Mengisi P2H, melaporkan keluhan, melihat truk, dan menyelesaikan maintenance |
| Pimpinan | Melihat dashboard ringkasan, laporan, dan kondisi armada |

---

## 2. Alur Sistem

Alur utama aplikasi:

```text
Admin mendata armada dan sopir
        |
        v
Sopir mengisi P2H sebelum bertugas
        |
        v
Sopir melaporkan keluhan kerusakan
        |
        v
Admin memeriksa keluhan
        |
        v
Admin membuat maintenance
        |
        v
Sopir / teknisi mengerjakan maintenance
        |
        v
Sopir menyelesaikan maintenance + upload foto sesudah
        |
        v
Status maintenance dan keluhan menjadi selesai
        |
        v
Data masuk ke laporan, dokumentasi, dan prediksi biaya
        |
        v
Pimpinan melihat dashboard dan laporan
```

### Alur maintenance

1. Sopir mengirim keluhan melalui menu **Laporkan Keluhan**.
2. Admin membuka menu **Keluhan**, lalu memeriksa detail keluhan.
3. Admin membuat maintenance dari keluhan tersebut.
4. Admin mencatat sparepart yang dibeli, jumlah terpakai, harga aktual, supplier, dan nota.
5. Sopir atau teknisi mengerjakan maintenance.
6. Sopir menyelesaikan maintenance dan mengunggah foto kondisi setelah perbaikan.
7. Status maintenance berubah menjadi **Selesai**, dan keluhan terkait ikut selesai.
8. Data maintenance masuk ke laporan dan perhitungan prediksi biaya.

### Alur prediksi biaya

Prediksi biaya maintenance dihitung dari **riwayat biaya maintenance internal**. Data yang diimpor dari laporan mitra hanya masuk ke Laporan Sparepart dan tidak dipakai untuk prediksi.

Prediksi membutuhkan riwayat biaya minimal 3 bulan per unit. Akurasi baru dapat diuji setelah tersedia minimal 6 bulan data.

---

## 3. Fitur per Peran

### Admin

- **Dashboard**: ringkasan jumlah armada, kondisi, maintenance, keluhan, dan perkiraan biaya.
- **Data Armada**: tambah, edit, hapus, import, dan melihat detail truk.
- **Data Sopir**: tambah, edit, hapus, dan menghubungkan sopir dengan truk.
- **Keluhan**: melihat keluhan masuk, detail, foto, dan mengubah status.
- **Maintenance**: membuat maintenance, mencatat sparepart, biaya, nota, dan status.
- **Prediksi**: melihat perkiraan biaya maintenance per unit.
- **Laporan**: laporan maintenance, kerusakan, sparepart, dan armada; import CSV mitra; export Excel/PDF; print.
- **Dokumentasi**: melihat arsip foto dan dokumen.
- **Pengaturan**: mengelola akun, kontak darurat, dan pengaturan aplikasi.

### Sopir

- **Dashboard**: melihat truk yang ditugaskan dan status P2H hari ini.
- **Truk Saya**: melihat detail truk dan riwayat.
- **P2H**: mengisi pemeriksaan kondisi truk sebelum beroperasi.
- **Laporkan Keluhan**: mengirim keluhan beserta foto/video.
- **Riwayat**: melihat riwayat keluhan, maintenance, dan log KM.
- **Maintenance**: menyelesaikan maintenance dan mengunggah foto sesudah.

### Pimpinan

- **Dashboard Pimpinan**: fleet availability, total maintenance, biaya maintenance, perkiraan biaya bulan depan, sparepart paling sering diganti, truk paling sering diperbaiki, tren maintenance, dan truk yang perlu perhatian.
- **Data Armada**: melihat daftar armada.
- **Maintenance**: melihat riwayat maintenance.
- **Prediksi**: melihat perkiraan biaya.
- **Laporan**: melihat dan mengekspor laporan.
- **Dokumentasi**: melihat arsip dokumentasi.

Pimpinan bersifat **read-only** dan tidak dapat mengubah data.

---

## 4. Teknologi yang Digunakan

- **Backend**: Django 5.2
- **Database**: PostgreSQL
- **Frontend**: HTML, CSS, JavaScript
- **Chart**: Chart.js
- **Autentikasi**: cookie HttpOnly + CSRF token
- **Password**: hashing Django (PBKDF2) dan dukungan bcrypt untuk akun lama
- **Deployment**: Gunicorn + Nginx (opsional untuk VPS)

---

## 5. Struktur Proyek

```text
jbsm_django/
├── fleet_api/              # logika backend, API, dan prediksi
├── frontend/               # CSS, JavaScript, dan aset frontend
├── jbsm_project/           # konfigurasi Django
├── templates/              # halaman HTML Django
├── database/               # skema dan migration PostgreSQL
├── tools/                  # utilitas admin
├── source/                 # gambar/aset
├── manage.py
├── requirements.txt
├── .env.example
└── README.md
```

---

## 6. Cara Menjalankan Aplikasi

### Prasyarat

- Python 3.10 atau lebih baru
- PostgreSQL
- Git
- PowerShell / terminal

### 6.1 Clone repository

```powershell
git clone https://github.com/Fioh06/JBSM-Fleet-Management.git
cd JBSM-Fleet-Management
```

### 6.2 Buat virtual environment

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

### 6.3 Install dependency

```powershell
pip install -r requirements.txt
```

### 6.4 Buat file `.env`

Copy `.env.example` menjadi `.env`:

```powershell
Copy-Item .env.example .env
```

Isi `.env`:

```env
DB_NAME=jbsm_app
DB_USER=postgres
DB_PASSWORD=password_database_anda
DB_HOST=127.0.0.1
DB_PORT=5432

DJANGO_SECRET_KEY=hasil_generate_secret
DJANGO_DEBUG=1
DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost
```

Generate `DJANGO_SECRET_KEY`:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

> `.env` tidak disertakan di GitHub karena berisi password dan secret. Setiap komputer/VPS harus membuat `.env` sendiri.

### 6.5 Siapkan database

Buat database:

```sql
CREATE DATABASE jbsm_app;
```

Jalankan skema:

```powershell
psql -U postgres -d jbsm_app -f database/postgresql/schema.sql
psql -U postgres -d jbsm_app -f database/postgresql/seed.sql
psql -U postgres -d jbsm_app -f database/migrations/20261116_security_hardening.sql
```

Tabel P2H, partner sparepart, dan tabel tambahan lain dibuat otomatis oleh aplikasi saat pertama kali digunakan.

### 6.6 Buat akun admin pertama

```powershell
python tools/create_admin.py --username admin@jbsm --name "Admin JBSM" --password "GANTI_PASSWORD_ANDA_123"
```

Ganti password contoh dengan password kuat sendiri.

### 6.7 Jalankan server

```powershell
python manage.py check
python manage.py runserver
```

Buka:

```text
http://127.0.0.1:8000
```

---

## 7. Tutorial Penggunaan Singkat

### 7.1 Login

1. Buka aplikasi.
2. Masukkan username dan password.
3. Klik **Masuk**.
4. Sistem akan menampilkan menu sesuai peran.

### 7.2 Admin: menyiapkan data awal

1. Buka **Data Armada**.
2. Klik **+ Tambah Armada**.
3. Isi nomor unit, nomor polisi, tipe, kapasitas, tahun, dan KM.
4. Simpan.
5. Buka **Data Sopir**.
6. Tambahkan sopir dan hubungkan dengan truk.
7. Buat akun sopir/pimpinan melalui **Pengaturan → Akun**.

### 7.3 Sopir: mengisi P2H

1. Login sebagai sopir.
2. Buka **Truk Saya** atau menu P2H.
3. Periksa kondisi ban, rem, lampu, klakson, oli, coolant, kebocoran, dan kabin.
4. Isi catatan jika ada temuan.
5. Simpan P2H.

### 7.4 Sopir: melaporkan keluhan

1. Buka **Laporkan Keluhan**.
2. Isi KM, judul keluhan, deskripsi, tingkat kondisi, dan lokasi.
3. Lanjut ke langkah foto.
4. Upload foto/video kerusakan jika ada.
5. Periksa ringkasan.
6. Klik **Kirim Keluhan**.

### 7.5 Admin: menangani keluhan

1. Buka **Keluhan**.
2. Pilih keluhan yang masuk.
3. Periksa detail dan foto.
4. Buat maintenance dari keluhan tersebut.
5. Isi jenis maintenance, pelaksana, kerusakan, tindakan, sparepart, dan nota.
6. Simpan maintenance.

### 7.6 Sopir: menyelesaikan maintenance

1. Buka menu maintenance yang ditugaskan.
2. Upload foto kondisi setelah perbaikan.
3. Isi hasil perbaikan.
4. Klik **Kirim & Selesaikan**.
5. Status maintenance dan keluhan terkait menjadi selesai.

### 7.7 Admin: laporan dan import sparepart

1. Buka **Laporan**.
2. Pilih jenis laporan:
   - Laporan Maintenance
   - Laporan Kerusakan
   - Laporan Sparepart & Pengadaan
   - Laporan Armada
3. Atur tanggal, status, dan cakupan unit.
4. Klik **Terapkan**.
5. Gunakan **Export Excel**, **Export PDF**, atau **Print**.
6. Untuk data mitra, klik **Unduh Template CSV**, isi sesuai format, lalu **Import Data**.

### 7.8 Pimpinan: melihat dashboard

1. Login sebagai pimpinan.
2. Buka **Dashboard**.
3. Pilih periode: 6 bulan, 3 bulan, bulan ini, atau semua data.
4. Lihat KPI, grafik sparepart, truk paling sering diperbaiki, tren maintenance, dan biaya per truk.
5. Buka **Laporan** untuk melihat detail.

---

## 8. Format Import CSV Laporan Mitra

Template dapat diunduh dari halaman **Laporan → Unduh Template CSV**.

Kolom:

```text
Tanggal, Nomor Unit, Nama Sopir, Nomor Polisi, Jenis Mobil, Kapasitas,
Nama Barang, Jumlah, Satuan, Harga Satuan, Supplier, Keterangan
```

Contoh:

```csv
Tanggal,Nomor Unit,Nama Sopir,Nomor Polisi,Jenis Mobil,Kapasitas,Nama Barang,Jumlah,Satuan,Harga Satuan,Supplier,Keterangan
2026-01-15,TRUK-001,Budi Santoso,KT 1234 AB,Truck Tangki 5000,5000,Filter Oli,2,pcs,125000,Toko A,Bukti pembelian sparepart
```

Catatan:

- File harus **CSV UTF-8**.
- Baris identik akan dilewati saat import ulang.
- Data mitra hanya masuk ke Laporan Sparepart, bukan prediksi biaya.

---

## 9. Keamanan

- Password disimpan dalam bentuk hash, bukan teks biasa.
- Login memakai cookie HttpOnly dan CSRF token.
- Setiap peran memiliki hak akses berbeda.
- Upload file divalidasi berdasarkan ekstensi dan isi file.
- `.env`, `uploads/`, dan `logs/` tidak disertakan di repository.
- Login dibatasi setelah beberapa percobaan gagal.

Untuk deployment produksi, gunakan HTTPS, `DEBUG=0`, password database yang kuat, dan `DJANGO_SECRET_KEY` baru.

---

## 10. Troubleshooting

### `DJANGO_SECRET_KEY wajib diisi`

Isi `.env`:

```env
DJANGO_SECRET_KEY=hasil_generate_secret
```

Generate dengan:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

### Gagal koneksi database

Periksa:

- PostgreSQL sudah berjalan.
- `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, dan `DB_PORT` di `.env` benar.
- Database `jbsm_app` sudah dibuat.

### Tabel `login_attempts` atau `auth_version` tidak ada

Jalankan:

```powershell
psql -U postgres -d jbsm_app -f database/migrations/20261116_security_hardening.sql
```

### Halaman tidak muncul setelah login

- Pastikan server berjalan.
- Buka `http://127.0.0.1:8000`, bukan `file://`.
- Cek console browser untuk error JavaScript.

---

## 11. Catatan untuk Penguji

- Gunakan akun admin untuk menyiapkan data awal.
- Gunakan akun sopir untuk mencoba P2H dan pelaporan keluhan.
- Gunakan akun pimpinan untuk melihat dashboard dan laporan.
- Data contoh tidak disertakan. Database awal hanya berisi kategori kerusakan.
- Untuk melihat prediksi, diperlukan riwayat maintenance minimal 3 bulan per unit.
- Import CSV mitra tidak memengaruhi prediksi biaya.

---

## 12. Repository

```text
https://github.com/Fioh06/JBSM-Fleet-Management
```

Repository bersifat private. Jika diperlukan untuk penilaian, undang penguji sebagai collaborator atau sesuaikan visibilitas repository.
