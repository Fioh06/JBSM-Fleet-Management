"""Atur ulang kata sandi satu akun (disimpan terenkripsi).

Contoh (dari folder proyek):
    python tools/reset_password.py --username admin --password PasswordBaru123

Memakai pengaturan DB_* dari berkas .env. Hanya mengubah kata sandi akun yang disebut.
"""
import argparse, os, sys
from pathlib import Path
BASE = Path(__file__).resolve().parents[1]
env = BASE / ".env"
if env.exists():
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
parser = argparse.ArgumentParser(description="Atur ulang kata sandi akun.")
parser.add_argument("--username", required=True)
parser.add_argument("--password", required=True)
args = parser.parse_args()
import re
if len(args.password) < 10 or not re.search(r"[A-Z]", args.password) or not re.search(r"[a-z]", args.password) or not re.search(r"\d", args.password):
    print("Kata sandi minimal 10 karakter dan harus mengandung huruf besar, huruf kecil, dan angka.", file=sys.stderr); sys.exit(2)
from django.conf import settings
settings.configure(PASSWORD_HASHERS=["django.contrib.auth.hashers.PBKDF2PasswordHasher"])
from django.contrib.auth.hashers import make_password
import psycopg
conn = psycopg.connect(dbname=os.getenv("DB_NAME", ""), user=os.getenv("DB_USER", "postgres"),
                       password=os.getenv("DB_PASSWORD", ""), host=os.getenv("DB_HOST", "127.0.0.1"),
                       port=os.getenv("DB_PORT", "5432"))
with conn, conn.cursor() as cur:
    cur.execute("UPDATE users SET password=%s, updated_at=CURRENT_TIMESTAMP WHERE username=%s",
                (make_password(args.password), args.username))
    if cur.rowcount == 0:
        print("Username tidak ditemukan; tidak ada perubahan.", file=sys.stderr); sys.exit(1)
print(f"Kata sandi akun '{args.username}' berhasil diatur ulang.")
