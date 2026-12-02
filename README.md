# README Keamanan & Deployment — JBSM Fleet

Dokumen ini menjelaskan:
1. Perbaikan keamanan yang sudah diterapkan.
2. Hal yang **wajib Anda ubah manual** (secret, password database, domain, HTTPS).
3. Cara memindahkan proyek dari lokal ke GitHub lalu ke VPS.
4. Penjelasan `.env`, `settings.py`, database lokal vs VPS.

> Jangan pernah menaruh password, secret key, atau isi `.env` asli di GitHub, screenshot, chat, atau dokumen ini.

---

## 1. Ringkasan perbaikan yang sudah dilakukan

### Backend
- `DEBUG` default aman (`0`), `SECRET_KEY` wajib diisi dan minimal 50 karakter acak.
- Security header: CSP, HSTS (opsional), `X-Frame-Options`, nosniff, referrer policy, COOP/CORP.
- Login memakai cookie **HttpOnly** `jbsm_access` + CSRF cookie `jbsm_csrf`; token tidak lagi dikirim lewat URL atau disimpan di `localStorage`.
- Logout sekarang memanggil server dan menaikkan `auth_version`, sehingga token lama langsung tidak berlaku.
- Ganti password juga menaikkan `auth_version`, sehingga sesi lain logout otomatis.
- Rate limit login disimpan di tabel PostgreSQL `login_attempts`, bukan cache per-proses.
- Password baru minimal 10 karakter, harus ada huruf besar, huruf kecil, dan angka.
- IDOR maintenance ditutup: sopir hanya bisa membuka maintenance milik truknya.
- Pimpinan dibuat benar-benar read-only untuk status keluhan.
- `/health` tidak lagi membocorkan error database.
- `/diagnostics` tidak lagi membocorkan nama/host database.
- Path traversal `frontend/` dan `source/` diperbaiki dengan pengecekan path relatif.
- Upload memakai allowlist ekstensi + validasi isi file (magic bytes), bukan hanya blocklist.
- File upload disimpan dengan nama acak dan nama asli dibersihkan.
- Log keamanan ditulis ke `logs/jbsm.log` (rotating).
- Dukungan Sentry opsional lewat `SENTRY_DSN`.

### Frontend
- Tidak ada lagi `jbsm-access-token` di `localStorage`.
- URL file tidak lagi memakai `?access_token=`.
- Request API memakai cookie sesi + header `X-CSRF-Token`.
- Beberapa titik XSS pada `innerHTML` diperbaiki dengan escaping.
- CDN Chart.js, ExcelJS, jsPDF, dan jsPDF-AutoTable memakai SRI.
- Cache JS dinaikkan ke `?v=20261116-security`.

### Database
- Migration baru: `database/migrations/20261116_security_hardening.sql`
  - menambah `users.auth_version`
  - membuat tabel `login_attempts`

---

## 2. Yang wajib Anda ubah manual

### 2.1 File `.env` (di root proyek)

Lokasi: `D:\laragon\www\jbsm_django\.env`

| Baris | Key | Ganti menjadi | Keterangan |
|---:|---|---|---|
| 1 | `DB_NAME` | `jbsm_app` | Nama database. Harus ada di `DJANGO_ALLOWED_DB_NAMES`. |
| 3 | `DB_PASSWORD` | password baru yang kuat | Jangan pakai password lama yang pernah tampil di chat/log. |
| 6 | `DJANGO_SECRET_KEY` | hasil generate 64+ karakter | Lihat perintah di bawah. |
| 7 | `DJANGO_DEBUG` | `1` untuk lokal, `0` untuk VPS | Jangan `1` di produksi. |
| 8 | `DJANGO_ALLOWED_HOSTS` | `127.0.0.1,localhost` di lokal; `domainanda.com,IP_VPS` di VPS | Pisahkan dengan koma. |

Tambahkan juga baris berikut di `.env` VPS:

```env
DJANGO_CSRF_TRUSTED_ORIGINS=https://domainanda.com
DJANGO_SECURE_SSL_REDIRECT=1
# Aktifkan HSTS setelah HTTPS stabil. Jangan langsung preload.
DJANGO_SECURE_HSTS_SECONDS=0
DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS=0
DJANGO_SECURE_HSTS_PRELOAD=0
DJANGO_BEHIND_PROXY=1
DJANGO_COOKIE_SECURE=1
DB_SSLMODE=prefer
SENTRY_DSN=
```

Untuk lokal HTTP, biarkan:

```env
DJANGO_SECURE_SSL_REDIRECT=0
DJANGO_SECURE_HSTS_SECONDS=0
DJANGO_BEHIND_PROXY=0
DJANGO_COOKIE_SECURE=
```

`DJANGO_COOKIE_SECURE=` kosong berarti mengikuti `DEBUG` (lokal `0`/false, produksi `1`/true).

Generate secret key baru:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

Copy hasilnya ke `.env` baris `DJANGO_SECRET_KEY=...`.

> Catatan: pada proses hardening ini `DJANGO_SECRET_KEY` lokal sudah dirotasi. Semua sesi login lama otomatis tidak berlaku; login ulang setelah server dijalankan.

### 2.2 File `jbsm_project/settings.py`

**File ini tetap di-push ke GitHub.** Tidak ada secret asli di dalamnya; semua dibaca dari `.env`.

| Baris | Bagian | Yang dilakukan |
|---:|---|---|
| 28 | `SECRET_KEY = os.getenv(...)` | Jangan hardcode secret di sini. Isi nilainya di `.env`. |
| 35 | `DEBUG = env_bool(...)` | Tidak perlu diubah; nilainya dari `.env`. |
| 36 | `ALLOWED_HOSTS` | Tidak perlu diubah; nilainya dari `.env`. |
| 67 | `DB_NAME` | Tidak perlu diubah; nilainya dari `.env`. |
| 84 | `PASSWORD` | Tidak perlu diubah; nilainya dari `.env`. |
| 109-125 | Security/HTTPS/cookie | Tidak perlu diubah; atur lewat `.env`. |
| 135 | `LOGGING` | Log ke `logs/jbsm.log`. |
| 159 | `SENTRY_DSN` | Opsional; isi di `.env` jika memakai Sentry. |

Jika Anda mengubah secret langsung di `settings.py`, secret itu akan ikut ke GitHub. **Jangan.**

### 2.3 Password database

Ganti password user PostgreSQL, lalu sesuaikan `.env` baris 3.

Contoh di PostgreSQL:

```sql
ALTER USER postgres WITH PASSWORD 'PASSWORD_BARU_YANG_KUAT';
```

Untuk produksi, jangan memakai user `postgres`. Buat user khusus:

```sql
CREATE DATABASE jbsm_app;
CREATE USER jbsm_app_user WITH PASSWORD 'PASSWORD_BARU_YANG_KUAT';
GRANT CONNECT ON DATABASE jbsm_app TO jbsm_app_user;
\c jbsm_app
GRANT USAGE, CREATE ON SCHEMA public TO jbsm_app_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO jbsm_app_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO jbsm_app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO jbsm_app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO jbsm_app_user;
```

Lalu di `.env` VPS:

```env
DB_USER=jbsm_app_user
DB_PASSWORD=PASSWORD_BARU_YANG_KUAT
```

### 2.4 Password akun aplikasi

Ganti password akun admin/pimpinan/sopir yang masih default atau pernah bocor.

Lewat aplikasi: menu **Pengaturan → Akun**, atau lewat tool:

```powershell
python tools/reset_password.py --username admin@jbsm --password "GANTI_PASSWORD_ANDA_123"
```

Aturan password baru: minimal 10 karakter, ada huruf besar, huruf kecil, dan angka.

### 2.5 Jalankan migration keamanan

Untuk database yang sudah ada:

```powershell
psql -U postgres -d jbsm_app -f database/migrations/20261116_security_hardening.sql
```

Atau lewat Django shell:

```powershell
python manage.py shell -c "from django.db import connection; from pathlib import Path; sql=Path('database/migrations/20261116_security_hardening.sql').read_text(encoding='utf-8'); cur=connection.cursor(); [cur.execute(s.strip()) for s in sql.split(';') if s.strip()]; connection.commit(); print('ok')"
```

---

## 3. `.env` tidak boleh di-push. Harus dipindah ke mana?

**Tetap paling aman di root proyek**, satu folder dengan `manage.py`:

```text
jbsm_django/
  manage.py
  .env              <-- jangan di-commit
  .env.example      <-- aman di-commit
  jbsm_project/
  fleet_api/
```

`settings.py` membaca `BASE_DIR / ".env"` secara default. Jadi kalau `.env` dipindah ke folder lain, **tidak otomatis terbaca**.

Kalau memang ingin memindahkan, set `JBSM_ENV_FILE`:

```env
JBSM_ENV_FILE=D:\laragon\www\jbsm_django\.env
```

atau path relatif terhadap root proyek:

```env
JBSM_ENV_FILE=config/.env
```

Jangan menaruh `.env` di folder yang bisa diakses publik seperti `frontend/`, `source/`, `uploads/`, atau `staticfiles/`.

### Apakah `.env` lokal dipakai di VPS?

Tidak. Lokal dan VPS punya `.env` masing-masing:

- Lokal: `D:\laragon\www\jbsm_django\.env`
- VPS: `/var/www/jbsm_django/.env`

Database lokal juga **tidak otomatis** dipakai di VPS. Di VPS Anda membuat database PostgreSQL baru (atau menghubungkan ke database remote). Kalau ingin data lokal pindah ke VPS, lakukan dump/restore:

```powershell
# di lokal
pg_dump -U postgres -d jbsm_app -Fc -f jbsm_app.dump
```

```bash
# copy ke VPS, lalu
pg_restore -U jbsm_app_user -d jbsm_app --clean --if-exists jbsm_app.dump
```

Aplikasi ini **tidak memakai API key pihak ketiga**. Yang perlu dibuat di VPS adalah:
- password database VPS,
- `DJANGO_SECRET_KEY` VPS,
- password akun aplikasi,
- domain/HTTPS.

Kalau nanti menambah layanan eksternal (misalnya email, WhatsApp, maps), buat API key terpisah di VPS. Jangan memakai key lokal.

---

## 4. Apakah `settings.py` di-push ke GitHub?

**Ya.** `settings.py` adalah kode aplikasi dan harus ikut repo. Yang tidak boleh ikut adalah `.env`.

Prinsipnya:

```text
settings.py  -> dibaca GitHub, berisi os.getenv(...)
.env         -> tidak dibaca GitHub, berisi nilai secret asli
```

Jadi `SECRET_KEY` **tidak ditulis di `settings.py`**. Nilainya ada di `.env`:

```python
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "").strip()
```

---

## 5. Langkah lokal (sebelum push)

1. Pastikan `.env` lokal sudah benar.
2. Install dependency:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

3. Jalankan pengecekan:

```powershell
.\.venv\Scripts\python.exe manage.py check
```

4. Siapkan database dan migration:

```powershell
psql -U postgres -d jbsm_app -f database/postgresql/schema.sql
psql -U postgres -d jbsm_app -f database/postgresql/seed.sql
psql -U postgres -d jbsm_app -f database/migrations/20261116_security_hardening.sql
psql -U postgres -d jbsm_app -f database/django-extra-schema.sql
```

5. Buat admin jika belum ada:

```powershell
python tools/create_admin.py --username admin@jbsm --name "Admin JBSM" --password "GANTI_PASSWORD_ANDA_123"
```

6. Jalankan server:

```powershell
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8765
```

7. Uji:
- login/logout admin, pimpinan, sopir;
- buka detail maintenance sebagai sopir lain (harus 403);
- pimpinan tidak bisa ubah status keluhan;
- upload file `.html` atau file `.png` palsu (harus ditolak);
- DevTools → Application → Cookies: `jbsm_access` harus **HttpOnly**;
- URL file tidak boleh mengandung `access_token`.

---

## 6. Push ke GitHub

Di folder proyek:

```powershell
git init
git add .
git status
```

**Sebelum commit, pastikan `.env` tidak muncul di `git status`.** `.gitignore` sudah mengabaikan `.env`, `.venv/`, `uploads/`, `staticfiles/`, `logs/`, dan `*.log`.

Jika `.env` terlanjur masuk:

```powershell
git rm --cached .env
```

Jika `.env` sudah pernah ter-push ke GitHub, hapus dari history (misalnya dengan `git filter-repo` atau BFG), lalu **rotate semua secret** karena sudah dianggap bocor.

Commit dan push:

```powershell
git add .
git commit -m "Security hardening and deployment docs"
git branch -M main
git remote add origin https://github.com/USERNAME/NAMA_REPO.git
git push -u origin main
```

Gunakan repo **private** minimal sampai aplikasi stabil.

---

## 7. Deploy ke VPS

Contoh Ubuntu/Debian + PostgreSQL + Gunicorn + Nginx.

### 7.1 Paket dasar

```bash
sudo apt update
sudo apt install -y python3 python3-venv python3-pip postgresql nginx certbot python3-certbot-nginx git
```

### 7.2 User aplikasi dan folder

```bash
sudo adduser --system --group --home /var/www/jbsm_django jbsm
sudo mkdir -p /var/www/jbsm_django
sudo chown -R jbsm:jbsm /var/www/jbsm_django
```

Clone repo:

```bash
sudo -u jbsm git clone https://github.com/USERNAME/NAMA_REPO.git /var/www/jbsm_django
cd /var/www/jbsm_django
```

### 7.3 Virtualenv dan dependency

```bash
sudo -u jbsm python3 -m venv .venv
sudo -u jbsm .venv/bin/pip install --upgrade pip
sudo -u jbsm .venv/bin/pip install -r requirements.txt
```

### 7.4 Database VPS

```bash
sudo -u postgres psql
```

Jalankan SQL pembuatan database/user dari bagian 2.3, lalu:

```bash
sudo -u postgres psql -d jbsm_app -f database/postgresql/schema.sql
sudo -u postgres psql -d jbsm_app -f database/postgresql/seed.sql
sudo -u postgres psql -d jbsm_app -f database/migrations/20261116_security_hardening.sql
sudo -u postgres psql -d jbsm_app -f database/django-extra-schema.sql
```

Buat admin:

```bash
sudo -u jbsm .venv/bin/python tools/create_admin.py --username admin@jbsm --name "Admin JBSM" --password "GANTI_PASSWORD_ANDA_123"
```

### 7.5 `.env` VPS

```bash
sudo -u jbsm nano /var/www/jbsm_django/.env
sudo chmod 600 /var/www/jbsm_django/.env
```

Isi minimal:

```env
DB_NAME=jbsm_app
DB_USER=jbsm_app_user
DB_PASSWORD=PASSWORD_DATABASE_VPS
DB_HOST=127.0.0.1
DB_PORT=5432
DB_SSLMODE=prefer

DJANGO_SECRET_KEY=HASIL_GENERATE_64_KARAKTER
DJANGO_DEBUG=0
DJANGO_ALLOWED_HOSTS=domainanda.com,IP_VPS
DJANGO_CSRF_TRUSTED_ORIGINS=https://domainanda.com
DJANGO_SECURE_SSL_REDIRECT=1
# Aktifkan HSTS setelah HTTPS stabil. Jangan langsung preload.
DJANGO_SECURE_HSTS_SECONDS=0
DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS=0
DJANGO_SECURE_HSTS_PRELOAD=0
DJANGO_BEHIND_PROXY=1
DJANGO_COOKIE_SECURE=1
```

### 7.6 Gunicorn

Buat `/etc/systemd/system/jbsm.service`:

```ini
[Unit]
Description=JBSM Fleet Django
After=network.target

[Service]
User=jbsm
Group=www-data
WorkingDirectory=/var/www/jbsm_django
EnvironmentFile=/var/www/jbsm_django/.env
RuntimeDirectory=jbsm
ExecStart=/var/www/jbsm_django/.venv/bin/gunicorn \
  --workers 3 \
  --bind unix:/run/jbsm/jbsm.sock \
  jbsm_project.wsgi:application
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Aktifkan:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now jbsm
sudo systemctl status jbsm
```

### 7.7 Nginx + HTTPS

Buat `/etc/nginx/sites-available/jbsm`:

```nginx
server {
    listen 80;
    server_name domainanda.com;

    client_max_body_size 55M;

    location /static/ {
        alias /var/www/jbsm_django/staticfiles/;
        expires 7d;
        add_header Cache-Control "public";
    }

    location / {
        proxy_pass http://unix:/run/jbsm/jbsm.sock;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Aktifkan dan pasang HTTPS:

```bash
sudo ln -s /etc/nginx/sites-available/jbsm /etc/nginx/sites-enabled/jbsm
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d domainanda.com
```

Setelah HTTPS aktif, pastikan `.env` berisi `DJANGO_SECURE_SSL_REDIRECT=1`, lalu restart:

```bash
sudo systemctl restart jbsm
```

### 7.8 Static files dan pengecekan

```bash
sudo -u jbsm .venv/bin/python manage.py collectstatic --noinput
sudo -u jbsm .venv/bin/python manage.py check --deploy
sudo systemctl restart jbsm
```

`check --deploy` akan memberi warning jika masih ada setting produksi yang kurang. Jangan abaikan warning HSTS/HTTPS/secret.

---

## 8. Checklist setelah deploy

- [ ] `https://domainanda.com/api/v1/health` → `{"status":"ok","database":"ok"}`.
- [ ] Login berhasil dan cookie `jbsm_access` **HttpOnly**.
- [ ] Logout lalu `/api/v1/auth/me` mengembalikan 401.
- [ ] Tidak ada token di URL atau `localStorage`.
- [ ] Pimpinan tidak bisa mengubah status keluhan.
- [ ] Sopir tidak bisa membuka maintenance truk lain.
- [ ] Upload `.html`, `.svg`, `.js`, atau file palsu ditolak.
- [ ] `logs/jbsm.log` terisi dan permission aman.
- [ ] Backup database terjadwal.
- [ ] `DEBUG=0`, `SECRET_KEY` baru, password database baru.
- [ ] `manage.py check --deploy` sudah dijalankan.

---

## 9. Troubleshooting

### Login berhasil tetapi langsung kembali ke halaman login
Biasanya cookie `Secure` dikirim di HTTP. Di lokal HTTP set `DJANGO_COOKIE_SECURE=0` atau kosongkan; di VPS gunakan HTTPS dan `DJANGO_COOKIE_SECURE=1`.

### 403 “validasi keamanan (CSRF) gagal”
- Pastikan browser menerima cookie `jbsm_csrf`.
- Pastikan request berasal dari origin yang sama.
- Hapus cookie lama, lalu login ulang.
- Jangan membuka frontend dari `file://`; gunakan `http://127.0.0.1:8765`.

### `ImproperlyConfigured: DJANGO_SECRET_KEY wajib diisi`
Isi `.env` baris `DJANGO_SECRET_KEY` dengan hasil generate. Jangan pakai placeholder `.env.example`.

### `column "auth_version" does not exist`
Jalankan `database/migrations/20261116_security_hardening.sql`.

### `relation "login_attempts" does not exist`
Jalankan migration yang sama.

### File upload valid ditolak
Pastikan ekstensi dan isi file cocok. Yang diizinkan: JPG/JPEG, PNG, GIF, WEBP, PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, MP4/M4V/MOV, WEBM, TXT, CSV.

### Chart/export tidak muncul
Cek console browser. CSP mengizinkan `cdnjs.cloudflare.com`, dan script CDN memakai SRI. Jika CDN diblokir jaringan, host file tersebut sendiri atau sesuaikan CSP.

---

## 10. File penting yang berubah

- `jbsm_project/settings.py`
- `jbsm_project/middleware.py`
- `jbsm_project/urls.py`
- `fleet_api/views.py`
- `frontend/js/api.js`
- `frontend/js/crud.js`
- `frontend/js/details.js`
- `frontend/js/reports.js`
- `templates/index.html`
- `.env.example`
- `.gitignore`
- `requirements.txt`
- `database/postgresql/schema.sql`
- `database/migrations/20261116_security_hardening.sql`
- `tools/create_admin.py`
- `tools/reset_password.py`
- `README.md`
