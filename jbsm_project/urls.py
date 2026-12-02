from django.urls import re_path, path
from django.shortcuts import render, redirect
from django.http import Http404, HttpResponse
from pathlib import Path
from django.conf import settings
from fleet_api.views import dispatch


def _resolve_under(root, path):
    root = Path(root).resolve()
    target = (root / path).resolve()
    try:
        target.relative_to(root)
    except ValueError:
        raise Http404()
    return target


def home(request):
    return render(request, "index.html")


def legacy_frontend(request, path=""):
    # Keep old bookmarks working, but serve the Django-template version.
    if path in ("", "index.html"):
        return redirect("/")
    target = _resolve_under(settings.BASE_DIR / "frontend", path)
    if not target.is_file():
        raise Http404()
    ext = target.suffix.lower()
    content_types = {".css":"text/css; charset=utf-8", ".js":"application/javascript; charset=utf-8", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".svg":"image/svg+xml", ".webp":"image/webp", ".ico":"image/x-icon", ".json":"application/json"}
    return HttpResponse(target.read_bytes(), content_type=content_types.get(ext, "application/octet-stream"))


def source_asset(request, path=""):
    target = _resolve_under(settings.BASE_DIR / "source", path)
    if not target.is_file():
        raise Http404()
    return HttpResponse(target.read_bytes(), content_type="image/png" if target.suffix.lower()==".png" else "application/octet-stream")

urlpatterns = [
    path("", home, name="home"),
    re_path(r"^frontend/?$", legacy_frontend),
    re_path(r"^frontend/(?P<path>.*)$", legacy_frontend),
    re_path(r"^source/(?P<path>.*)$", source_asset),
    re_path(r"^api/v1/?$", lambda request: dispatch(request, "")),
    re_path(r"^api/v1/(?P<route>.*)$", dispatch),
]
