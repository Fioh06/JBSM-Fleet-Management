import os, json, re, uuid, mimetypes, zipfile, io, hashlib, logging, secrets
from pathlib import Path
from datetime import date, datetime
from decimal import Decimal
from django.conf import settings
from django.http import JsonResponse, HttpResponse, FileResponse
from django.views.decorators.csrf import csrf_exempt
from django.db import connection, transaction
from django.core import signing
from django.utils.crypto import constant_time_compare
from django.utils.encoding import iri_to_uri
from django.contrib.auth.hashers import check_password, make_password
try:
    import bcrypt
except Exception:
    bcrypt = None

logger=logging.getLogger("jbsm.security")
_CHECKLIST_COLS_OK=False
_SECURITY_SCHEMA_OK=False
AUTH_COOKIE="jbsm_access"
CSRF_COOKIE="jbsm_csrf"
TOKEN_SALT="jbsm-access"
try:
    TOKEN_MAX_AGE=int(os.getenv("JBSM_TOKEN_MAX_AGE","43200"))
except ValueError:
    TOKEN_MAX_AGE=43200
if TOKEN_MAX_AGE < 60:
    TOKEN_MAX_AGE=43200
LOGIN_MAX_FAILS=5
LOGIN_IP_MAX_FAILS=20
LOGIN_LOCK_SECONDS=15*60
PASSWORD_MIN_LENGTH=10
COMMON_PASSWORDS={
    "password","password123","12345678","123456789","qwerty123","admin123",
    "jbsm123","jbsm2026","sopir123","pimpinan123","administrator","letmein123",
}
ALLOWED_UPLOAD_EXT={
    ".jpg":{"jpeg"}, ".jpeg":{"jpeg"}, ".png":{"png"}, ".gif":{"gif"}, ".webp":{"webp"},
    ".pdf":{"pdf"}, ".doc":{"ole"}, ".xls":{"ole"}, ".ppt":{"ole"},
    ".docx":{"zip"}, ".xlsx":{"zip"}, ".pptx":{"zip"},
    ".mp4":{"mp4"}, ".m4v":{"mp4"}, ".mov":{"mp4"}, ".webm":{"webm"},
    ".txt":{"text"}, ".csv":{"text"},
}
ALLOWED_ENTITY_TYPES={"maintenance","complaint","fleet_archive"}
ALLOWED_DOCUMENT_TYPES={"before","after","purchase_receipt","sparepart","damage","other"}
INLINE_SAFE_MIME={"image/png","image/jpeg","image/gif","image/webp","application/pdf","video/mp4","video/webm"}
COMPLAINT_STATUSES=("wait","maint","done")
MAINT_STATUSES=("rencana","selesai","ditunda")


def ensure_security_schema():
    global _SECURITY_SCHEMA_OK
    if _SECURITY_SCHEMA_OK:
        return
    with connection.cursor() as c:
        c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0")
        c.execute("""CREATE TABLE IF NOT EXISTS login_attempts(
            attempt_key VARCHAR(255) PRIMARY KEY,
            fail_count INTEGER NOT NULL DEFAULT 0,
            locked_until TIMESTAMP NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )""")
    _SECURITY_SCHEMA_OK=True


def validate_password_strength(password, username=None):
    value=str(password or "")
    if len(value)<PASSWORD_MIN_LENGTH:
        return f"Password minimal {PASSWORD_MIN_LENGTH} karakter."
    if not re.search(r"[A-Z]", value):
        return "Password harus mengandung minimal satu huruf besar."
    if not re.search(r"[a-z]", value):
        return "Password harus mengandung minimal satu huruf kecil."
    if not re.search(r"\d", value):
        return "Password harus mengandung minimal satu angka."
    if value.lower() in COMMON_PASSWORDS:
        return "Password terlalu umum. Gunakan kombinasi yang unik."
    return None


def _set_auth_cookies(response, token):
    secure=bool(getattr(settings,"JBSM_COOKIE_SECURE",not settings.DEBUG))
    response.set_cookie(AUTH_COOKIE,token,max_age=TOKEN_MAX_AGE,httponly=True,secure=secure,samesite="Lax",path="/")
    response.set_cookie(CSRF_COOKIE,secrets.token_urlsafe(32),max_age=TOKEN_MAX_AGE,httponly=False,secure=secure,samesite="Lax",path="/")


def _clear_auth_cookies(response):
    response.delete_cookie(AUTH_COOKIE,path="/",samesite="Lax")
    response.delete_cookie(CSRF_COOKIE,path="/",samesite="Lax")


def _request_token(req):
    return (req.COOKIES.get(AUTH_COOKIE,"").strip()
            or req.headers.get("Authorization","").removeprefix("Bearer ").strip()
            or req.headers.get("X-JBSM-Access-Token","").strip())


def _same_origin(req):
    origin=req.headers.get("Origin","").strip()
    if origin:
        return origin.rstrip("/")==f"{req.scheme}://{req.get_host()}".rstrip("/")
    referer=req.headers.get("Referer","").strip()
    if referer:
        return referer.startswith(f"{req.scheme}://{req.get_host()}/")
    fetch_site=req.headers.get("Sec-Fetch-Site","").strip()
    if fetch_site:
        return fetch_site in ("same-origin","none")
    return True


def _csrf_ok(req):
    if req.method.upper() in ("GET","HEAD","OPTIONS","TRACE"):
        return True
    if req.headers.get("Authorization") or req.headers.get("X-JBSM-Access-Token"):
        return True
    if not req.COOKIES.get(AUTH_COOKIE):
        return True
    if not _same_origin(req):
        return False
    cookie=req.COOKIES.get(CSRF_COOKIE,"")
    header=req.headers.get("X-CSRF-Token","")
    return bool(cookie and header and constant_time_compare(cookie,header))


def _audit(event, req=None, user=None, detail=""):
    try:
        logger.info("event=%s user=%s ip=%s detail=%s",event,user or "-",(req.META.get("REMOTE_ADDR","-") if req else "-"),detail)
    except Exception:
        pass


def _login_keys(req, username):
    ip=req.META.get("REMOTE_ADDR","-")
    return ["ip:"+ip,"user:"+str(username or "").strip().lower()]


def _login_lock_seconds(keys):
    now=datetime.now()
    for key in keys:
        row=db_one("SELECT locked_until FROM login_attempts WHERE attempt_key=%s",(key,))
        locked=row.get("locked_until") if row else None
        if locked and locked>now:
            return max(1,int((locked-now).total_seconds()))
    return 0


def _record_login_failure(keys):
    for key,limit in ((keys[0],LOGIN_IP_MAX_FAILS),(keys[1],LOGIN_MAX_FAILS)):
        db_exec("""INSERT INTO login_attempts(attempt_key,fail_count,locked_until,updated_at)
            VALUES(%s,1,NULL,CURRENT_TIMESTAMP)
            ON CONFLICT(attempt_key) DO UPDATE SET
              fail_count=login_attempts.fail_count+1,
              locked_until=CASE WHEN login_attempts.fail_count+1>=%s
                THEN CURRENT_TIMESTAMP+(%s*INTERVAL '1 second')
                ELSE login_attempts.locked_until END,
              updated_at=CURRENT_TIMESTAMP""",(key,limit,LOGIN_LOCK_SECONDS))


def _clear_login_failures(keys):
    for key in keys:
        db_exec("DELETE FROM login_attempts WHERE attempt_key=%s",(key,))


def _safe_filename(name):
    value=re.sub(r"[\x00-\x1f\x7f]","",Path(str(name or "")).name).strip()
    value=value[:180]
    return value or "file"


def _detect_upload_kind(header):
    if header.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if header.startswith((b"GIF87a",b"GIF89a")):
        return "gif"
    if header[:4]==b"RIFF" and header[8:12]==b"WEBP":
        return "webp"
    if header.startswith(b"%PDF-"):
        return "pdf"
    if len(header)>=8 and header[4:8]==b"ftyp":
        return "mp4"
    if header.startswith(b"\x1aE\xdf\xa3"):
        return "webm"
    if header.startswith(b"PK\x03\x04"):
        return "zip"
    if header.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "ole"
    try:
        text=header.decode("utf-8")
        if text and all(ch in "\r\n\t\ufeff" or ch.isprintable() for ch in text):
            return "text"
    except UnicodeDecodeError:
        pass
    return None


def _validate_upload(upload, safe_name):
    ext=Path(safe_name).suffix.lower()
    kinds=ALLOWED_UPLOAD_EXT.get(ext)
    if not kinds:
        return None,"Jenis file ini tidak diperbolehkan. Gunakan foto, PDF, dokumen kantor, video, TXT, atau CSV."
    header=upload.read(32)
    upload.seek(0)
    kind=_detect_upload_kind(header)
    if kind not in kinds:
        return None,"Isi file tidak sesuai dengan ekstensinya. File ditolak."
    mime=mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    return mime,None


def _path_under(root, path):
    root=Path(root).resolve()
    target=Path(path).resolve()
    try:
        target.relative_to(root)
        return True
    except ValueError:
        return False
def norm_complaint_status(v):
    v=str(v or "wait").strip().lower()
    return "maint" if v=="proses" else v
def norm_maint_status(v,default="selesai"):
    v=str(v or default).strip().lower()
    return "rencana" if v=="proses" else v
def advance_complaint(no,target):
    """Majukan status keluhan secara otomatis (wait -> maint -> done), tidak pernah memundurkan."""
    if not no:return
    order={"wait":1,"proses":2,"maint":2,"done":3}
    cur=db_one("SELECT status FROM complaints WHERE no=%s AND is_deleted=0",(no,))
    if cur and order.get(str(cur["status"]),1)<order[target]:
        db_exec("UPDATE complaints SET status=%s WHERE no=%s",(target,no))
def build_forecast(today):
    """Perkiraan biaya pemeliharaan bulan depan per unit dan seluruh armada (lihat forecast.py)."""
    from . import forecast as fc
    fleet_rows=db_rows("SELECT plate,unit,type,status FROM fleet WHERE is_deleted=0 ORDER BY plate")
    maint=db_rows("SELECT truck,date,cost FROM maintenance WHERE is_deleted=0 AND lower(status)<>'ditunda' AND date IS NOT NULL")
    by_m={}
    for r in maint:by_m.setdefault(r["truck"],[]).append(r)
    unit_series={f["plate"]:fc.monthly_series([(r["date"],r["cost"]) for r in by_m.get(f["plate"],[])],today)[1] for f in fleet_rows}
    fl_labels,fl_y=fc.monthly_series([(r["date"],r["cost"]) for r in maint],today)
    ev_units=fc.evaluate_cost_methods(list(unit_series.values()))
    ev_fleet=fc.evaluate_cost_methods([fl_y])
    method=ev_units["chosen"] if ev_units["tests"] else (ev_fleet["chosen"] if ev_fleet["tests"] else "mean3")
    units=[]
    for f in fleet_rows:
        u=fc.unit_forecast(f["plate"],by_m.get(f["plate"],[]),today,method)
        u.update(unit=f["unit"],type=f["type"],unit_status=f["status"])
        units.append(u)
    cf=fc.forecast_cost(fl_y,method)
    fleet_cost={"months":len(fl_y),"labels":fl_labels,"series":[round(v) for v in fl_y],
                "forecast":None if cf is None else round(cf["value"]),
                "low":None if not cf or cf["mae"] is None else round(max(0,cf["value"]-cf["mae"])),
                "high":None if not cf or cf["mae"] is None else round(cf["value"]+cf["mae"]),
                "method":None if cf is None else cf["method"],"trend":fc.cost_trend(fl_y)}
    return {"generated_on":today.isoformat(),"method":method,"fleet_cost":fleet_cost,"units":units,
            "evaluation":{"units":ev_units,"fleet":ev_fleet}}
def db_rows(sql, params=()):
    with connection.cursor() as c:
        c.execute(sql, params)
        if c.description is None: return []
        cols=[x[0] for x in c.description]
        return [dict(zip(cols,row)) for row in c.fetchall()]
def db_one(sql, params=()):
    rows=db_rows(sql,params); return rows[0] if rows else None
def db_exec(sql, params=()):
    with connection.cursor() as c: c.execute(sql,params); return c.rowcount
def out(data, status=200, headers=None):
    r=JsonResponse(data, safe=not isinstance(data,(list,tuple)), status=status, json_dumps_params={"ensure_ascii":False}, encoder=__import__("django.core.serializers.json",fromlist=["DjangoJSONEncoder"]).DjangoJSONEncoder)
    for k,v in (headers or {}).items(): r[k]=v
    return r
def body(req):
    try: return json.loads(req.body.decode("utf-8") or "{}")
    except Exception: return {}
def err(msg,status=400): return out({"detail":msg},status)
def active_user(req):
    token=_request_token(req)
    if not token: return None
    try:
        payload=signing.loads(token,salt=TOKEN_SALT,max_age=TOKEN_MAX_AGE)
    except Exception:
        return None
    # Legacy string tokens are rejected so every session uses the versioned format.
    if not isinstance(payload,dict):
        return None
    username=str(payload.get("u","")).strip()
    version=payload.get("v")
    if not username or version is None:
        return None
    try:
        ensure_security_schema()
        u=db_one("SELECT username,name,role,driver_id,phone,is_active,auth_version FROM users WHERE username=%s AND is_active=1",(username,))
    except Exception:
        logger.exception("Gagal memeriksa sesi pengguna")
        return None
    if not u or int(u.get("auth_version") or 0)!=int(version):
        return None
    return u
def require(req, roles=None):
    u=active_user(req)
    if not u: return None,err("Sesi login tidak valid atau sudah berakhir.",401)
    if roles and u["role"] not in roles: return None,err("Anda tidak memiliki hak akses untuk fitur ini.",403)
    return u,None
def token_for(username,version=0):
    return signing.dumps({"u":username,"v":int(version or 0),"jti":secrets.token_hex(8)},salt=TOKEN_SALT,compress=True)
def uid(prefix, table, col):
    rows=db_rows(f"SELECT {col} FROM {table} WHERE {col} LIKE %s ORDER BY {col} DESC LIMIT 1",(prefix+"%",))
    n=0
    if rows:
        m=re.search(r"(\d+)$",str(rows[0][col])); n=int(m.group(1)) if m else 0
    return prefix+str(n+1).zfill(3)
def parse_date(value):
    if not value: return date.today()
    try: return date.fromisoformat(str(value)[:10])
    except Exception: return date.today()
def sparepart_total(items):
    """Total pembelian sparepart (qty beli x harga aktual) untuk biaya maintenance."""
    total=0.0
    for s in items or []:
        try: total+=float(s.get("qty") or 0)*float(s.get("price") or 0)
        except (TypeError,ValueError): pass
    return total
def sparepart_remaining(s):
    """Sisa sparepart; hitung dari qty - terpakai jika tidak dikirim eksplisit."""
    try:
        qty=float(s.get("qty") or 0); used=float(s.get("qty_used") or 0)
    except (TypeError,ValueError):
        return s.get("qty_remaining") or 0
    rem=s.get("qty_remaining")
    if rem is None or rem=="": return max(qty-used,0)
    try: return float(rem)
    except (TypeError,ValueError): return max(qty-used,0)
def validate_spareparts(items):
    """Kembalikan pesan error bila data sparepart tidak valid, atau None jika lolos."""
    for s in items or []:
        if not isinstance(s,dict): return "Format sparepart tidak valid."
        try:
            qty=float(s.get("qty") or 0); used=float(s.get("qty_used") or 0); price=float(s.get("price") or 0)
        except (TypeError,ValueError):
            return "Qty dan harga sparepart harus berupa angka."
        if qty<0 or used<0 or price<0:
            return "Qty dan harga sparepart tidak boleh negatif."
        if used>qty:
            return "Qty terpakai tidak boleh lebih besar dari qty dibeli."
    return None
def one_or_404(sql,params,msg="Data tidak ditemukan"):
    x=db_one(sql,params)
    return (x,None) if x else (None,err(msg,404))

@csrf_exempt
def dispatch(req, route=""):
    route="/"+route.strip("/")
    method=req.method.upper()
    try:
        ensure_security_schema()
    except Exception:
        logger.exception("Gagal menyiapkan skema keamanan")
    if route != "/auth/login" and not _csrf_ok(req):
        _audit("csrf_rejected",req,None,route)
        return err("Permintaan ditolak karena validasi keamanan (CSRF) gagal.",403)
    if route=="/health" and method=="GET":
        try:
            db_one("SELECT 1")
            return out({"status":"ok","service":"jbsm-django-backend","database":"ok"})
        except Exception:
            logger.exception("Health check database gagal")
            return out({"status":"degraded","database":"unavailable"},503)
    if route=="/auth/login" and method=="POST":
        d=body(req); username=str(d.get("username","")).strip(); password=str(d.get("password",""))
        keys=_login_keys(req,username)
        wait=_login_lock_seconds(keys)
        if wait>0:
            _audit("login_locked",req,username,str(wait))
            return out({"detail":"Terlalu banyak percobaan login. Coba lagi nanti."},429,{"Retry-After":str(wait)})
        u=db_one("SELECT * FROM users WHERE username=%s LIMIT 1",(username,))
        valid=False
        if u and int(u.get("is_active",1))==1:
            stored=str(u.get("password",""))
            try: valid=check_password(password,stored)
            except Exception: valid=False
            if not valid and bcrypt and stored.startswith("$2"):
                try: valid=bcrypt.checkpw(password.encode(),stored.encode())
                except Exception: pass
        if not valid:
            _record_login_failure(keys)
            _audit("login_failed",req,username,username)
            return err("Username atau password salah",401)
        _clear_login_failures(keys)
        version=int(u.get("auth_version") or 0)
        resp=out({"token_type":"cookie","expires_in":TOKEN_MAX_AGE,"user":{"username":u["username"],"name":u["name"],"role":u["role"],"driver_id":u.get("driver_id"),"phone":u.get("phone")}},200,{"Cache-Control":"no-store"})
        _set_auth_cookies(resp,token_for(username,version))
        _audit("login_success",req,username)
        return resp
    if route=="/auth/logout" and method=="POST":
        u=active_user(req)
        if u:
            db_exec("UPDATE users SET auth_version=auth_version+1,updated_at=CURRENT_TIMESTAMP WHERE username=%s",(u["username"],))
            _audit("logout",req,u["username"])
        resp=out({"status":"ok"},200,{"Cache-Control":"no-store"})
        _clear_auth_cookies(resp)
        return resp
    if route=="/diagnostics" and method=="GET":
        u,e=require(req,["admin"])
        if e:return e
        return out({"status":"ok","database":"ok","fleet_count":db_one("SELECT COUNT(*) AS n FROM fleet").get("n",0)})
    if route=="/auth/me" and method in ("GET","PATCH"):
        u,e=require(req)
        if e:return e
        if method=="PATCH":
            d=body(req); name=str(d.get("name",u["name"])).strip(); phone=str(d.get("phone",u.get("phone") or "")).strip()
            if not name:return err("Nama wajib diisi.",422)
            db_exec("UPDATE users SET name=%s,phone=%s,updated_at=CURRENT_TIMESTAMP WHERE username=%s",(name,phone or None,u["username"]))
        return out(db_one("""SELECT u.username,u.name,u.role,u.driver_id,u.phone,u.is_active,u.created_at,u.updated_at,
            d.name driver_name,d.phone driver_phone,d.plate driver_plate,f.unit driver_unit,f.plate driver_truck
            FROM users u LEFT JOIN drivers d ON d.id=u.driver_id LEFT JOIN fleet f ON f.plate=d.plate AND f.is_deleted=0 WHERE u.username=%s""",(u["username"],)),200,{"Cache-Control":"no-store"})
    if route=="/auth/me/password" and method=="POST":
        u,e=require(req)
        if e:return e
        d=body(req); old=str(d.get("old_password","")); new=str(d.get("new_password",""))
        row=db_one("SELECT password FROM users WHERE username=%s",(u["username"],)); stored=str(row["password"])
        valid=False
        try: valid=check_password(old,stored)
        except Exception: pass
        if not valid and bcrypt and stored.startswith("$2"):
            try: valid=bcrypt.checkpw(old.encode(),stored.encode())
            except Exception: pass
        if not valid and not stored.startswith(("pbkdf2_","argon2$","bcrypt$","$2")): valid=(old==stored)
        if not valid:return err("Password lama salah.",422)
        pw_error=validate_password_strength(new,u["username"])
        if pw_error:return err(pw_error,422)
        if new!=d.get("confirm_password"):return err("Konfirmasi password tidak sama.",422)
        if new==old:return err("Password baru harus berbeda dari password lama.",422)
        # Update and verify the stored hash before reporting success. This prevents
        # the frontend from showing success when no matching user row was updated.
        new_hash = make_password(new)
        try:
            with transaction.atomic():
                updated = db_rows(
                    "UPDATE users SET password=%s,auth_version=auth_version+1,updated_at=CURRENT_TIMESTAMP "
                    "WHERE username=%s RETURNING username,password,auth_version",
                    (new_hash, u["username"]),
                )
                if len(updated) != 1:
                    return err("Password tidak tersimpan: akun tidak ditemukan saat pembaruan.", 500)
                saved_hash = str(updated[0].get("password", ""))
                if not check_password(new, saved_hash):
                    return err("Password tidak tersimpan dengan benar. Silakan coba lagi.", 500)
        except Exception:
            logger.exception("Gagal menyimpan password")
            return err("Gagal menyimpan password ke database. Periksa log server.", 500)
        _audit("password_changed",req,u["username"])
        resp=out({"status":"ok","detail":"Password berhasil diubah dan diverifikasi."},200,{"Cache-Control":"no-store"})
        _set_auth_cookies(resp,token_for(u["username"],updated[0].get("auth_version")))
        return resp
    # All endpoints below this point require a valid session.
    u,e=require(req)
    if e:return e
    role=u["role"]
    # Sopir hanya boleh mengakses data kendaraan yang ditugaskan kepadanya.
    own_plate=None
    if role=="sopir":
        _assigned=db_one("SELECT plate FROM drivers WHERE id=%s AND is_deleted=0",(u.get("driver_id"),))
        own_plate=_assigned["plate"] if _assigned else ""
    if route=="/users":
        if role!="admin":return err("Anda tidak memiliki hak akses untuk fitur ini.",403)
        if method=="GET":
            return out(db_rows("""SELECT u.username,u.name,u.role,u.driver_id,u.phone,u.is_active,u.created_at,u.updated_at,
              d.name driver_name,d.phone driver_phone,d.plate driver_plate,f.unit driver_unit,f.plate driver_truck
              FROM users u LEFT JOIN drivers d ON d.id=u.driver_id LEFT JOIN fleet f ON f.plate=d.plate ORDER BY u.created_at DESC"""))
        d=body(req); username=str(d.get("username","")).strip(); password=str(d.get("password","")); name=str(d.get("name","")).strip(); r=str(d.get("role",""))
        if not username or not password or not name or r not in ("admin","pimpinan","sopir"):return err("Username, password, nama, dan role yang valid wajib diisi.",422)
        pw_error=validate_password_strength(password,username)
        if pw_error:return err(pw_error,422)
        if db_one("SELECT username FROM users WHERE username=%s",(username,)):return err("Username sudah digunakan.",409)
        driver_id=d.get("driver_id") or None
        if r=="sopir" and not driver_id:return err("Akun Sopir harus dihubungkan dengan Data Sopir.",422)
        db_exec("INSERT INTO users(username,password,name,role,driver_id,phone,is_active) VALUES(%s,%s,%s,%s,%s,%s,1)",(username,make_password(password),name,r,driver_id,d.get("phone") or None))
        _audit("user_created",req,u["username"],username)
        return out({"status":"ok","username":username},201)
    m=re.match(r"^/users/(.+)/(activate|deactivate)$",route)
    if m and method=="PATCH":
        if role!="admin":return err("Akses ditolak.",403)
        db_exec("UPDATE users SET is_active=%s,auth_version=auth_version+1,updated_at=CURRENT_TIMESTAMP WHERE username=%s",(1 if m.group(2)=="activate" else 0,m.group(1)))
        _audit("user_"+m.group(2),req,u["username"],m.group(1))
        return out({"status":"ok"})
    m=re.match(r"^/users/(.+)$",route)
    if m and method in ("PATCH","DELETE"):
        if role!="admin":return err("Akses ditolak.",403)
        username=m.group(1)
        if method=="DELETE":
            if username==u["username"]:return err("Akun yang sedang digunakan tidak dapat dihapus.",422)
            db_exec("DELETE FROM users WHERE username=%s",(username,))
            _audit("user_deleted",req,u["username"],username)
            return out({"status":"ok"})
        d=body(req); old=db_one("SELECT * FROM users WHERE username=%s",(username,))
        if not old:return err("Akun tidak ditemukan.",404)
        # In the account-management screen, password is optional when editing:
        # an empty field means keep the existing password; a non-empty value
        # must be validated and hashed before it is stored.
        new_password=str(d.get("password") or "")
        if new_password:
            pw_error=validate_password_strength(new_password,username)
            if pw_error:return err(pw_error,422)
        name=str(d.get("name",old["name"])).strip()
        role=str(d.get("role",old["role"]))
        if role not in ("admin","pimpinan","sopir"):
            return err("Role akun tidak valid.",422)
        driver_id=d.get("driver_id",old.get("driver_id")) or None
        phone=d.get("phone",old.get("phone")) or None
        is_active=int(d.get("is_active",old.get("is_active",1)))
        if is_active not in (0,1):
            return err("Status akun tidak valid.",422)
        if new_password:
            new_hash=make_password(new_password)
            updated=db_rows(
                "UPDATE users SET name=%s,role=%s,driver_id=%s,phone=%s,is_active=%s,password=%s,auth_version=auth_version+1,updated_at=CURRENT_TIMESTAMP WHERE username=%s RETURNING username,password",
                (name,role,driver_id,phone,is_active,new_hash,username),
            )
            if len(updated)!=1 or not check_password(new_password,str(updated[0].get("password", ""))):
                return err("Perubahan akun gagal diverifikasi. Tidak ada konfirmasi sukses yang diberikan.",500)
        else:
            invalidate=",auth_version=auth_version+1" if int(is_active)!=int(old.get("is_active",1)) else ""
            changed=db_exec(
                "UPDATE users SET name=%s,role=%s,driver_id=%s,phone=%s,is_active=%s"+invalidate+",updated_at=CURRENT_TIMESTAMP WHERE username=%s",
                (name,role,driver_id,phone,is_active,username),
            )
            if changed!=1:
                return err("Perubahan akun tidak tersimpan karena akun tidak ditemukan atau tidak berubah.",500)
        _audit("user_updated",req,u["username"],username)
        return out({"status":"ok","detail":"Akun berhasil diperbarui."})
    if route=="/fleet":
        if method=="GET":
            _sql='SELECT id,unit,plate,type,capacity,year,km,km_source,"condition" AS condition,status FROM fleet WHERE is_deleted=0'
            _args=[]
            if role=="sopir":
                _sql+=" AND plate=%s";_args=[own_plate or ""]
            return out(db_rows(_sql+" ORDER BY id",_args))
        if method=="POST":
            if role!="admin":return err("Akses ditolak.",403)
            d=body(req); unit=str(d.get("unit","")).strip(); plate=str(d.get("plate","")).strip(); typ=str(d.get("type","")).strip()
            if not unit or not plate or not typ:return err("Unit, nomor polisi, dan tipe wajib diisi.",422)
            if db_one("SELECT id FROM fleet WHERE plate=%s",(plate,)):return err("Nomor polisi sudah digunakan.",409)
            ident=uid("TRK-", "fleet","id")
            db_exec('INSERT INTO fleet(id,unit,plate,type,capacity,year,km,km_source,"condition",status,is_deleted) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,0)',(ident,unit,plate,typ,d.get("capacity") or "5.000 Ltr",d.get("year") or None,d.get("km") or None,d.get("km_source") or "Manual",d.get("condition") or "normal",d.get("status") or "Aktif"))
            return out({"status":"ok","id":ident,"unit":unit,"plate":plate,"type":typ},201)
    m=re.match(r"^/fleet/(.+)$",route)
    if m:
        plate=m.group(1)
        if method=="GET":
            if role=="sopir" and plate!=own_plate:return err("Akses ditolak.",403)
            x=db_one('SELECT id,unit,plate,type,capacity,year,km,km_source,"condition" AS condition,status FROM fleet WHERE plate=%s AND is_deleted=0',(plate,))
            return out(x) if x else err("Data armada tidak ditemukan.",404)
        if method=="PATCH":
            if role=="sopir":
                # Sopir hanya boleh memperbarui KM truk yang ditugaskan kepadanya.
                if plate!=own_plate:return err("Akses ditolak.",403)
                d=body(req)
                try:km=float(d.get("km"))
                except (TypeError,ValueError):return err("KM harus berupa angka.",422)
                if km<0:return err("KM tidak boleh negatif.",422)
                cur=db_one("SELECT km FROM fleet WHERE plate=%s AND is_deleted=0",(plate,))
                if not cur:return err("Data armada tidak ditemukan.",404)
                if cur["km"] is not None and km<float(cur["km"]):return err("KM tidak boleh lebih kecil dari KM terakhir ("+str(int(cur["km"]) if float(cur["km"]).is_integer() else cur["km"])+"). Hubungi admin untuk koreksi.",422)
                db_exec("UPDATE fleet SET km=%s,km_source='Manual' WHERE plate=%s AND is_deleted=0",(km,plate))
                return out({"status":"ok","km":km})
            if role!="admin":return err("Akses ditolak.",403)
            d=body(req); old=db_one('SELECT * FROM fleet WHERE plate=%s AND is_deleted=0',(plate,))
            if not old:return err("Data armada tidak ditemukan.",404)
            fields={"unit":"unit","plate":"plate","type":"type","capacity":"capacity","year":"year","km":"km","km_source":"km_source","condition":'"condition"',"status":"status"}
            sets=[]; vals=[]
            for k,col in fields.items():
                if k in d: sets.append(f"{col}=%s"); vals.append(d[k] or None)
            if sets: db_exec("UPDATE fleet SET "+",".join(sets)+" WHERE plate=%s",(*vals,plate))
            return out({"status":"ok"})
        if method=="DELETE":
            if role!="admin":return err("Akses ditolak.",403)
            db_exec("UPDATE fleet SET is_deleted=1 WHERE plate=%s",(plate,));return out({"status":"ok"})
    if route=="/drivers":
        if method=="GET":
            if role=="sopir":return out(db_rows("SELECT id,name,phone,plate,status FROM drivers WHERE is_deleted=0 AND id=%s ORDER BY id",(u.get("driver_id"),)))
            return out(db_rows("SELECT id,name,phone,plate,status FROM drivers WHERE is_deleted=0 ORDER BY id"))
        if method=="POST":
            if role!="admin":return err("Akses ditolak.",403)
            d=body(req); name=str(d.get("name","")).strip()
            if not name:return err("Nama sopir wajib diisi.",422)
            ident=uid("DRV-","drivers","id")
            db_exec("INSERT INTO drivers(id,name,phone,plate,status,is_deleted) VALUES(%s,%s,%s,%s,%s,0)",(ident,name,d.get("phone") or "—",d.get("plate") or None,d.get("status") or "Aktif"))
            return out({"status":"ok","id":ident},201)
    m=re.match(r"^/drivers/(.+)$",route)
    if m and method in ("PATCH","DELETE"):
        if role!="admin":return err("Akses ditolak.",403)
        ident=m.group(1)
        if method=="DELETE":db_exec("UPDATE drivers SET is_deleted=1 WHERE id=%s",(ident,));return out({"status":"ok"})
        d=body(req); old=db_one("SELECT * FROM drivers WHERE id=%s AND is_deleted=0",(ident,))
        if not old:return err("Data sopir tidak ditemukan.",404)
        db_exec("UPDATE drivers SET name=%s,phone=%s,plate=%s,status=%s WHERE id=%s",(d.get("name",old["name"]),d.get("phone",old["phone"]),d.get("plate",old.get("plate")) or None,d.get("status",old["status"]),ident));return out({"status":"ok"})
    if route=="/complaints":
        if method=="GET":
            sql="""SELECT c.*,f.unit FROM complaints c LEFT JOIN fleet f ON f.plate=c.truck WHERE c.is_deleted=0"""
            args=[]
            if role=="sopir":
                sql+=" AND (c.driver_id=%s OR c.truck=(SELECT plate FROM drivers WHERE id=%s))";args=[u.get("driver_id") or "",u.get("driver_id") or ""]
            _rows=db_rows(sql+" ORDER BY c.date DESC",args)
            for _r in _rows:_r["status"]=norm_complaint_status(_r.get("status"))
            return out(_rows)
        if method=="POST":
            if role not in ("admin","sopir"):return err("Akses ditolak.",403)
            d=body(req); truck=str(d.get("truck","")).strip()
            if role=="sopir":
                assigned=db_one("SELECT plate FROM drivers WHERE id=%s AND is_deleted=0",(u.get("driver_id"),))
                if not assigned or assigned["plate"]!=truck:return err("Kendaraan tidak sesuai penugasan sopir.",422)
            if not db_one("SELECT plate FROM fleet WHERE plate=%s AND is_deleted=0",(truck,)):return err("Kendaraan tidak ditemukan.",422)
            no="KEL-"+datetime.now().strftime("%Y%m%d%H%M%S")+str(uuid.uuid4().hex[:3]).upper()
            title=str(d.get("title") or "").strip()
            if not title:return err("Judul keluhan wajib diisi.",422)
            description=str(d.get("description") or "").strip()
            category="Lainnya"
            cats=db_rows("SELECT name,keywords FROM damage_categories WHERE is_active=1 ORDER BY id")
            lowered=(title+" "+description).lower()
            for cat in cats:
                for keyword in [k.strip().lower() for k in str(cat.get("keywords") or "").split(",") if k.strip()]:
                    if re.search(r"(?<![a-z0-9])"+re.escape(keyword)+r"(?![a-z0-9])",lowered):
                        category=cat["name"]; break
                if category==cat["name"]: break
            db_exec("""INSERT INTO complaints(no,truck,category,title,description,severity,status,date,km,location,driver_id,is_deleted)
                VALUES(%s,%s,%s,%s,%s,%s,'wait',%s,%s,%s,%s,0)""",(no,truck,category,title,description,d.get("severity") or "Ringan",parse_date(d.get("date")),d.get("km") or None,d.get("location") or None,u.get("driver_id") if role=="sopir" else d.get("driver_id")))
            if d.get("km") is not None:
                db_exec("UPDATE fleet SET km=%s,km_source='Keluhan' WHERE plate=%s AND (km IS NULL OR km<=%s)",(d["km"],truck,d["km"]))
            return out({"status":"ok","no":no},201)
    m=re.match(r"^/complaints/([^/]+)/status$",route)
    if m and method=="PATCH":
        if role!="admin":return err("Akses ditolak. Pimpinan hanya dapat melihat data.",403)
        d=body(req); status=norm_complaint_status(d.get("status","wait"))
        if status not in COMPLAINT_STATUSES:return err("Status keluhan tidak valid. Gunakan Menunggu Review, Maintenance, atau Selesai.",422)
        db_exec("UPDATE complaints SET status=%s,status_note=%s WHERE no=%s AND is_deleted=0",(status,d.get("status_note") or d.get("note"),m.group(1)))
        _audit("complaint_status_changed",req,u["username"],m.group(1)+" -> "+status)
        return out({"status":"ok"})
    m=re.match(r"^/complaints/([^/]+)$",route)
    if m and method=="GET":
        x=db_one("SELECT * FROM complaints WHERE no=%s AND is_deleted=0",(m.group(1),))
        if not x:return err("Keluhan tidak ditemukan.",404)
        if role=="sopir" and x.get("truck")!=own_plate and str(x.get("driver_id") or "")!=str(u.get("driver_id") or ""):return err("Akses ditolak.",403)
        x["status"]=norm_complaint_status(x.get("status"))
        return out(x)
    if route=="/maintenance":
        if method=="GET":
            sql="SELECT * FROM maintenance WHERE is_deleted=0";args=[]
            if role=="sopir":
                sql+=" AND truck=(SELECT plate FROM drivers WHERE id=%s)";args=[u.get("driver_id")]
            rows=db_rows(sql+" ORDER BY date DESC",args)
            for x in rows:x["status"]=norm_maint_status(x.get("status"));x["spareparts"]=db_rows("SELECT * FROM maintenance_spareparts WHERE maintenance_no=%s ORDER BY id",(x["no"],))
            return out(rows)
        if method=="POST":
            if role not in ("admin",):return err("Akses ditolak.",403)
            d=body(req); truck=str(d.get("truck","")).strip()
            if not db_one("SELECT plate FROM fleet WHERE plate=%s AND is_deleted=0",(truck,)):return err("Kendaraan tidak ditemukan.",422)
            no=str(d.get("no") or ("MNT-"+datetime.now().strftime("%Y%m%d%H%M%S")+uuid.uuid4().hex[:3].upper()))
            _mstatus=norm_maint_status(d.get("status"),"rencana" if d.get("complaint_no") else "selesai")
            if _mstatus not in MAINT_STATUSES:return err("Status maintenance tidak valid. Gunakan Menunggu Pengerjaan, Selesai, atau Ditunda.",422)
            _spareparts=d.get("spareparts",[]) or []
            _complaint_no=str(d.get("complaint_no") or "").strip() or None
            if _complaint_no and not db_one("SELECT no FROM complaints WHERE no=%s AND is_deleted=0",(_complaint_no,)):
                return err("Nomor keluhan tidak ditemukan.",422)
            _sp_error=validate_spareparts(_spareparts)
            if _sp_error:return err(_sp_error,422)
            _cost=sparepart_total(_spareparts) if _spareparts else float(d.get("cost") or 0)
            with transaction.atomic():
                db_exec("""INSERT INTO maintenance(no,truck,date,km,type,performer,cost,status,complaint_no,damage,action,result,supplier,is_deleted)
                VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,0)""",(no,truck,parse_date(d.get("date")),d.get("km") or None,d.get("type") or "Perbaikan",d.get("performer") or u["name"],_cost,_mstatus,_complaint_no,d.get("damage") or None,d.get("action") or None,d.get("result") or None,d.get("supplier") or None))
                for s in _spareparts:
                    db_exec("INSERT INTO maintenance_spareparts(maintenance_no,name,unit,qty,qty_used,qty_remaining,price,supplier,nota) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)",(no,s.get("name") or "Sparepart",s.get("unit") or "unit",s.get("qty") or 0,s.get("qty_used") or 0,sparepart_remaining(s),s.get("price") or 0,s.get("supplier") or d.get("supplier"),s.get("nota")))
                if d.get("km") is not None:db_exec("UPDATE fleet SET km=%s,km_source='Maintenance' WHERE plate=%s AND (km IS NULL OR km<=%s)",(d["km"],truck,d["km"]))
                if _complaint_no:advance_complaint(_complaint_no,"done" if _mstatus=="selesai" else "maint")
            return out({"status":"ok","no":no},201)
    m=re.match(r"^/maintenance/([^/]+)/complete$",route)
    if m and method=="POST":
        # Sopir menyelesaikan pengerjaan setelah mengunggah foto sesudah perbaikan.
        if role not in ("admin","sopir"):return err("Akses ditolak.",403)
        no=m.group(1); x=db_one("SELECT * FROM maintenance WHERE no=%s AND is_deleted=0",(no,))
        if not x:return err("Data maintenance tidak ditemukan.",404)
        if role=="sopir" and x["truck"]!=own_plate:return err("Akses ditolak.",403)
        if norm_maint_status(x.get("status"))=="selesai":return err("Maintenance ini sudah selesai.",422)
        if not db_one("SELECT id FROM attachments WHERE entity_type='maintenance' AND entity_no=%s AND document_type='after' AND is_deleted=0 LIMIT 1",(no,)):
            return err("Unggah minimal satu foto sesudah perbaikan terlebih dahulu.",422)
        d=body(req); note=str(d.get("note") or "").strip()
        db_exec("UPDATE maintenance SET status='selesai',result=COALESCE(NULLIF(%s,''),result) WHERE no=%s",(note,no))
        advance_complaint(x.get("complaint_no"),"done")
        return out({"status":"ok"})
    m=re.match(r"^/maintenance/(.+)$",route)
    if m:
        no=m.group(1)
        if method=="GET":
            x=db_one("SELECT * FROM maintenance WHERE no=%s AND is_deleted=0",(no,))
            if not x:return err("Data maintenance tidak ditemukan.",404)
            if role=="sopir" and x.get("truck")!=own_plate:return err("Akses ditolak.",403)
            x["status"]=norm_maint_status(x.get("status"))
            x["spareparts"]=db_rows("SELECT * FROM maintenance_spareparts WHERE maintenance_no=%s ORDER BY id",(no,))
            return out(x)
        if method in ("PATCH","DELETE"):
            if role!="admin":return err("Akses ditolak.",403)
            if method=="DELETE":
                db_exec("UPDATE maintenance SET is_deleted=1 WHERE no=%s",(no,))
                _audit("maintenance_deleted",req,u["username"],no)
                return out({"status":"ok"})
            d=body(req); old=db_one("SELECT * FROM maintenance WHERE no=%s AND is_deleted=0",(no,))
            if not old:return err("Data maintenance tidak ditemukan.",404)
            cols=["truck","date","km","type","performer","cost","status","complaint_no","damage","action","result","supplier"]
            if "status" in d:
                d["status"]=norm_maint_status(d["status"])
                if d["status"] not in MAINT_STATUSES:return err("Status maintenance tidak valid. Gunakan Menunggu Pengerjaan, Selesai, atau Ditunda.",422)
            if "complaint_no" in d:
                _check_no=str(d.get("complaint_no") or "").strip() or None
                _old_no=str(old.get("complaint_no") or "").strip() or None
                if _check_no and _check_no!=_old_no and not db_one("SELECT no FROM complaints WHERE no=%s AND is_deleted=0",(_check_no,)):
                    return err("Nomor keluhan tidak ditemukan.",422)
                d["complaint_no"]=_check_no
            if "spareparts" in d:
                if not isinstance(d["spareparts"],list): return err("Format sparepart tidak valid.",422)
                _sp_error=validate_spareparts(d["spareparts"])
                if _sp_error:return err(_sp_error,422)
            sets=[];vals=[]
            for k in cols:
                if k in d:sets.append(k+"=%s");vals.append(parse_date(d[k]) if k=="date" else d[k])
            if sets:db_exec("UPDATE maintenance SET "+",".join(sets)+" WHERE no=%s",(*vals,no))
            _cno=d.get("complaint_no",old.get("complaint_no")); _st=d.get("status",norm_maint_status(old.get("status")))
            if _cno and _st=="selesai":advance_complaint(_cno,"done")
            elif _cno and _st=="rencana":advance_complaint(_cno,"maint")
            if "spareparts" in d and isinstance(d["spareparts"],list):
                db_exec("DELETE FROM maintenance_spareparts WHERE maintenance_no=%s",(no,))
                for item in d["spareparts"]:
                    db_exec("INSERT INTO maintenance_spareparts(maintenance_no,name,unit,qty,qty_used,qty_remaining,price,supplier,nota) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)",(no,item.get("name") or "Sparepart",item.get("unit") or "unit",item.get("qty") or 0,item.get("qty_used") or 0,sparepart_remaining(item),item.get("price") or 0,item.get("supplier") or d.get("supplier"),item.get("nota")))
                db_exec("UPDATE maintenance SET cost=%s WHERE no=%s",(sparepart_total(d["spareparts"]),no))
            return out({"status":"ok"})
    if route=="/vehicle-checklists":
        # This endpoint stores checklist/P2H data in the same PostgreSQL database.
        with connection.cursor() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS vehicle_checklists(
              id BIGSERIAL PRIMARY KEY,driver_id VARCHAR(80),truck VARCHAR(80) NOT NULL,km DOUBLE PRECISION,
              tires VARCHAR(30) NOT NULL DEFAULT 'baik',brakes VARCHAR(30) NOT NULL DEFAULT 'baik',lights VARCHAR(30) NOT NULL DEFAULT 'baik',
              horn VARCHAR(30) NOT NULL DEFAULT 'baik',oil VARCHAR(30) NOT NULL DEFAULT 'baik',coolant VARCHAR(30) NOT NULL DEFAULT 'baik',
              leaks VARCHAR(30) NOT NULL DEFAULT 'baik',cabin VARCHAR(30) NOT NULL DEFAULT 'baik',notes TEXT,p2h_items JSONB,
              unit_no VARCHAR(80),model VARCHAR(120),project_name VARCHAR(120),location_pit VARCHAR(120),shift_name VARCHAR(30),
              foreman_name VARCHAR(120),documents JSONB,operator_findings TEXT,operation_allowed BOOLEAN,mechanic_recommendation TEXT,
              created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
        global _CHECKLIST_COLS_OK
        if not _CHECKLIST_COLS_OK:
            # Lengkapi tabel lama yang dibuat sebelum kolom P2H 25 item ditambahkan.
            with connection.cursor() as c:
                for _col,_typ in (("p2h_items","JSONB"),("unit_no","VARCHAR(80)"),("model","VARCHAR(120)"),("project_name","VARCHAR(120)"),("location_pit","VARCHAR(120)"),("shift_name","VARCHAR(30)"),("foreman_name","VARCHAR(120)"),("documents","JSONB"),("operator_findings","TEXT"),("operation_allowed","BOOLEAN"),("mechanic_recommendation","TEXT")):
                    c.execute("ALTER TABLE vehicle_checklists ADD COLUMN IF NOT EXISTS "+_col+" "+_typ)
            _CHECKLIST_COLS_OK=True
        if method=="GET":
            _sel="SELECT c.*,d.name AS driver_name,(c.created_at::date=CURRENT_DATE) AS is_today FROM vehicle_checklists c LEFT JOIN drivers d ON d.id=c.driver_id"
            def _json_cols(rows):
                # Django mengembalikan kolom JSONB sebagai teks; ubah ke objek agar mudah dipakai antarmuka.
                for r in rows:
                    for k in ("p2h_items","documents"):
                        if isinstance(r.get(k),str):
                            try:r[k]=json.loads(r[k])
                            except ValueError:r[k]={}
                return rows
            if role=="sopir":
                return out(_json_cols(db_rows(_sel+" WHERE c.driver_id=%s ORDER BY c.created_at DESC,c.id DESC LIMIT 30",(u.get("driver_id"),))))
            if role not in ("admin","pimpinan"):return err("Akses ditolak.",403)
            _t=str(req.GET.get("truck","")).strip()
            if _t:return out(_json_cols(db_rows(_sel+" WHERE c.truck=%s ORDER BY c.created_at DESC,c.id DESC LIMIT 50",(_t,))))
            return out(_json_cols(db_rows(_sel+" ORDER BY c.created_at DESC,c.id DESC LIMIT 100")))
        if method=="POST":
            d=body(req)
            if role=="sopir":
                drv=db_one("SELECT plate FROM drivers WHERE id=%s AND is_deleted=0",(u.get("driver_id"),))
                if not drv or drv["plate"]!=d.get("truck"):return err("Kendaraan checklist tidak sesuai penugasan Sopir.",422)
            elif role!="admin":return err("Akses ditolak.",403)
            keys=["driver_id","truck","km","tires","brakes","lights","horn","oil","coolant","leaks","cabin","notes","unit_no","model","project_name","location_pit","shift_name","foreman_name","operator_findings","operation_allowed","mechanic_recommendation"]
            vals=[u.get("driver_id") if k=="driver_id" and role=="sopir" else d.get(k) for k in keys]
            vals[1]=d.get("truck","")
            if not vals[1]:return err("Kendaraan wajib dipilih.",422)
            # KM opsional: teks kosong dianggap tidak diisi; selain itu harus angka >= 0.
            if vals[2] in ("",None):vals[2]=None
            else:
                try:vals[2]=float(vals[2])
                except (TypeError,ValueError):return err("KM harus berupa angka.",422)
                if vals[2]<0:return err("KM tidak boleh negatif.",422)
            for _i,_k in enumerate(keys):
                if _k in ("tires","brakes","lights","horn","oil","coolant","leaks","cabin") and not vals[_i]:vals[_i]="baik"
            _oi=keys.index("operation_allowed")
            if isinstance(vals[_oi],str):vals[_oi]={"true":True,"false":False}.get(vals[_oi].lower())
            # P2H diisi satu kali per kendaraan per shift per hari; setelah tersimpan terkunci.
            _si=keys.index("shift_name"); _shift=str(vals[_si] or "").strip().lower()
            if _shift not in ("pagi","siang","malam"):return err("Pilih shift (pagi, siang, atau malam).",422)
            vals[_si]=_shift
            _dup=db_one("SELECT created_at FROM vehicle_checklists WHERE truck=%s AND shift_name=%s AND created_at::date=CURRENT_DATE ORDER BY created_at DESC LIMIT 1",(vals[1],_shift))
            if _dup:return err("P2H shift "+_shift+" untuk kendaraan ini hari ini sudah diisi pukul "+str(_dup["created_at"])[11:16]+" dan tidak dapat diubah. Jika ada temuan baru, gunakan Laporkan Keluhan.",409)
            with connection.cursor() as c:
                c.execute("INSERT INTO vehicle_checklists("+",".join(keys)+",p2h_items,documents) VALUES("+",".join(["%s"]*len(keys))+",%s::jsonb,%s::jsonb) RETURNING id",vals+[json.dumps(d.get("p2h_items")) if d.get("p2h_items") is not None else None,json.dumps(d.get("documents")) if d.get("documents") is not None else None])
                ident=c.fetchone()[0]
            return out({"status":"ok","id":ident},201)
    if route=="/damage-categories" and method=="GET":
        return out(db_rows("SELECT id,name,keywords FROM damage_categories WHERE is_active=1 ORDER BY id"))
    if route.startswith("/dashboard/") and method=="GET":
        summary={"total_fleet":db_one("SELECT COUNT(*) n FROM fleet WHERE is_deleted=0")["n"],
          "active_fleet":db_one("SELECT COUNT(*) n FROM fleet WHERE is_deleted=0 AND status='Aktif'")["n"],
          "inactive_fleet":db_one("SELECT COUNT(*) n FROM fleet WHERE is_deleted=0 AND status='Nonaktif'")["n"],
          "need_inspection":db_one('SELECT COUNT(*) n FROM fleet WHERE is_deleted=0 AND "condition" IN (\'periksa\',\'mendesak\')')["n"],
          "maintenance_active":db_one("SELECT COUNT(*) n FROM maintenance WHERE is_deleted=0 AND status IN ('proses','rencana')")["n"],
          "total_drivers":db_one("SELECT COUNT(*) n FROM drivers WHERE is_deleted=0")["n"],
          "complaints_waiting":db_one("SELECT COUNT(*) n FROM complaints WHERE is_deleted=0 AND status='wait'")["n"],
          "maintenance_cost":db_one("SELECT COALESCE(SUM(cost),0) n FROM maintenance WHERE is_deleted=0")["n"]}
        if route=="/dashboard/admin":return out({"role":"admin","summary":summary}) if role=="admin" else err("Akses ditolak.",403)
        if route=="/dashboard/pimpinan":
            if role not in ("admin","pimpinan"):return err("Akses ditolak.",403)
            return out({"role":"pimpinan","summary":summary,"top_damage":db_rows("SELECT damage,COUNT(*) count FROM maintenance WHERE damage IS NOT NULL AND damage<>'' AND is_deleted=0 GROUP BY damage ORDER BY count DESC LIMIT 5")})
        m=re.match(r"^/dashboard/sopir/(.+)$",route)
        if m:
            if role not in ("admin","pimpinan","sopir"):return err("Akses ditolak.",403)
            did=m.group(1)
            if role=="sopir" and did!=str(u.get("driver_id")):return err("Akses ditolak.",403)
            driver=db_one("SELECT * FROM drivers WHERE id=%s AND is_deleted=0",(did,))
            if not driver:return out({"role":"sopir","driver":None,"truck":None,"complaints":[]})
            return out({"role":"sopir","driver":driver,"truck":db_one("SELECT * FROM fleet WHERE plate=%s AND is_deleted=0",(driver.get("plate"),)),"complaints":db_rows("SELECT * FROM complaints WHERE is_deleted=0 AND (driver_id=%s OR truck=%s) ORDER BY date DESC",(did,driver.get("plate")))})
    if route=="/forecast/overview" and method=="GET":
        if role not in ("admin","pimpinan"):return err("Akses ditolak.",403)
        return out(build_forecast(date.today()))
    # Reporting endpoints
    if route.startswith("/reports/") and role not in ("admin","pimpinan"):return err("Akses ditolak.",403)
    if route=="/reports/maintenance" and method=="GET":
        rows=db_rows("""SELECT m.*,f.unit FROM maintenance m LEFT JOIN fleet f ON f.plate=m.truck WHERE m.is_deleted=0 ORDER BY m.date DESC""")
        for item in rows:item["spareparts"]=db_rows("SELECT name,unit,qty,qty_used,qty_remaining,price,supplier,nota FROM maintenance_spareparts WHERE maintenance_no=%s ORDER BY id",(item["no"],))
        return out(rows)
    if route=="/reports/damage" and method=="GET":
        return out(db_rows("SELECT category,COUNT(*) count FROM complaints WHERE is_deleted=0 GROUP BY category ORDER BY count DESC"))
    if route=="/reports/spareparts" and method=="GET":
        with connection.cursor() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS partner_sparepart_history(id BIGSERIAL PRIMARY KEY,transaction_date DATE,unit_no VARCHAR(100),driver_name VARCHAR(200),plate VARCHAR(100),vehicle_type VARCHAR(150),capacity VARCHAR(100),item_name VARCHAR(300) NOT NULL,quantity NUMERIC(14,3) NOT NULL DEFAULT 0,unit_name VARCHAR(50),unit_price NUMERIC(16,2),supplier VARCHAR(250),note TEXT,row_hash CHAR(64) UNIQUE NOT NULL,import_batch VARCHAR(100),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)""")
        rows=db_rows("""SELECT s.maintenance_no,m.truck,m.date,s.name,s.unit,s.qty,s.qty_used,s.qty_remaining,s.price,(s.qty*s.price) total,COALESCE(s.supplier,m.supplier,'—') supplier,s.nota,f.unit unit_no,NULL::text driver_name,f.type vehicle_type,f.capacity capacity,s.nota note,FALSE is_partner FROM maintenance_spareparts s JOIN maintenance m ON m.no=s.maintenance_no AND m.is_deleted=0 LEFT JOIN fleet f ON f.plate=m.truck AND f.is_deleted=0
          UNION ALL SELECT ('MITRA-'||p.id)::text,COALESCE(f.plate,p.plate,p.unit_no,'—'),p.transaction_date,p.item_name,COALESCE(p.unit_name,'—'),p.quantity,0,p.quantity,p.unit_price,CASE WHEN p.unit_price IS NULL THEN NULL ELSE p.quantity*p.unit_price END,COALESCE(p.supplier,'—'),p.note,p.unit_no,p.driver_name,p.vehicle_type,p.capacity,p.note,TRUE FROM partner_sparepart_history p LEFT JOIN fleet f ON (f.plate=p.plate OR f.unit=p.unit_no) AND f.is_deleted=0 ORDER BY date DESC""")
        return out(rows)
    if route=="/reports/fleet" and method=="GET":
        return out(db_rows("""SELECT f.*,f.capacity AS kap,f."condition" AS cond,COUNT(DISTINCT m.no) maintenance_count,COUNT(DISTINCT c.no) complaint_count FROM fleet f LEFT JOIN maintenance m ON m.truck=f.plate AND m.is_deleted=0 LEFT JOIN complaints c ON c.truck=f.plate AND c.is_deleted=0 WHERE f.is_deleted=0 GROUP BY f.id ORDER BY f.id"""))
    if route=="/suggestions":
        with connection.cursor() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS jbsm_input_suggestions(
                id BIGSERIAL PRIMARY KEY, category VARCHAR(40) NOT NULL, value TEXT NOT NULL,
                use_count INTEGER NOT NULL DEFAULT 1, last_used TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(category,value))""")
        if method=="GET":
            rows=db_rows("SELECT category,value,use_count AS count FROM jbsm_input_suggestions WHERE length(trim(value))>0 ORDER BY use_count DESC,value ASC LIMIT 1500")
            result={}
            for item in rows: result.setdefault(item["category"],[]).append({"value":item["value"],"count":item["count"]})
            return out({"suggestions":result})
        if method=="POST":
            d=body(req); category=str(d.get("category","")).strip(); value=str(d.get("value","")).strip()
            if category not in ["part","unit","plate","driver","complaint","maintenance","type","capacity","supplier"]:return err("Kategori saran tidak valid.",422)
            if not value or len(value)>250:return err("Nilai saran wajib diisi (maksimal 250 karakter).",422)
            db_exec("""INSERT INTO jbsm_input_suggestions(category,value,use_count,last_used) VALUES(%s,%s,1,CURRENT_TIMESTAMP)
                ON CONFLICT(category,value) DO UPDATE SET use_count=jbsm_input_suggestions.use_count+1,last_used=CURRENT_TIMESTAMP""",(category,value))
            return out({"success":True})
    if route in ("/imports/fleet","/imports/drivers") and method=="POST":
        if role!="admin":return err("Akses ditolak.",403)
        d=body(req)
        if route in ("/imports/fleet","/imports/drivers"):
            rows=d.get("rows") or []; kind=route.rsplit("/",1)[1]; success=[]; errors=[]
            if not isinstance(rows,list) or len(rows)>1000:return err("Data impor tidak valid atau melebihi 1.000 baris.",422)
            for i,r in enumerate(rows,2):
                rn=r.get("_row") or i
                try:
                    def _txt(*keys):
                        for k in keys:
                            v=r.get(k)
                            if v not in (None,""):return str(v).strip()
                        return ""
                    status=_txt("status") or "Aktif"
                    if status.lower() not in ("aktif","nonaktif"):raise ValueError("Status harus Aktif atau Nonaktif")
                    status="Aktif" if status.lower()=="aktif" else "Nonaktif"
                    if kind=="fleet":
                        unit=_txt("unit","no_unit"); plate=_txt("plate","nomor_polisi"); typ=_txt("type","tipe")
                        if not unit or not plate or not typ:raise ValueError("Nomor unit, nomor polisi, dan tipe wajib diisi")
                        if db_one("SELECT 1 AS x FROM fleet WHERE plate=%s AND is_deleted=0",(plate,)):raise ValueError("Nomor polisi "+plate+" sudah terdaftar")
                        cond=(_txt("condition","kondisi") or "normal").lower()
                        if cond not in ("normal","periksa","maintenance","mendesak"):raise ValueError("Kondisi harus normal, periksa, maintenance, atau mendesak")
                        year=_txt("year","tahun"); km=_txt("km")
                        try:year=int(float(year)) if year else None
                        except ValueError:raise ValueError("Tahun harus berupa angka")
                        if year is not None and not 1950<=year<=2100:raise ValueError("Tahun tidak masuk akal")
                        try:km=float(km.replace(".","").replace(",",".")) if km else None
                        except ValueError:raise ValueError("KM harus berupa angka (kosongkan jika odometer tidak berfungsi)")
                        if km is not None and km<0:raise ValueError("KM tidak boleh negatif")
                        km_source=_txt("km_source") or ("Import" if km is not None else "Tidak tersedia")
                        ident=uid("TRK-","fleet","id")
                        db_exec('INSERT INTO fleet(id,unit,plate,type,capacity,year,km,km_source,"condition",status,is_deleted) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,0)',(ident,unit,plate,typ,_txt("capacity","kapasitas") or "5.000 Ltr",year,km,km_source,cond,status))
                        success.append({"row":rn,"id":ident,"identity":plate})
                    else:
                        name=_txt("name","nama")
                        if not name:raise ValueError("Nama sopir wajib diisi")
                        plate=_txt("plate","nomor_polisi") or None
                        if plate and not db_one("SELECT 1 AS x FROM fleet WHERE plate=%s AND is_deleted=0",(plate,)):raise ValueError("Nomor polisi "+plate+" belum ada di Data Armada (impor armada lebih dulu)")
                        ident=uid("DRV-","drivers","id")
                        db_exec("INSERT INTO drivers(id,name,phone,plate,status,is_deleted) VALUES(%s,%s,%s,%s,%s,0)",(ident,name,_txt("phone","telepon") or "—",plate,status))
                        success.append({"row":rn,"id":ident,"identity":name})
                except Exception as ex: errors.append({"row":rn,"reason":str(ex)})
            return out({"success":True,"kind":kind,"inserted":len(success),"failed":len(errors),"results":success,"errors":errors})
        return err("Endpoint impor belum didukung.",501)
    # Partner sparepart import remains separate and intentionally does not touch the live PHP database.
    if route=="/imports/partner-spareparts" and method=="POST":
        if role!="admin":return err("Akses ditolak.",403)
        d=body(req); rows=d.get("rows") or []
        with connection.cursor() as c:
            c.execute("""CREATE TABLE IF NOT EXISTS partner_sparepart_history(id BIGSERIAL PRIMARY KEY,transaction_date DATE,unit_no VARCHAR(100),driver_name VARCHAR(200),plate VARCHAR(100),vehicle_type VARCHAR(150),capacity VARCHAR(100),item_name VARCHAR(300) NOT NULL,quantity NUMERIC(14,3) NOT NULL DEFAULT 0,unit_name VARCHAR(50),unit_price NUMERIC(16,2),supplier VARCHAR(250),note TEXT,row_hash CHAR(64) UNIQUE NOT NULL,import_batch VARCHAR(100),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)""")
            count=0
            for r in rows:
                item=str(r.get("item_name") or r.get("sparepart") or r.get("nama_barang") or "").strip()
                if not item:continue
                canonical=json.dumps(r,sort_keys=True,ensure_ascii=False,default=str)
                h=hashlib.sha256(canonical.encode()).hexdigest()
                c.execute("""INSERT INTO partner_sparepart_history(transaction_date,unit_no,driver_name,plate,vehicle_type,capacity,item_name,quantity,unit_name,unit_price,supplier,note,row_hash,import_batch)
                  VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(row_hash) DO NOTHING""",(parse_date(r.get("transaction_date")) if r.get("transaction_date") else None,r.get("unit_no"),r.get("driver_name"),r.get("plate"),r.get("vehicle_type"),r.get("capacity"),item,r.get("quantity") or 0,r.get("unit_name"),r.get("unit_price"),r.get("supplier"),r.get("note"),h,d.get("batch") or "django-import"))
                count+=c.rowcount
        return out({"success":True,"inserted":count,"received":len(rows),"duplicates":max(0,len(rows)-count),"failed":0})
    if route=="/imports/partner-spareparts" and method=="DELETE":
        if role!="admin":return err("Akses ditolak.",403)
        db_exec("DELETE FROM partner_sparepart_history");return out({"status":"ok"})
    m=re.match(r"^/imports/partner-spareparts/(\d+)$",route)
    if m and method=="DELETE":
        if role!="admin":return err("Akses ditolak.",403)
        db_exec("DELETE FROM partner_sparepart_history WHERE id=%s",(m.group(1),));return out({"status":"ok"})
    if route=="/uploads" and method=="GET":
        sql="""SELECT a.*,COALESCE(m.truck,c.truck,fa.plate) truck,COALESCE(fm.unit,fc.unit,fa.unit) unit,
        COALESCE(m.date,c.date,a.uploaded_at::date) event_date,COALESCE(m.type,c.category,'Arsip Armada') event_type,COALESCE(m.no,c.no,a.entity_no) reference_no
        FROM attachments a LEFT JOIN maintenance m ON a.entity_type='maintenance' AND m.no=a.entity_no LEFT JOIN complaints c ON a.entity_type='complaint' AND c.no=a.entity_no
        LEFT JOIN fleet fm ON fm.plate=m.truck AND fm.is_deleted=0 LEFT JOIN fleet fc ON fc.plate=c.truck AND fc.is_deleted=0 LEFT JOIN fleet fa ON a.entity_type='fleet_archive' AND fa.plate=a.fleet_plate AND fa.is_deleted=0
        WHERE a.is_deleted=0 ORDER BY a.uploaded_at DESC"""
        _args=[];_conds=[]
        if req.GET.get("entity_type"):_conds.append("a.entity_type=%s");_args.append(req.GET.get("entity_type"))
        if req.GET.get("entity_no"):_conds.append("a.entity_no=%s");_args.append(req.GET.get("entity_no"))
        if req.GET.get("document_type"):_conds.append("a.document_type=%s");_args.append(req.GET.get("document_type"))
        if req.GET.get("truck"):_conds.append("COALESCE(m.truck,c.truck,fa.plate)=%s");_args.append(req.GET.get("truck"))
        if req.GET.get("start"):_conds.append("COALESCE(m.date,c.date,a.uploaded_at::date)>=%s::date");_args.append(req.GET.get("start"))
        if req.GET.get("end"):_conds.append("COALESCE(m.date,c.date,a.uploaded_at::date)<=%s::date");_args.append(req.GET.get("end"))
        if req.GET.get("q"):
            _like="%"+req.GET.get("q")+"%"
            _conds.append("(a.original_name ILIKE %s OR a.entity_no ILIKE %s OR COALESCE(m.truck,c.truck,fa.plate) ILIKE %s OR COALESCE(fm.unit,fc.unit,fa.unit) ILIKE %s)")
            _args.extend([_like,_like,_like,_like])
        if role=="sopir":_conds.append("COALESCE(m.truck,c.truck,fa.plate)=%s");_args.append(own_plate or "")
        if _conds:sql=sql.replace("WHERE a.is_deleted=0 ORDER BY","WHERE a.is_deleted=0 AND "+" AND ".join(_conds)+" ORDER BY")
        return out(db_rows(sql,_args))
    if route=="/uploads" and method=="POST":
        if role not in ("admin","sopir"):return err("Akses ditolak. Pimpinan hanya dapat melihat data.",403)
        entity_type=str(req.POST.get("entity_type","maintenance")).strip()
        entity_no=str(req.POST.get("entity_no","")).strip()
        fleet_plate=str(req.POST.get("fleet_plate","")).strip() or None
        document_type=str(req.POST.get("document_type","other")).strip()
        description=str(req.POST.get("description","")).strip() or None
        if entity_type not in ALLOWED_ENTITY_TYPES:return err("Jenis entitas dokumentasi tidak valid.",422)
        if document_type not in ALLOWED_DOCUMENT_TYPES:return err("Jenis dokumentasi tidak valid.",422)
        if entity_type=="fleet_archive":
            if not fleet_plate or not db_one("SELECT plate FROM fleet WHERE plate=%s AND is_deleted=0",(fleet_plate,)):
                return err("Pilih armada yang valid untuk arsip dokumentasi.",422)
            entity_no=entity_no or fleet_plate
        else:
            if not entity_no:return err("Nomor referensi dokumentasi wajib diisi.",422)
            if entity_type=="maintenance":
                ent=db_one("SELECT no,truck FROM maintenance WHERE no=%s AND is_deleted=0",(entity_no,))
            else:
                ent=db_one("SELECT no,truck FROM complaints WHERE no=%s AND is_deleted=0",(entity_no,))
            if not ent:return err("Data referensi dokumentasi tidak ditemukan.",404)
            fleet_plate=fleet_plate or ent.get("truck")
        if role=="sopir":
            if entity_type=="complaint":
                _own=db_one("SELECT no FROM complaints WHERE no=%s AND is_deleted=0 AND (truck=%s OR driver_id=%s)",(entity_no,own_plate or "",u.get("driver_id") or ""))
            elif entity_type=="maintenance" and document_type=="after":
                _own=db_one("SELECT no FROM maintenance WHERE no=%s AND is_deleted=0 AND truck=%s",(entity_no,own_plate or ""))
            else:_own=None
            if not _own:return err("Akses ditolak.",403)
        f=req.FILES.get("file")
        if not f:return err("File belum dipilih.",422)
        if f.size>50*1024*1024:return err("Ukuran file maksimal 50 MB.",422)
        folder=settings.MEDIA_ROOT/"documents";folder.mkdir(parents=True,exist_ok=True)
        safe_name=_safe_filename(f.name)
        mime,upload_error=_validate_upload(f,safe_name)
        if upload_error:return err(upload_error,422)
        stored=f"{uuid.uuid4().hex}_{safe_name}"
        dest=folder/stored
        with open(dest,"wb") as handle:
            for chunk in f.chunks():handle.write(chunk)
        with connection.cursor() as c:
            c.execute("""INSERT INTO attachments(entity_type,entity_no,fleet_plate,original_name,file_path,mime_type,file_size,document_type,description,is_deleted)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,0) RETURNING id""",(entity_type,entity_no,fleet_plate,safe_name,f"uploads/documents/{stored}",mime,f.size,document_type,description))
            ident=c.fetchone()[0]
        _audit("attachment_uploaded",req,u["username"],f"{entity_type}:{entity_no}")
        return out({"status":"ok","id":ident,"original_name":safe_name,"file_path":f"/api/v1/uploads/file/{ident}"},201)
    m=re.match(r"^/uploads/file/(\d+)$",route)
    if m and method=="GET":
        a=db_one("SELECT * FROM attachments WHERE id=%s AND is_deleted=0",(m.group(1),))
        if not a:return err("File dokumentasi tidak ditemukan.",404)
        if role=="sopir":
            _ok=db_one("""SELECT a.id FROM attachments a LEFT JOIN maintenance m ON a.entity_type='maintenance' AND m.no=a.entity_no LEFT JOIN complaints c ON a.entity_type='complaint' AND c.no=a.entity_no LEFT JOIN fleet fa ON a.entity_type='fleet_archive' AND fa.plate=a.fleet_plate WHERE a.id=%s AND COALESCE(m.truck,c.truck,fa.plate)=%s""",(a["id"],own_plate or ""))
            if not _ok:return err("Akses ditolak.",403)
        path=(settings.BASE_DIR/a["file_path"]).resolve()
        if not _path_under(settings.MEDIA_ROOT,path) or not path.is_file():return err("File tidak ditemukan di storage.",404)
        _mime=(a.get("mime_type") or "application/octet-stream").lower()
        _inline=_mime in INLINE_SAFE_MIME
        response=FileResponse(open(path,"rb"),content_type=_mime if _inline else "application/octet-stream")
        response["Content-Disposition"]=("inline" if _inline else "attachment")+"; filename*=UTF-8''"+iri_to_uri(_safe_filename(a["original_name"]))
        response["X-Content-Type-Options"]="nosniff"
        response["Cache-Control"]="private, no-store"
        return response
    m=re.match(r"^/uploads/(\d+)$",route)
    if m and method=="DELETE":
        if role!="admin":return err("Akses ditolak.",403)
        db_exec("UPDATE attachments SET is_deleted=1 WHERE id=%s",(m.group(1),))
        _audit("attachment_deleted",req,u["username"],m.group(1))
        return out({"status":"ok"})
    if route=="/uploads/export" and method=="GET":
        if role not in ("admin","pimpinan"):return err("Akses ditolak.",403)
        rows=db_rows("SELECT * FROM attachments WHERE is_deleted=0 ORDER BY uploaded_at DESC")
        memory=io.BytesIO()
        with zipfile.ZipFile(memory,"w",zipfile.ZIP_DEFLATED) as z:
            for a in rows:
                path=(settings.BASE_DIR/a["file_path"]).resolve()
                if path.is_file() and _path_under(settings.MEDIA_ROOT,path):
                    z.write(path,arcname=f"{a['entity_type']}/{_safe_filename(a['original_name'])}")
        memory.seek(0);resp=HttpResponse(memory.getvalue(),content_type="application/zip");resp["Content-Disposition"]='attachment; filename="jbsm-dokumentasi.zip"';return resp
    return err("Not Found",404)
