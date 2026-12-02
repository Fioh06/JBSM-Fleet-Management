import os
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name, default=False):
    value = str(os.getenv(name, "1" if default else "0")).strip().lower()
    return value in ("1", "true", "yes", "on")


# Small .env loader so the project has no extra dotenv dependency.
# Default: <project>/.env. Set JBSM_ENV_FILE to use another absolute/relative path.
_env_path = os.getenv("JBSM_ENV_FILE", "").strip()
if _env_path:
    _candidate = Path(_env_path)
    _env_file = _candidate if _candidate.is_absolute() else BASE_DIR / _candidate
else:
    _env_file = BASE_DIR / ".env"
if _env_file.exists():
    for _line in _env_file.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if _line and not _line.startswith("#") and "=" in _line:
            _key, _value = _line.split("=", 1)
            os.environ.setdefault(_key.strip(), _value.strip().strip('"').strip("'"))

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "").strip()
if len(SECRET_KEY) < 50 or SECRET_KEY.lower().startswith(("ganti-", "ganti_", "change-", "change_", "isi-", "isi_")):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY wajib diisi minimal 50 karakter acak. "
        "Jalankan: python -c \"import secrets; print(secrets.token_urlsafe(64))\""
    )

DEBUG = env_bool("DJANGO_DEBUG", False)
ALLOWED_HOSTS = [
    x.strip()
    for x in os.getenv("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost,testserver").split(",")
    if x.strip()
]
CSRF_TRUSTED_ORIGINS = [
    x.strip()
    for x in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",")
    if x.strip()
]

INSTALLED_APPS = ["django.contrib.contenttypes", "django.contrib.staticfiles", "fleet_api"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "jbsm_project.middleware.SecurityHeadersMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "jbsm_project.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [BASE_DIR / "templates"],
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.debug",
        "django.template.context_processors.request",
    ]},
}]
WSGI_APPLICATION = "jbsm_project.wsgi.application"

DB_NAME = os.getenv("DB_NAME", "jbsm_app").strip()
ALLOWED_DB_NAMES = {
    x.strip()
    for x in os.getenv("DJANGO_ALLOWED_DB_NAMES", "jbsm_app,jbsm_fleet_test").split(",")
    if x.strip()
}
if DB_NAME not in ALLOWED_DB_NAMES:
    raise ImproperlyConfigured(
        "DB_NAME tidak diizinkan. Gunakan jbsm_app/jbsm_fleet_test atau tambahkan "
        "nama database yang aman ke DJANGO_ALLOWED_DB_NAMES. "
        "Jangan arahkan Django ke database PHP produksi."
    )

DATABASES = {"default": {
    "ENGINE": "django.db.backends.postgresql",
    "NAME": DB_NAME,
    "USER": os.getenv("DB_USER", "postgres"),
    "PASSWORD": os.getenv("DB_PASSWORD", ""),
    "HOST": os.getenv("DB_HOST", "127.0.0.1"),
    "PORT": os.getenv("DB_PORT", "5432"),
    "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
    "CONN_HEALTH_CHECKS": True,
    "OPTIONS": {"sslmode": os.getenv("DB_SSLMODE", "prefer")},
}}

LANGUAGE_CODE = "id"
TIME_ZONE = "Asia/Makassar"
USE_I18N = True
USE_TZ = False

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "frontend", BASE_DIR / "source"]
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
FILE_UPLOAD_MAX_MEMORY_SIZE = 52 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 55 * 1024 * 1024
MEDIA_ROOT = BASE_DIR / "uploads"
MEDIA_URL = "/uploads/"

# ---- Security / HTTPS ----
# Local HTTP: leave DJANGO_SECURE_SSL_REDIRECT=0.
# VPS with HTTPS: set DJANGO_SECURE_SSL_REDIRECT=1 and DJANGO_SECURE_HSTS_SECONDS=31536000.
SECURE_SSL_REDIRECT = env_bool("DJANGO_SECURE_SSL_REDIRECT", False)
SECURE_HSTS_SECONDS = int(os.getenv("DJANGO_SECURE_HSTS_SECONDS", "0"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
SECURE_HSTS_PRELOAD = env_bool("DJANGO_SECURE_HSTS_PRELOAD", False)
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False
CSRF_COOKIE_SAMESITE = "Lax"

_cookie_secure_env = os.getenv("DJANGO_COOKIE_SECURE", "").strip()
JBSM_COOKIE_SECURE = env_bool("DJANGO_COOKIE_SECURE", not DEBUG) if _cookie_secure_env else (not DEBUG)
SESSION_COOKIE_SECURE = JBSM_COOKIE_SECURE
CSRF_COOKIE_SECURE = JBSM_COOKIE_SECURE

if env_bool("DJANGO_BEHIND_PROXY", False):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
if env_bool("DJANGO_USE_X_FORWARDED_HOST", False):
    USE_X_FORWARDED_HOST = True

# ---- Logging / audit trail ----
LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {"format": "{asctime} {levelname} {name} {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "verbose"},
        "file": {
            "class": "logging.handlers.RotatingFileHandler",
            "filename": str(LOG_DIR / "jbsm.log"),
            "maxBytes": 10 * 1024 * 1024,
            "backupCount": 5,
            "formatter": "verbose",
            "encoding": "utf-8",
        },
    },
    "loggers": {
        "django": {"handlers": ["console", "file"], "level": "INFO", "propagate": False},
        "jbsm.security": {"handlers": ["console", "file"], "level": "INFO", "propagate": False},
    },
}

# ---- Optional Sentry (only active when SENTRY_DSN is set) ----
SENTRY_DSN = os.getenv("SENTRY_DSN", "").strip()
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration

        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[DjangoIntegration()],
            send_default_pii=False,
            traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0")),
            environment=os.getenv("SENTRY_ENVIRONMENT", "production"),
        )
    except ImportError:
        pass
