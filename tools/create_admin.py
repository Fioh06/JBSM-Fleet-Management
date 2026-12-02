import argparse, os, sys
from pathlib import Path
BASE=Path(__file__).resolve().parents[1]
env=BASE/".env"
if env.exists():
    for line in env.read_text(encoding="utf-8").splitlines():
        line=line.strip()
        if line and not line.startswith("#") and "=" in line:
            k,v=line.split("=",1); os.environ.setdefault(k.strip(),v.strip().strip('"').strip("'"))
if os.getenv("DB_NAME", "") != "jbsm_app":
    print(
        "DIBATALKAN: DB_NAME tidak sesuai dengan database target.",
        file=sys.stderr
    )
    sys.exit(2)
try:
    import psycopg
    from django.contrib.auth.hashers import make_password
except Exception as e:
    print("Pastikan dependency terpasang (pip install -r requirements.txt):",e,file=sys.stderr);sys.exit(2)
parser=argparse.ArgumentParser(description="Buat akun admin hanya di database pengujian.")
parser.add_argument("--username",required=True);parser.add_argument("--name",required=True);parser.add_argument("--password",required=True)
args=parser.parse_args()
import re
if len(args.password)<10 or not re.search(r"[A-Z]",args.password) or not re.search(r"[a-z]",args.password) or not re.search(r"\d",args.password):
    print("Kata sandi minimal 10 karakter dan harus mengandung huruf besar, huruf kecil, dan angka.",file=sys.stderr);sys.exit(2)
conn=psycopg.connect(dbname=os.getenv("DB_NAME","jbsm_app"),user=os.getenv("DB_USER","postgres"),password=os.getenv("DB_PASSWORD",""),host=os.getenv("DB_HOST","127.0.0.1"),port=os.getenv("DB_PORT","5432"))
try:
    with conn.cursor() as cur:
        cur.execute("SELECT username FROM users WHERE username=%s",(args.username,))
        if cur.fetchone():
            print("Username sudah ada; tidak ada perubahan.");sys.exit(1)
        # Django hash is supported by Django; legacy PHP bcrypt users can continue to log in.
        # Import hasher without requiring a project setup by using the standard PBKDF2 format from Django.
        import hashlib, secrets, base64
        salt=secrets.token_urlsafe(12)
        digest=hashlib.pbkdf2_hmac("sha256",args.password.encode(),salt.encode(),600000)
        encoded=base64.b64encode(digest).decode().strip()
        hashed=f"pbkdf2_sha256$600000${salt}${encoded}"
        cur.execute("INSERT INTO users(username,password,name,role,is_active) VALUES(%s,%s,%s,'admin',1)",(args.username,hashed,args.name))
    conn.commit()
    print(f"Akun admin {args.username} dibuat di jbsm_app.")
finally: conn.close()
