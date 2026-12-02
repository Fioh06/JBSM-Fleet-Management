"""Cek (hanya membaca, tidak mengubah data) akun yang kata sandinya belum tersimpan dalam bentuk terenkripsi.

Jalankan dari folder proyek:  python tools/cek_password_teks_biasa.py
Memakai pengaturan DB_* dari berkas .env. Tidak menampilkan kata sandi, hanya username.
"""
import os, sys
from pathlib import Path
BASE = Path(__file__).resolve().parents[1]
env = BASE / ".env"
if env.exists():
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
import psycopg
conn = psycopg.connect(dbname=os.getenv("DB_NAME", ""), user=os.getenv("DB_USER", "postgres"),
                       password=os.getenv("DB_PASSWORD", ""), host=os.getenv("DB_HOST", "127.0.0.1"),
                       port=os.getenv("DB_PORT", "5432"))
HASHED = ("pbkdf2_", "argon2$", "bcrypt$", "$2")
with conn, conn.cursor() as cur:
    cur.execute("SELECT username, role, password FROM users ORDER BY username")
    rows = cur.fetchall()
plain = [(u, r) for u, r, p in rows if not str(p or "").startswith(HASHED)]
print(f"Total akun: {len(rows)}")
if plain:
    print(f"PERHATIAN: {len(plain)} akun masih memakai kata sandi teks biasa:")
    for u, r in plain:
        print(f"  - {u} ({r})")
    print("Minta pemilik akun login sekali (otomatis terenkripsi) atau ubah kata sandinya lewat menu akun.")
else:
    print("Aman: semua kata sandi sudah tersimpan terenkripsi.")
