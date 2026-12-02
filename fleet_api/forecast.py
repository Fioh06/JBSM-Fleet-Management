"""Perkiraan biaya pemeliharaan bulan depan dengan metode statistik sederhana (tanpa machine learning).

Prinsip:
  * Hanya memakai riwayat biaya pemeliharaan per bulan; tidak memakai KM atau usia kendaraan karena tidak semua odometer berfungsi.
  * Tidak menebak bila data belum cukup: hasilnya kosong ("Data belum cukup"), bukan angka karangan.
  * Metode diuji terhadap data historis (walk-forward: bulan ke-t diperkirakan hanya dari bulan sebelumnya) dan dibandingkan
    dengan tebakan sederhana, supaya pengguna tahu seberapa layak perkiraan ini dipercaya.
  * Hasilnya informasi pendukung. Keputusan tentang kendaraan tetap di tangan manajemen.
Modul ini murni Python (pustaka standar) sehingga mudah diuji tanpa database.
"""

MIN_MONTHS_SES = 6        # penghalusan eksponensial dipakai bila ada >= 6 bulan data
MIN_MONTHS_MEAN = 3       # rata-rata butuh >= 3 bulan data
ALPHAS = [i / 10 for i in range(1, 10)]
METHOD_LABELS = {"mean3": "Rata-rata 3 bulan terakhir", "meanall": "Rata-rata seluruh riwayat",
                 "ses": "Penghalusan eksponensial", "last": "Sama dengan bulan lalu"}


def month_index(d):
    return d.year * 12 + d.month - 1


def month_label(i):
    y, m = divmod(i, 12)
    return "%04d-%02d" % (y, m + 1)


def monthly_series(entries, today):
    """entries: [(date, biaya)] -> (label_bulan, nilai). Dari bulan pertama berdata sampai bulan LENGKAP terakhir.
    Bulan berjalan tidak dipakai karena datanya belum lengkap. Bulan tanpa pengeluaran dihitung 0."""
    cur = month_index(today)
    totals = {}
    for d, c in entries:
        if d is None:
            continue
        i = month_index(d)
        if i >= cur:
            continue
        totals[i] = totals.get(i, 0.0) + float(c or 0)
    if not totals:
        return [], []
    lo = min(totals)
    idx = list(range(lo, cur))
    return [month_label(i) for i in idx], [totals.get(i, 0.0) for i in idx]


def _ses(y, alpha):
    level = y[0]
    sse = 0.0
    errs = []
    for t in range(1, len(y)):
        e = y[t] - level
        sse += e * e
        errs.append(abs(e))
        level = alpha * y[t] + (1 - alpha) * level
    return level, sse, errs


def forecast_cost(y, method="mean3"):
    """Perkiraan biaya bulan berikutnya dari deret bulanan y. None bila data < 3 bulan.
    method: mean3 | meanall | ses (ses butuh >= 6 bulan, jika kurang memakai mean3)."""
    n = len(y)
    if n < MIN_MONTHS_MEAN:
        return None
    if method == "ses" and n >= MIN_MONTHS_SES:
        best = None
        for a in ALPHAS:
            level, sse, errs = _ses(y, a)
            if best is None or sse < best[1]:
                best = (a, sse, level, errs)
        a, _sse, level, errs = best
        return {"value": max(0.0, level), "method": "Penghalusan eksponensial (alpha %.1f)" % a, "key": "ses",
                "alpha": a, "mae": sum(errs) / len(errs), "months": n}
    key = "meanall" if method == "meanall" else "mean3"
    f = sum(y) / n if key == "meanall" else sum(y[-3:]) / 3.0
    # kisaran: galat rata-rata bila metode yang sama dipakai pada riwayat sendiri (tebak bulan t dari bulan sebelumnya)
    errs = []
    for t in range(3, n):
        tr = y[:t]
        errs.append(abs(y[t] - (sum(tr) / len(tr) if key == "meanall" else sum(tr[-3:]) / 3.0)))
    return {"value": max(0.0, f), "method": METHOD_LABELS[key], "key": key, "alpha": None,
            "mae": (sum(errs) / len(errs)) if errs else None, "months": n}


def cost_trend(y):
    if len(y) < 6:
        return "Tidak cukup data"
    new, old = sum(y[-3:]) / 3.0, sum(y[-6:-3]) / 3.0
    if old == 0 and new == 0:
        return "Stabil"
    if new > old * 1.15:
        return "Naik"
    if new < old * 0.85:
        return "Turun"
    return "Stabil"


def reliability_note(tests):
    if tests == 0:
        return "Belum ada pengujian."
    if tests < 10:
        return "Jumlah pengujian masih sedikit (%d), hasilnya hanya indikatif." % tests
    return "Berdasarkan %d pengujian." % tests


def evaluate_cost_methods(series_list):
    """Uji walk-forward: bulan ke-t (t >= 3) diperkirakan hanya dari bulan sebelumnya, lalu dibandingkan dengan
    nilai sebenarnya. Hanya deret dengan >= 6 bulan yang diuji. Metode terbaik (galat terkecil) dipilih."""
    keys = ["last", "mean3", "meanall", "ses"]
    err = {k: 0.0 for k in keys}
    n = units = 0
    for y in series_list:
        if len(y) < MIN_MONTHS_SES:
            continue
        units += 1
        for t in range(3, len(y)):
            tr = y[:t]
            err["last"] += abs(y[t] - tr[-1])
            for k in ("mean3", "meanall", "ses"):
                err[k] += abs(y[t] - forecast_cost(tr, k)["value"])
            n += 1
    res = {"tests": n, "units": units, "candidates": [], "chosen": "mean3", "verdict": "Belum bisa diuji",
           "improvement_pct": None, "note": reliability_note(n)}
    if n == 0:
        res["note"] = "Belum ada deret dengan riwayat minimal 6 bulan, jadi akurasi belum bisa diuji. Sementara dipakai rata-rata 3 bulan terakhir."
        return res
    res["candidates"] = [{"key": k, "label": METHOD_LABELS[k], "mae": err[k] / n} for k in keys]
    chosen = min(("mean3", "meanall", "ses"), key=lambda k: err[k])
    res["chosen"] = chosen
    if err["last"] > 0:
        res["improvement_pct"] = round((err["last"] - err[chosen]) / err["last"] * 100)
    res["verdict"] = ("Lebih akurat dari tebakan 'sama dengan bulan lalu'" if err[chosen] < err["last"]
                      else "Belum lebih akurat dari tebakan 'sama dengan bulan lalu'")
    return res


def unit_forecast(plate, maint_rows, today, method="mean3"):
    """maint_rows: [{date, cost}] untuk satu unit."""
    labels, y = monthly_series([(r["date"], r.get("cost")) for r in maint_rows], today)
    cf = forecast_cost(y, method)
    low = high = None
    if cf and cf["mae"] is not None:
        low, high = max(0.0, cf["value"] - cf["mae"]), cf["value"] + cf["mae"]
    return {"plate": plate, "history_months": len(y), "series": [round(v) for v in y], "series_labels": labels,
            "total_cost": round(sum(y)), "avg_monthly": round(sum(y) / len(y)) if y else None,
            "cost_forecast": None if cf is None else round(cf["value"]), "cost_low": None if low is None else round(low),
            "cost_high": None if high is None else round(high), "cost_method": None if cf is None else cf["method"],
            "cost_trend": cost_trend(y)}
