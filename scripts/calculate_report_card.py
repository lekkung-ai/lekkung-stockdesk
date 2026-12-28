"""
calculate_report_card.py — historical forward-return performance per scan.

For each scan (sepa / kell / breakout / lekkung_growth / ppbp), walks every
daily snapshot under data/history/<date>/ and, for each ticker's FIRST
appearance of a run (consecutive re-appearances don't count as new entries),
computes forward return at D+5 / D+10 / D+20 trading days — entry price is
the Close on D+1 (the day after the signal, since scans run after market
close and D+1 is the earliest realistic fill), and horizons are measured
from D (not from the entry day) per the exact assumption baked into the
output JSON.

Data sources:
  - Pick lists:    data/history/<date>/{sepa,oliver_kell,breakout,lekkung,ppbp}.json
  - Price history: data_engine's data/history/<TICKER>.csv (Date-indexed OHLCV,
                    ~3 years back — a completely different "history" dir than
                    the one above, despite the same name; lives in the sibling
                    data_engine repo, not stockdesk)
  - SET Index:      data/scans/breadth.json -> set_index (already fetched by
                    calculate_breadth.py, reused here instead of a second
                    yfinance call)

Price window: Yahoo period1/period2 from PRICE_LOOKBACK_BUFFER_DAYS before the
earliest signal date of any scan up to today, so every signal has a D row
(a fixed range=3mo silently dropped every signal older than ~3 months).

Trading calendar: Yahoo returns rows for Thai holidays (e.g. 2026-07-28/29,
2026-08-12) with Volume 0 and the previous Close. Counting them as trading days
shifts D+N and produces fake 0% returns. A date is a trading day only when at
least TRADING_DAY_MIN_ACTIVE_SHARE of tickers with a row that day have
Volume > 0; other dates are removed from every series (and the SET series)
before any D+N lookup.

Output: data/scans/report_card.json

Run AFTER the daily snapshot step (so today's picks are included) and after
compute_scan_days.py. Non-fatal on missing data — always produces valid JSON,
degrading gracefully (n=0 for horizons that don't have enough forward data yet).

Usage:
    python -X utf8 calculate_report_card.py
    python -X utf8 calculate_report_card.py --out <scratch>/report_card.json   # testing
"""

import argparse
import bisect
import csv
import json
import math
import os
import random
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone, timedelta

from scan_calendar import valid_dates
from scan_setups import SETUP_GAP_DAYS, history_dates, scan_calendar, split_setups

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
STOCKDESK_DIR = os.path.dirname(SCRIPT_DIR)
HIST_DIR = os.path.join(STOCKDESK_DIR, "data", "history")
SCANS_DIR = os.path.join(STOCKDESK_DIR, "data", "scans")
OUT_FILE = os.path.join(SCANS_DIR, "report_card.json")

# data_engine lives as a sibling repo, not inside stockdesk — same layout
# update_stockdesk.bat already assumes (DATA_ENGINE_DIR). Overridable via
# env var so this still works if the sibling layout ever changes.
DATA_ENGINE_HISTORY_DIR = os.environ.get(
    "DATA_ENGINE_HISTORY_DIR",
    os.path.normpath(os.path.join(STOCKDESK_DIR, "..", "..", "..", "Stock Agent", "data_engine", "data", "history")),
)

HORIZONS = [5, 10, 20]

# Price window starts this many calendar days before the earliest signal, so
# the signal day D itself is always inside the fetched series.
PRICE_LOOKBACK_BUFFER_DAYS = 14

# A date is a trading day when >= this share of tickers with a row that day
# traded (Volume > 0). Holiday rows from Yahoo have Volume 0 for everyone.
TRADING_DAY_MIN_ACTIVE_SHARE = 0.5

# |return| below this counts as flat (r == 0), guarding float noise.
FLAT_EPS = 1e-9

# report-card key -> history/scan filename (without .json)
SCANNERS = {
    "sepa": "sepa",
    "kell": "oliver_kell",
    "breakout": "breakout",
    "lekkung_growth": "lekkung",
    "ppbp": "ppbp",
    "oneil": "oneil",
}

# สแกนที่เพิ่ม 2026-12-28 · วันติดสแกนมาจากแหล่งอื่น แต่วัดด้วยฟังก์ชันชุดเดียวกับ SCANNERS ทุกตัว
# ไม่อยู่ในผลรวม by_light / ช่วงวันที่ของไฟล์ / drop guard · ตัวใดพัง = ข้ามตัวนั้น สแกนเดิมต้องออกครบ
TV_SCANS = {
    "efin": "th_efin_formula",
    "runtrend": "th_quality_uptrend",
    "fin_vol": "th_fin_and_volume",
    "top_gainer": "th_top_gainer_daytrade",
    "high52": "th_52w_high",
}
EXTRA_SCANS = (*TV_SCANS, "lekkung_daytrade", "vcp")
NEXT_DAY_SCANS = ("top_gainer", "lekkung_daytrade")
VCP_MIN_T = 2  # = READY_MIN_T ของ lib/strategyPage.ts (isVcpRow) · test_report_card.py เทียบกับ TypeScript


def load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def tickers_of(data) -> set:
    if data is None:
        return set()
    rows = data if isinstance(data, list) else data.get("data", [])
    out = set()
    for r in rows:
        t = r.get("Ticker") or r.get("ticker")
        if t:
            out.add(t)
    return out


def is_vcp_row(r) -> bool:
    """กติกาเดียวกับ isVcpRow ใน lib/strategyPage.ts"""
    try:
        t = float(r.get("VCP_T") or 0)
    except (TypeError, ValueError):
        t = 0.0
    return math.isfinite(t) and t >= VCP_MIN_T and r.get("VCP_Contracting") is True


def tv_scan_days(history, today, scan_id):
    """วันสแกนของสูตร TradingView 1 ตัว → {วันที่: (src, set(ticker))}
    history = tv_scans_history.json (มีวันที่ = ดึงสำเร็จ) · today = tv_scans.json (ใช้เฉพาะเมื่อ ok)
    วันที่ไม่มีในไฟล์ / ล้มเหลว = ไม่ใช่วันสแกน (ไม่ใช่ "ไม่มีหุ้นติด")"""
    out = {}
    scans = history.get("scans") if isinstance(history, dict) else None
    for d, x in ((scans or {}).get(scan_id) or {}).items():
        if isinstance(x, dict) and isinstance(x.get("tickers"), list) and x.get("ok") is not False:
            out[d] = (x.get("src") or "tv", {t for t in x["tickers"] if isinstance(t, str) and t})
    if isinstance(today, dict) and isinstance(today.get("trade_date"), str):
        now = (today.get("scans") or {}).get(scan_id)
        if isinstance(now, dict) and now.get("ok") is True and isinstance(now.get("tickers"), list):
            out[today["trade_date"]] = ("tv", {t for t in now["tickers"] if isinstance(t, str) and t})
    return out


def file_scan_days(hist_dir, dates, fname, keep=None, needs=None):
    """วันสแกนจาก data/history/<วัน>/<fname>.json → {วันที่: (None, set(ticker))}
    ไฟล์ไม่มี / อ่านไม่ได้ = ไม่ใช่วันสแกน · [] = สแกนได้แต่ไม่มีหุ้นติด · keep = ตัวกรองแถว
    needs = ฟิลด์ที่ต้องมีในไฟล์ (ก่อนมีฟิลด์นี้ยังไม่มีสแกน) · ไฟล์ว่างนับเมื่อเคยมีฟิลด์นี้แล้ว"""
    out, started = {}, needs is None
    for d in valid_dates(hist_dir, fname, dates):
        data = load_json(os.path.join(hist_dir, d, f"{fname}.json"))
        rows = data if isinstance(data, list) else data.get("data") if isinstance(data, dict) else None
        if not isinstance(rows, list):
            continue
        rows = [x for x in rows if isinstance(x, dict)]
        if needs is not None and rows:
            if not any(needs in x for x in rows):
                continue
            started = True
        if started:
            out[d] = (None, tickers_of([x for x in rows if keep is None or keep(x)]))
    return out


def load_extra_days(scan_key, hist_dir, dates, history, today):
    if scan_key in TV_SCANS:
        return tv_scan_days(history, today, TV_SCANS[scan_key])
    if scan_key == "lekkung_daytrade":
        return file_scan_days(hist_dir, dates, "lekkung_daytrade")
    if scan_key == "vcp":
        return file_scan_days(hist_dir, dates, "sepa", keep=is_vcp_row, needs="VCP_T")
    raise KeyError(scan_key)


def scan_input_of(days):
    """{วันที่: (src, set)} → ชุดเดียวกับที่ main ใช้: (วันสแกน, date_sets, ticker_hits, ปฏิทินวันธรรมดา)"""
    cal = [d for d in sorted(days) if date.fromisoformat(d).weekday() < 5]
    date_sets = {d: days[d][1] for d in cal}
    hits = {}
    for d in cal:
        for t in date_sets[d]:
            hits.setdefault(t, []).append(d)
    return cal, date_sets, sorted(hits.items()), cal


def source_ranges(days, cal):
    """ช่วงวันที่ของแต่ละแหล่ง (src) · ไม่มี src = []"""
    out = {}
    for d in cal:
        src = days[d][0]
        if src:
            x = out.setdefault(src, {"src": src, "first_date": d, "last_date": d, "n_days": 0})
            x["last_date"] = d
            x["n_days"] += 1
    return list(out.values())


def load_ticker_prices(ticker: str, start_date: str):
    """Returns a sorted list of (date_str, close_float, volume_float, high_float, low_float, open_float)
    for one ticker from Yahoo Finance Chart API, from start_date (YYYY-MM-DD) to now, or [] if missing."""
    sym = f"{ticker}.BK"
    period1 = int(datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())
    period2 = int(time.time()) + 86400
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
           f"?interval=1d&period1={period1}&period2={period2}")
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/json",
    }
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.load(resp)
            result = data.get("chart", {}).get("result", [])
            if not result:
                return []
            res = result[0]
            timestamps = res.get("timestamp", [])
            quote = res.get("indicators", {}).get("quote", [{}])[0]
            closes = quote.get("close", [])
            volumes = quote.get("volume", [])
            highs = quote.get("high", [])
            lows = quote.get("low", [])
            opens = quote.get("open", [])
            meta = res.get("meta", {})
            gmtoffset = meta.get("gmtoffset", 25200)
            tz = timezone(timedelta(seconds=gmtoffset))

            out = []
            for i, ts in enumerate(timestamps):
                if ts is None:
                    continue
                c = closes[i] if i < len(closes) else None
                if c is None:
                    continue
                v = volumes[i] if i < len(volumes) and volumes[i] is not None else 0.0
                h = highs[i] if i < len(highs) and highs[i] is not None else None
                l = lows[i] if i < len(lows) and lows[i] is not None else None
                o = opens[i] if i < len(opens) and opens[i] is not None else None
                dt = datetime.fromtimestamp(ts, tz=tz)
                date_str = dt.strftime("%Y-%m-%d")
                out.append((
                    date_str,
                    float(c),
                    float(v),
                    float(h) if h is not None else None,
                    float(l) if l is not None else None,
                    float(o) if o is not None else None,
                ))

            # One row per date (Yahoo can append a live duplicate of the last day); keep the latest.
            out = list({row[0]: row for row in out}.values())
            out.sort(key=lambda x: x[0])
            time.sleep(0.05)
            return out
        except Exception:
            time.sleep(0.3)
    return []


def load_set_index_series():
    """Returns a sorted list of (date_str, close_float, volume, high, low) for the SET Index."""
    breadth = load_json(os.path.join(SCANS_DIR, "breadth.json"))
    if not breadth or "set_index" not in breadth:
        return []
    rows = breadth["set_index"]
    if isinstance(rows, dict):
        rows = list(rows.values())
    out = [
        (r["date"], float(r["close"]), 1.0, float(r["close"]), float(r["close"]))
        for r in rows
        if r.get("date") and r.get("close") is not None
    ]
    out.sort(key=lambda x: x[0])
    return out


def non_trading_dates(price_map) -> set:
    """Dates that are not SET trading days, inferred from the fetched prices.

    price_map: ticker -> series of (date_str, close, volume, ...).
    A date is a trading day when at least TRADING_DAY_MIN_ACTIVE_SHARE of the
    tickers that have a row on that date have Volume > 0. Returns the other dates.
    """
    rows = {}
    active = {}
    for series in price_map.values():
        for row in series:
            d = row[0]
            rows[d] = rows.get(d, 0) + 1
            vol = row[2]
            if vol is not None and vol > 0:
                active[d] = active.get(d, 0) + 1
    return {d for d, n in rows.items() if active.get(d, 0) < TRADING_DAY_MIN_ACTIVE_SHARE * n}


def drop_dates(series, dates: set):
    """series without the rows whose date is in `dates`."""
    return [row for row in series if row[0] not in dates]


def build_date_index(series):
    """date_str -> row index, for O(1) lookups into a sorted series list."""
    return {row[0]: i for i, row in enumerate(series)}


OUTLIER_RETURN_THRESHOLD_PCT = 40.0


def _has_volume_halt(series, entry_idx: int, exit_idx: int) -> bool:
    """True if any day in [entry_idx, exit_idx] (inclusive) has zero/missing volume."""
    for i in range(entry_idx, exit_idx + 1):
        vol = series[i][2]
        if vol is None or vol <= 0:
            return True
    return False


def is_outlier_return(series, entry_idx: int, exit_idx: int, ret_pct) -> bool:
    """The D+N outlier_guard rule: |return| > OUTLIER_RETURN_THRESHOLD_PCT and a day
    with no trading between entry and exit (halt / suspension), so the price used
    is not one you could trade at."""
    return (
        ret_pct is not None and math.isfinite(ret_pct)
        and abs(ret_pct) > OUTLIER_RETURN_THRESHOLD_PCT
        and _has_volume_halt(series, entry_idx, exit_idx)
    )


def forward_return(series, date_index, signal_date: str, horizon: int):
    if signal_date not in date_index:
        return None, False
    d_idx = date_index[signal_date]
    entry_idx = d_idx + 1
    exit_idx = d_idx + horizon
    if exit_idx >= len(series) or entry_idx >= len(series):
        return None, False
    entry_price = series[entry_idx][1]
    exit_price = series[exit_idx][1]
    if entry_price <= 0:
        return None, False
    ret = (exit_price / entry_price - 1.0) * 100.0
    is_outlier = is_outlier_return(series, entry_idx, exit_idx, ret)
    return ret, is_outlier


def first_appearances(dates, date_sets):
    entries = []
    prev_set = set()
    for d in dates:
        cur_set = date_sets.get(d, set())
        for ticker in cur_set:
            if ticker not in prev_set:
                entries.append((ticker, d))
        prev_set = cur_set
    return entries


def win_flat_loss(returns):
    """(n_win, n_flat, n_loss) — flat means |r| < FLAT_EPS."""
    n_flat = sum(1 for r in returns if abs(r) < FLAT_EPS)
    n_win = sum(1 for r in returns if r >= FLAT_EPS)
    return n_win, n_flat, len(returns) - n_win - n_flat


def summarize_horizon(rows):
    n = len(rows)
    if n == 0:
        return {
            "n": 0, "avg_return_pct": None, "median_return_pct": None,
            "win_rate_pct": None, "avg_set_return_pct": None, "excess_return_pct": None,
            "n_win": 0, "n_flat": 0, "n_loss": 0, "flat_pct": None,
            "best5": [], "worst5": [],
        }
    returns = sorted(r["return_pct"] for r in rows)
    mid = n // 2
    median = returns[mid] if n % 2 == 1 else (returns[mid - 1] + returns[mid]) / 2
    avg = sum(returns) / n
    wins, flats, losses = win_flat_loss(returns)
    set_returns = [r["set_return_pct"] for r in rows if r["set_return_pct"] is not None]
    avg_set = sum(set_returns) / len(set_returns) if set_returns else None
    ranked = sorted(rows, key=lambda r: r["return_pct"])
    worst5 = [{"ticker": r["ticker"], "entry_date": r["entry_date"], "return_pct": round(r["return_pct"], 2)} for r in ranked[:5]]
    best5 = [{"ticker": r["ticker"], "entry_date": r["entry_date"], "return_pct": round(r["return_pct"], 2)} for r in ranked[-5:][::-1]]
    return {
        "n": n,
        "avg_return_pct": round(avg, 2),
        "median_return_pct": round(median, 2),
        "win_rate_pct": round(wins / n * 100, 2),
        "avg_set_return_pct": round(avg_set, 2) if avg_set is not None else None,
        "excess_return_pct": round(avg - avg_set, 2) if avg_set is not None else None,
        "n_win": wins,
        "n_flat": flats,
        "n_loss": losses,
        "flat_pct": round(flats / n * 100, 2),
        "best5": best5,
        "worst5": worst5,
    }


def _idx_on_or_before(dates, day):
    """Index of the last series date <= day, or None."""
    i = bisect.bisect_right(dates, day) - 1
    return i if i >= 0 else None


def _mfe_mae(series, entry_i, exit_i, entry_p):
    """Best high / worst low from the day AFTER entry to the exit day, vs the entry
    close. The entry day's own high/low are not counted (the fill is at its close).
    Held 0 days -> (0.0, 0.0)."""
    if exit_i <= entry_i:
        return 0.0, 0.0
    seg = series[entry_i + 1 : exit_i + 1]
    highs = [x[3] for x in seg if len(x) > 3 and x[3] is not None and math.isfinite(x[3])]
    lows = [x[4] for x in seg if len(x) > 4 and x[4] is not None and math.isfinite(x[4])]
    mfe = (max(highs) / entry_p - 1.0) * 100.0 if highs else None
    mae = (min(lows) / entry_p - 1.0) * 100.0 if lows else None
    if mfe is not None and not math.isfinite(mfe):
        mfe = None
    if mae is not None and not math.isfinite(mae):
        mae = None
    return mfe, mae


def compute_setups(hitDates, series, valid_scan_dates=None):
    """Setups of one ticker, split by scan_setups.split_setups (the shared rule:
    a setup ends after SETUP_GAP_DAYS scan days out in a row; out 1-4 days it is
    still open, with days_out = N).

    valid_scan_dates: the scan's calendar (days the scan produced a file, minus
    non-trading days). None -> every price date counts as a scan day.

    Prices: entry = close of the day after the setup's first hit.
      exit_price (main, ข)  = close on the day the 5th out day is reached - the
                              first day you can know the setup is over
      exit_price_drop (ก)   = close of the day after the last hit (needs future
                              data to know it was the last hit; kept for reference)
      open setups (incl. out 1-4) = latest close (an estimate) for both
    MFE/MAE run from the day after entry to the main exit.
    """
    if not hitDates or not series:
        return []
    date_to_idx = {s[0]: i for i, s in enumerate(series)}
    sdates = [s[0] for s in series]
    calendar = sorted(valid_scan_dates) if valid_scan_dates is not None else sdates

    out = []
    for st in split_setups(hitDates, calendar):
        fi = date_to_idx.get(st["start"])
        if fi is None or fi + 1 >= len(series):
            continue  # ไม่มี D+1
        entry_i = fi + 1
        entry_d, entry_p = series[entry_i][0], series[entry_i][1]
        if entry_p is None or entry_p <= 0 or not math.isfinite(entry_p):
            continue
        closed = st["status"] == "closed"
        if closed:
            li = _idx_on_or_before(sdates, st["last_hit"])
            drop_i = li + 1 if (li is not None and li + 1 < len(series)) else li
            exit_i = _idx_on_or_before(sdates, st["closed_on"])
        else:
            exit_i = drop_i = len(series) - 1
        if exit_i is None or drop_i is None:
            continue
        exit_i = max(exit_i, entry_i)
        drop_i = max(drop_i, entry_i)
        exit_d, exit_p = series[exit_i][0], series[exit_i][1]
        drop_d, drop_p = series[drop_i][0], series[drop_i][1]
        if exit_p is None or not math.isfinite(exit_p) or drop_p is None or not math.isfinite(drop_p):
            continue

        ret_pct = (exit_p / entry_p - 1.0) * 100.0
        ret_drop = (drop_p / entry_p - 1.0) * 100.0
        if not math.isfinite(ret_pct) or not math.isfinite(ret_drop):
            continue

        mfe, mae = _mfe_mae(series, entry_i, exit_i, entry_p)
        outlier = closed and is_outlier_return(series, entry_i, exit_i, ret_pct)
        what_if = None
        if closed:
            what_if = {f"hold_{n}": hold_return(series, entry_i, n, entry_p) for n in WHAT_IF_HOLDS}
            for key, tp, sl in WHAT_IF_LEVELS:
                what_if[key] = simulate_exit(series, entry_i, exit_i, entry_p, tp_pct=tp, sl_pct=sl)

        seg = series[entry_i : exit_i + 1]
        closes_seg = [x[1] for x in seg if len(x) > 1 and x[1] is not None and math.isfinite(x[1])]
        if len(closes_seg) >= 2:
            N = 10
            if len(closes_seg) <= N:
                sampled = closes_seg
            else:
                idxs = [round(i * (len(closes_seg) - 1) / (N - 1)) for i in range(N)]
                sampled = [closes_seg[i] for i in idxs]
            lo, hi = min(sampled), max(sampled)
            rng = hi - lo
            path = [round((c - lo) / rng * 100.0, 1) if rng > 0 else 50.0 for c in sampled]
        else:
            path = []

        out.append({
            "entry_date": entry_d,
            "entry_price": round(entry_p, 2),
            "exit_date": exit_d,
            "exit_price": round(exit_p, 2),
            "holding_days": exit_i - entry_i,
            "return_pct": round(ret_pct, 2),
            "mfe_pct": round(mfe, 2) if mfe is not None else None,
            "mae_pct": round(mae, 2) if mae is not None else None,
            "price_path": path,
            "status": "closed" if closed else "open",
            "days_out": st["days_out"],
            "setup_seq": st["seq"],
            "first_hit": st["start"],
            "last_hit": st["last_hit"],
            "n_hits": st["n_hits"],
            "exit_date_drop": drop_d,
            "exit_price_drop": round(drop_p, 2),
            "holding_days_drop": drop_i - entry_i,
            "return_pct_drop": round(ret_drop, 2),
            **({"excluded_outlier": True} if outlier else {}),
            "_what_if": what_if,
        })
    return out


# ---------------------------------------------------------------------------
# "ถ้าเปลี่ยนวิธีขาย" - other exit rules on the same closed setups (same entry).
# ---------------------------------------------------------------------------

WHAT_IF_HOLDS = (5, 10, 20)
# (key, take-profit %, stop-loss %) - a level is touched by the day's high/low,
# sold at that level; never touched -> the main exit (5th out day).
WHAT_IF_LEVELS = (("tp_3", 3.0, None), ("tp_5", 5.0, None), ("sl_3", None, 3.0))
WHAT_IF_KEYS = ("current", "exit_on_drop", "hold_5", "hold_10", "hold_20", "tp_3", "tp_5", "sl_3")


def hold_return(series, entry_i, n, entry_p):
    """Close n trading days after the entry day vs entry, or None (not enough data yet)."""
    i = entry_i + n
    if i >= len(series):
        return None
    c = series[i][1]
    if c is None or not math.isfinite(c):
        return None
    r = (c / entry_p - 1.0) * 100.0
    if not math.isfinite(r) or is_outlier_return(series, entry_i, i, r):
        return None
    return r


def simulate_exit(series, entry_i, exit_i, entry_p, tp_pct=None, sl_pct=None):
    """Walk the days AFTER the entry day up to exit_i. The first day whose low
    touches entry*(1-sl) or whose high touches entry*(1+tp) sells at that level.
    Both on the same day -> the stop (conservative). Neither -> close at exit_i."""
    tp_px = entry_p * (1 + tp_pct / 100.0) if tp_pct is not None else None
    sl_px = entry_p * (1 - sl_pct / 100.0) if sl_pct is not None else None
    for i in range(entry_i + 1, exit_i + 1):
        row = series[i]
        hi = row[3] if len(row) > 3 else None
        lo = row[4] if len(row) > 4 else None
        if sl_px is not None and lo is not None and math.isfinite(lo) and lo <= sl_px:
            return -sl_pct
        if tp_px is not None and hi is not None and math.isfinite(hi) and hi >= tp_px:
            return tp_pct
    c = series[exit_i][1]
    r = (c / entry_p - 1.0) * 100.0
    return r if math.isfinite(r) else None


def exit_on_drop_returns(hit_dates, series, calendar):
    """Returns of the "sell as soon as it leaves the scan" rule. Its own setups:
    a run of consecutive scan days (any day out ends it, coming back = a new
    setup); entry = close the day after the first hit, exit = close on the first
    day out. Runs still in the scan on the last day are not counted."""
    if not hit_dates or not series:
        return []
    date_to_idx = {r[0]: i for i, r in enumerate(series)}
    sdates = [r[0] for r in series]
    out = []
    for st in split_setups(hit_dates, sorted(calendar), gap=1):
        if st["status"] != "closed":
            continue
        fi = date_to_idx.get(st["start"])
        if fi is None or fi + 1 >= len(series):
            continue
        entry_i = fi + 1
        entry_p = series[entry_i][1]
        xi = _idx_on_or_before(sdates, st["closed_on"])
        if xi is None or not entry_p or entry_p <= 0:
            continue
        xi = max(xi, entry_i)
        r = (series[xi][1] / entry_p - 1.0) * 100.0
        if math.isfinite(r) and not is_outlier_return(series, entry_i, xi, r):
            out.append(r)
    return out


def what_if_row(returns):
    vals = [r for r in returns if _finite(r)]
    return {
        "n": len(vals),
        "avg_return_pct": _r2(_mean(vals)),
        "win_rate_pct": _r2(_win_rate(vals)),
    }


def what_if_paired(pairs):
    """pairs = [(main-rule return, this rule's return)] over the setups the rule
    has a value for. The row is this rule's result; current_same_* is the main
    rule on exactly those setups, and diff_pct = avg - current_same_avg."""
    pairs = [(c, r) for c, r in pairs if _finite(c) and _finite(r)]
    row = what_if_row([r for _, r in pairs])
    same = what_if_row([c for c, _ in pairs])
    avg = _mean([r for _, r in pairs])
    cur = _mean([c for c, _ in pairs])
    row["current_same_avg_pct"] = same["avg_return_pct"]
    row["current_same_win_pct"] = same["win_rate_pct"]
    row["diff_pct"] = _r2(avg - cur) if avg is not None and cur is not None else None
    row["different_set"] = False
    return row


def what_if_summary(setups, drop_returns):
    """{rule: {n, avg_return_pct, win_rate_pct, current_same_avg_pct,
    current_same_win_pct, diff_pct, different_set}} over the CLOSED, non-outlier setups.

    A rule that has no value for some setups (hold_N before N days have passed)
    is compared with the main rule on the same setups only. exit_on_drop cuts
    its own setups (a comeback is a new one) so it cannot be matched setup by
    setup: it is compared with the whole main set and flagged different_set."""
    closed = [s for s in setups
              if s.get("status") == "closed" and _finite(s.get("return_pct")) and not s.get("excluded_outlier")]
    cur_all = what_if_row([s["return_pct"] for s in closed])
    out = {"current": {**cur_all, "current_same_avg_pct": cur_all["avg_return_pct"],
                       "current_same_win_pct": cur_all["win_rate_pct"], "diff_pct": None, "different_set": False}}
    drop = what_if_row(drop_returns)
    d_avg = drop["avg_return_pct"]
    c_avg = cur_all["avg_return_pct"]
    out["exit_on_drop"] = {**drop, "current_same_avg_pct": c_avg, "current_same_win_pct": cur_all["win_rate_pct"],
                           "diff_pct": _r2(d_avg - c_avg) if d_avg is not None and c_avg is not None else None,
                           "different_set": True}
    for key in WHAT_IF_KEYS[2:]:
        out[key] = what_if_paired([(s["return_pct"], (s.get("_what_if") or {}).get(key)) for s in closed])
    return out


def outlier_brief(s):
    return {
        "ticker": s["ticker"], "entry_date": s["entry_date"], "exit_date": s["exit_date"],
        "return_pct": s["return_pct"],
        "reason": f"ผลเกิน ±{OUTLIER_RETURN_THRESHOLD_PCT:.0f}% และมีวันที่ไม่มีการซื้อขายระหว่างถือ",
    }


RECENT_CLOSED_N = 8
BEST_WORST_N = 3
LAST_DAYS = 30


def _brief(s):
    return {k: s.get(k) for k in ("ticker", "entry_date", "exit_date", "holding_days", "return_pct",
                                  "mfe_pct", "exit_reason")}


def closed_highlights(setups, last_day):
    """recent_closed (latest exits first), best3 / worst3 (single-day setups left
    out) and last30 (setups that closed within LAST_DAYS calendar days of last_day)."""
    closed = [s for s in setups if s.get("status") == "closed" and _finite(s.get("return_pct"))]
    recent = sorted(closed, key=lambda s: (s["exit_date"], s["entry_date"], s["ticker"]), reverse=True)
    multi = [s for s in closed if not is_single_day(s)]
    ranked = sorted(multi, key=lambda s: (s["return_pct"], s["entry_date"], s["ticker"]))
    best = [s for s in ranked[::-1] if s["return_pct"] > 0][:BEST_WORST_N]
    worst = [s for s in ranked if s["return_pct"] < 0][:BEST_WORST_N]
    since = (date.fromisoformat(last_day) - timedelta(days=LAST_DAYS)).isoformat() if last_day else None
    last = [s["return_pct"] for s in closed if since and s["exit_date"] > since]
    n_win, n_flat, n_loss = win_flat_loss(last)
    return {
        "recent_closed": [_brief(s) for s in recent[:RECENT_CLOSED_N]],
        "best3": [_brief(s) for s in best],
        "worst3": [_brief(s) for s in worst],
        "last30": {"days": LAST_DAYS, "since": since, "n": len(last), "avg_return_pct": _r2(_mean(last)),
                   "n_win": n_win, "n_flat": n_flat, "n_loss": n_loss},
    }


def summarize_setups(all_setups):
    closed = [s for s in all_setups if s.get("status") == "closed"]
    n_closed = len(closed)
    n_open = sum(1 for s in all_setups if s.get("status") == "open")
    n_pending = sum(1 for s in all_setups if s.get("status") == "open" and (s.get("days_out") or 0) >= 1)

    if n_closed == 0:
        return {
            "n_closed": 0,
            "n_open": n_open,
            "n_pending": n_pending,
            "avg_return_pct": None,
            "win_rate_pct": None,
            "avg_holding_days": None,
            "avg_mfe_pct": None,
            "avg_mae_pct": None,
        }

    returns = [s["return_pct"] for s in closed if s.get("return_pct") is not None and math.isfinite(s["return_pct"])]
    wins = sum(1 for r in returns if r > 0)
    avg_return = sum(returns) / len(returns) if returns else None
    win_rate = (wins / len(returns) * 100.0) if returns else None

    holds = [s["holding_days"] for s in closed if s.get("holding_days") is not None and math.isfinite(s["holding_days"])]
    avg_holding = (sum(holds) / len(holds)) if holds else None

    mfes = [s["mfe_pct"] for s in closed if s.get("mfe_pct") is not None and math.isfinite(s["mfe_pct"])]
    avg_mfe = (sum(mfes) / len(mfes)) if mfes else None

    maes = [s["mae_pct"] for s in closed if s.get("mae_pct") is not None and math.isfinite(s["mae_pct"])]
    avg_mae = (sum(maes) / len(maes)) if maes else None

    return {
        "n_closed": n_closed,
        "n_open": n_open,
        "n_pending": n_pending,
        "avg_return_pct": round(avg_return, 2) if avg_return is not None and math.isfinite(avg_return) else None,
        "win_rate_pct": round(win_rate, 2) if win_rate is not None and math.isfinite(win_rate) else None,
        "avg_holding_days": round(avg_holding, 1) if avg_holding is not None and math.isfinite(avg_holding) else None,
        "avg_mfe_pct": round(avg_mfe, 2) if avg_mfe is not None and math.isfinite(avg_mfe) else None,
        "avg_mae_pct": round(avg_mae, 2) if avg_mae is not None and math.isfinite(avg_mae) else None,
    }


# ---------------------------------------------------------------------------
# Extra per-setup / per-scan fields (added on top of the numbers above — they
# never change how a setup is split, priced or summarised).
# ---------------------------------------------------------------------------

STAGE_FILE = os.path.join(SCANS_DIR, "market_stage_transitions.json")
STAGE_NO_DATA = "ไม่มีข้อมูล"
STAGE_ORDER = ["S.Bull", "Bull", "Accumulation", "Recovery", "Warning", "Distribution", "Bear", STAGE_NO_DATA]

# Return buckets for the distribution chart. Each entry: (label, test(r)).
# Every bucket includes its lower edge (−10 goes to "−10…−6", +2 to "2…4").
# Flat (|r| < FLAT_EPS) has its own bucket "0"; the buckets either side of it
# are strictly negative / strictly positive.
HIST_BUCKETS = [
    ("< −10", lambda r: r < -10),
    ("−10…−6", lambda r: -10 <= r < -6),
    ("−6…−4", lambda r: -6 <= r < -4),
    ("−4…−2", lambda r: -4 <= r < -2),
    ("−2…0", lambda r: -2 <= r <= -FLAT_EPS),
    ("0", lambda r: abs(r) < FLAT_EPS),
    ("0…2", lambda r: FLAT_EPS <= r < 2),
    ("2…4", lambda r: 2 <= r < 4),
    ("4…6", lambda r: 4 <= r < 6),
    ("6…10", lambda r: 6 <= r < 10),
    ("> 10", lambda r: r >= 10),
]
HIST_LABELS = [b[0] for b in HIST_BUCKETS]

GIVEBACK_MFE_PCT = 3.0     # "เคยกำไร +3% ขึ้นไป แต่ขายเท่าทุนหรือขาดทุน"
SCATTER_MAX_POINTS = 600
SCATTER_SEED = 20261105    # fixed -> same sample every run for the same setups


def load_stage_lookup(path=STAGE_FILE, key="runs"):
    """ticker -> [(stage, first_date, last_date), ...] from market_stage_transitions.json,
    or None when the file is missing/unreadable (the caller then writes stage = null).
    key="runs" = raw Stage · key="confirmedRuns" = confirmed Stage (rule D, data_engine stage_confirm_history.py);
    tickers without that key are left out (the caller falls back to the raw lookup)."""
    data = load_json(path)
    if not isinstance(data, dict) or not isinstance(data.get("tickers"), list):
        return None
    lookup = {}
    for rec in data["tickers"]:
        t = rec.get("ticker") if isinstance(rec, dict) else None
        runs = rec.get(key) if t else None
        if not isinstance(runs, list):
            continue
        clean = [(r[0], r[1], r[2]) for r in runs if isinstance(r, (list, tuple)) and len(r) >= 3]
        if clean:
            lookup[t] = clean
    return lookup


def stage_on(lookup, ticker, day):
    """Stage of `ticker` on `day` = the run whose [first, last] contains that day.
    No run covers it (not tracked yet, gap, IPO/UNKNOWN label) -> STAGE_NO_DATA.
    lookup None (no stage file) -> None."""
    if lookup is None:
        return None
    for stage, first, last in lookup.get(ticker, ()):
        if first <= day <= last:
            return stage if stage in STAGE_ORDER else STAGE_NO_DATA
    return STAGE_NO_DATA


def load_confirmed_from(path=STAGE_FILE):
    """ticker -> first day its confirmed Stage is real · or None when the file has no confirmedRuns at all.
    confirm_sequence seeds a ticker's first tracked day with the raw Stage (no history before it), so the
    confirmed value only means "confirmed" from the ticker's upDays-th tracked day (rule D waits upDays days to
    go up; going down is immediate) — earlier entries get stage_at_entry_confirmed = null."""
    data = load_json(path)
    if not isinstance(data, dict) or not isinstance(data.get("tickers"), list):
        return None
    if not any(isinstance(r, dict) and isinstance(r.get("confirmedRuns"), list) for r in data["tickers"]):
        return None
    conf = data.get("confirmed") if isinstance(data.get("confirmed"), dict) else {}
    up_days = conf.get("upDays") if isinstance(conf.get("upDays"), int) and conf.get("upDays") > 0 else 3
    dates = sorted(d for d in data.get("dates", []) if isinstance(d, str))
    out = {}
    for rec in data["tickers"]:
        t = rec.get("ticker") if isinstance(rec, dict) else None
        if not t or not isinstance(rec.get("confirmedRuns"), list):
            continue
        runs = [r for r in rec.get("runs") or [] if isinstance(r, (list, tuple)) and len(r) >= 3]
        tracked = [d for d in dates if any(r[1] <= d <= r[2] for r in runs)]
        if len(tracked) >= up_days:
            out[t] = tracked[up_days - 1]
    return out


def stage_on_confirmed(confirmed, confirmed_from, ticker, day):
    """Confirmed Stage (confirmedRuns) on `day` · None when it is not a real confirmed value:
    no confirmedRuns in the file / for this ticker, or `day` is before the ticker's confirmed_from
    (seeded first days). Never falls back to the raw Stage (that one stays in stage_at_entry)."""
    if not confirmed or not confirmed_from or ticker not in confirmed or ticker not in confirmed_from:
        return None
    if day < confirmed_from[ticker]:
        return None
    return stage_on(confirmed, ticker, day)


def stage_confirmed_range_of(confirmed_from):
    """{first_date, typical_first_date, n_tickers} ของวันแรกที่มีค่ายืนยันจริง · ไม่มี confirmedRuns = None"""
    if not confirmed_from:
        return None
    days = sorted(confirmed_from.values())
    return {"first_date": days[0], "typical_first_date": days[len(days) // 2], "n_tickers": len(days)}


def is_single_day(setup):
    """In the scan on one day only. Older rows without first/last hit: 0-day hold."""
    if setup.get("first_hit") and setup.get("last_hit"):
        return setup["first_hit"] == setup["last_hit"]
    return setup.get("holding_days") == 0


def exit_reason(setup):
    if setup.get("status") == "open":
        return "open"
    if is_single_day(setup):
        return "single_day"
    return "left_scan"


def _finite(v):
    return v is not None and isinstance(v, (int, float)) and math.isfinite(v)


def _r2(v):
    return round(v, 2) + 0.0 if _finite(v) else None  # + 0.0 turns -0.0 into 0.0


def _mean(values):
    vals = [v for v in values if _finite(v)]
    if not vals:
        return None
    m = sum(vals) / len(vals)
    return m if math.isfinite(m) else None


def _median(values):
    vals = sorted(v for v in values if _finite(v))
    n = len(vals)
    if n == 0:
        return None
    mid = n // 2
    return vals[mid] if n % 2 == 1 else (vals[mid - 1] + vals[mid]) / 2


def _win_rate(returns):
    if not returns:
        return None
    wins, _, _ = win_flat_loss(returns)
    return wins / len(returns) * 100.0


def setup_extras(all_setups, stage_available=True):
    """New setup_summary fields, from the CLOSED setups only. Returned as a dict
    that is merged into summarize_setups()'s output (old keys are untouched)."""
    closed = [s for s in all_setups if s.get("status") == "closed" and _finite(s.get("return_pct"))]
    n = len(closed)
    returns = [s["return_pct"] for s in closed]
    n_win, n_flat, n_loss = win_flat_loss(returns)
    if n == 0:
        return {
            "n_win": 0, "n_flat": 0, "n_loss": 0, "n_single_day": 0,
            "median_return_pct": None, "avg_win_pct": None, "avg_loss_pct": None,
            "payoff_ratio": None, "giveback_n": 0, "giveback_mfe_pct": GIVEBACK_MFE_PCT,
            "hist": None, "hist_labels": HIST_LABELS, "by_stage": None, "by_stage_confirmed": None, "n_no_confirmed": None, "monthly": None,
            "scatter": None, "scatter_sampled": False,
        }

    avg_win = _mean([r for r in returns if r >= FLAT_EPS])
    avg_loss = _mean([r for r in returns if r <= -FLAT_EPS])
    payoff = None
    if avg_win is not None and avg_loss is not None and abs(avg_loss) > 0:
        payoff = avg_win / abs(avg_loss)
        if not math.isfinite(payoff):
            payoff = None

    giveback = sum(
        1 for s in closed
        if _finite(s.get("mfe_pct")) and s["mfe_pct"] >= GIVEBACK_MFE_PCT and s["return_pct"] <= 0
    )

    hist = [0] * len(HIST_BUCKETS)
    for r in returns:
        for i, (_, test) in enumerate(HIST_BUCKETS):
            if test(r):
                hist[i] += 1
                break

    def group_stats(group):
        rets = [s["return_pct"] for s in group]
        return {
            "n": len(group),
            "avg_return_pct": _r2(_mean(rets)),
            "win_rate_pct": _r2(_win_rate(rets)),
        }

    def stage_table(field, skip_null=False):
        groups = {}
        for s in closed:
            if skip_null and s.get(field) is None:
                continue
            groups.setdefault(s.get(field) or STAGE_NO_DATA, []).append(s)
        rows = []
        for stage in STAGE_ORDER:
            g = groups.get(stage)
            if not g:
                continue
            row = {"stage": stage, **group_stats(g)}
            row["avg_mfe_pct"] = _r2(_mean([s.get("mfe_pct") for s in g]))
            rows.append(row)
        return rows

    # by_stage = raw Stage at entry (unchanged) · by_stage_confirmed = confirmed Stage at entry (rule D) — the web shows this one
    by_stage = stage_table("stage_at_entry") if stage_available else None
    # ไม้ที่ไม่มีค่ายืนยันจริง (ก่อนหุ้นตัวนั้นมี Stage ยืนยัน) ไม่อยู่ใน by_stage_confirmed · นับแยก n_no_confirmed
    by_stage_confirmed = stage_table("stage_at_entry_confirmed", skip_null=True) if stage_available else None
    n_no_confirmed = sum(1 for s in closed if s.get("stage_at_entry_confirmed") is None) if stage_available else None

    months = {}
    for s in closed:
        months.setdefault(s["entry_date"][:7], []).append(s)
    monthly = []
    for m in sorted(months):
        g = months[m]
        row = {"month": m, **group_stats(g)}
        total = sum(s["return_pct"] for s in g)
        row["sum_return_pct"] = _r2(total)
        # keep the key order month, n, avg, sum, win
        monthly.append({k: row[k] for k in ("month", "n", "avg_return_pct", "sum_return_pct", "win_rate_pct")})

    points = [[s["mfe_pct"], s["return_pct"]] for s in closed if _finite(s.get("mfe_pct"))]
    sampled = len(points) > SCATTER_MAX_POINTS
    if sampled:
        idx = sorted(random.Random(SCATTER_SEED).sample(range(len(points)), SCATTER_MAX_POINTS))
        points = [points[i] for i in idx]

    return {
        "n_win": n_win,
        "n_flat": n_flat,
        "n_loss": n_loss,
        "n_single_day": sum(1 for s in closed if is_single_day(s)),
        "median_return_pct": _r2(_median(returns)),
        "avg_win_pct": _r2(avg_win),
        "avg_loss_pct": _r2(avg_loss),
        "payoff_ratio": _r2(payoff),
        "giveback_n": giveback,
        "giveback_mfe_pct": GIVEBACK_MFE_PCT,
        "hist": hist,
        "hist_labels": HIST_LABELS,
        "by_stage": by_stage,
        "by_stage_confirmed": by_stage_confirmed,
        "n_no_confirmed": n_no_confirmed,
        "monthly": monthly,
        "scatter": points,
        "scatter_sampled": sampled,
    }


# Refuse to overwrite the file when the total number of setups drops by more
# than this share versus the file already on disk (a broken price fetch or a
# missing history dir would otherwise wipe the report card).
DROP_GUARD_MAX_SHARE = 0.30


# Bump when the way setups are split/priced changes. The drop guard then compares
# a formula-independent count (tickers with a setup) instead of the setup total.
# 1 = old rule (closed the day it left the scan, merged back within 5 days)
# 2 = scan_setups.split_setups (ends after 5 scan days out), MFE from entry+1
# 3 = exit on the 5th out day is the main number; all data (no 90-day window)
# 4 = closed setups that fail the D+N outlier_guard are excluded from every number
#     (still listed, tagged excluded_outlier); what_if rows carry same-set comparisons
SETUP_FORMULA_VERSION = 4


# ── ผลแยกตามไฟสัญญาณตลาด 0–3 (Overview · data_engine build_market_regime_history.py) ────────────────
# ไฟของไม้ = ไฟของวันติดสแกน (วัน D) · ใช้แถวชุดเดียวกับ horizons (ตัด outlier แล้ว) · แสดงอย่างเดียว ไม่กรองหุ้น
# ไม่มีไฟล์ / อ่านไม่ได้ → ไม่มี by_light / days_by_light ทั้งหมด (ฟิลด์เดิมไม่เปลี่ยน)
REGIME_FILE = os.path.join(SCANS_DIR, "market_regime_history.json")
LIGHT_KEYS = ("0", "1", "2", "3")
LIGHT_HORIZONS = (10, 20)
# "ทุกกลยุทธ์รวม" = 5 กลยุทธ์หลักของ /scanner (ชุดเดียวกับผลสืบ report-card-v2 · ไม่รวม oneil)
LIGHT_ALL_SCANS = ("sepa", "kell", "breakout", "lekkung_growth", "ppbp")


def load_regime(path=None):
    """market_regime_history.json → (ไฟล์, {วันที่: (n_pass, flagged)}) · ไม่มี / อ่านไม่ได้ / ไม่มีวัน → (None, None)"""
    data = load_json(path or REGIME_FILE)
    days = data.get("days") if isinstance(data, dict) else None
    if not isinstance(days, list):
        return None, None
    out = {}
    for x in days:
        if isinstance(x, dict) and isinstance(x.get("date"), str) and x.get("n_pass") in (0, 1, 2, 3):
            out[x["date"]] = (x["n_pass"], bool(x.get("flag")))
    return (data, out) if out else (None, None)


def light_cell(rows):
    """rows = [(ผล %, วัน D, flagged)] → avg · win_pct · n · n_days · se (จับกลุ่มตามวัน D: SD ของค่าเฉลี่ยรายวัน ÷ √วัน)
    · n_flagged · ว่าง → n = 0 ค่าอื่น null"""
    n = len(rows)
    if n == 0:
        return {"avg": None, "win_pct": None, "n": 0, "n_days": 0, "se": None, "n_flagged": 0}
    rets = [r for r, _, _ in rows]
    by_day = {}
    for r, d, _ in rows:
        by_day.setdefault(d, []).append(r)
    means = [sum(v) / len(v) for v in by_day.values()]
    se = None
    if len(means) > 1:
        m = sum(means) / len(means)
        se = math.sqrt(sum((x - m) ** 2 for x in means) / (len(means) - 1)) / math.sqrt(len(means))
    wins, _, _ = win_flat_loss(rets)
    return {"avg": _r2(sum(rets) / n), "win_pct": _r2(wins / n * 100), "n": n, "n_days": len(means),
            "se": _r2(se), "n_flagged": sum(1 for _, _, f in rows if f)}


def by_light_of(horizon_rows, regime):
    """{"0".."3": {"d10": cell, "d20": cell}} · ไม้ที่วัน D ไม่มีในไฟล์ไฟ → ไม่นับ (คืนจำนวนแยก)"""
    out = {k: {} for k in LIGHT_KEYS}
    no_light = {}
    for h in LIGHT_HORIZONS:
        groups = {k: [] for k in LIGHT_KEYS}
        miss = 0
        for r in horizon_rows.get(h, []):
            g = regime.get(r["entry_date"])
            if g is None:
                miss += 1
                continue
            groups[str(g[0])].append((r["return_pct"], r["entry_date"], g[1]))
        for k in LIGHT_KEYS:
            out[k][f"d{h}"] = light_cell(groups[k])
        no_light[f"d{h}"] = miss
    return out, no_light


def days_by_light_of(regime, first, last):
    """จำนวนวันทำการแต่ละไฟในช่วงข้อมูล Report Card (first..last รวมปลาย)"""
    days = [v for d, v in regime.items() if first and last and first <= d <= last]
    return {k: sum(1 for n, _ in days if str(n) == k) for k in LIGHT_KEYS}, sum(1 for _, f in days if f)


def next_day_summary(entries, get_series, market_days):
    """ผลวันถัดไปของสแกน daytrade: ซื้อราคาเปิด D+1 → ขายราคาปิด D+1 และเปิด → สูงสุดของวัน (ไม่หักค่าคอมมิชชัน)
    entries = first_appearances (ชุดเดียวกับ horizons) · D+1 = วันทำการถัดไปของตลาด (ไม่ใช่วันที่หุ้นกลับมาซื้อขาย)
    หุ้นไม่มีซื้อขายวันนั้น → ไม่นับ (n_no_trade) · ยังไม่ถึง D+1 → n_pending"""
    rows, highs, no_trade, pending = [], [], 0, 0
    for ticker, d in entries:
        i = bisect.bisect_right(market_days, d)
        if i >= len(market_days):
            pending += 1
            continue
        series, index = get_series(ticker)
        at = index.get(market_days[i])
        bar = series[at] if at is not None else None
        o = bar[5] if bar is not None and len(bar) > 5 else None
        if bar is None or not bar[2] or bar[2] <= 0 or not _finite(o) or o <= 0 or not _finite(bar[1]):
            no_trade += 1
            continue
        rows.append(((bar[1] / o - 1.0) * 100.0, d, False))
        if _finite(bar[3]):
            highs.append((max(bar[3], o) / o - 1.0) * 100.0)
    cell = light_cell(rows)
    return {
        "n": cell["n"], "n_days": cell["n_days"], "avg_return_pct": cell["avg"],
        "median_return_pct": _r2(_median([r for r, _, _ in rows])), "win_rate_pct": cell["win_pct"], "se": cell["se"],
        "avg_high_pct": _r2(_mean(highs)), "median_high_pct": _r2(_median(highs)),
        "n_no_trade": no_trade, "n_pending": pending,
    }


def with_set_counts(horizons, horizon_rows):
    """สแกนใหม่มีช่วงก่อน SET ใน breadth.json: บอกจำนวนไม้ที่เทียบ SET ได้ (n_set) และเทียบเฉพาะไม้ชุดนั้น
    (ไม่งั้นค่าเฉลี่ยของทุกไม้จะถูกลบด้วย SET ของไม้บางส่วน)"""
    out = {}
    for h, cell in horizons.items():
        same = summarize_horizon([r for r in horizon_rows[int(h)] if r["set_return_pct"] is not None])
        out[h] = {**cell, "n_set": same["n"], "avg_return_same_set_pct": same["avg_return_pct"],
                  "avg_set_return_pct": same["avg_set_return_pct"], "excess_return_pct": same["excess_return_pct"]}
    return out


def core_only(report):
    """เฉพาะสแกนเดิม (SCANNERS) — drop guard ห้ามแกว่งเพราะสแกนใหม่เข้า / หาย"""
    if not isinstance(report, dict):
        return report
    return {**report, "scans": {k: v for k, v in (report.get("scans") or {}).items() if k not in EXTRA_SCANS}}


def total_setups(report):
    if not isinstance(report, dict):
        return 0
    scans = report.get("scans") or {}
    return sum(len(s.get("setups") or []) for s in scans.values() if isinstance(s, dict))


def total_setup_tickers(report):
    """Distinct (scan, ticker) pairs with at least one setup - does not depend on
    how a ticker's hits are split into setups."""
    if not isinstance(report, dict):
        return 0
    scans = report.get("scans") or {}
    return sum(
        len({r.get("ticker") for r in (s.get("setups") or [])})
        for s in scans.values() if isinstance(s, dict)
    )


def drop_guard_ok(new_report, prev_report):
    """(ok, prev_total, new_total). ok is False when the count fell by > DROP_GUARD_MAX_SHARE.
    Same formula version -> counts setups. Different version (a formula change) ->
    counts tickers with a setup, which a formula change should not move much."""
    same_formula = (
        isinstance(prev_report, dict)
        and prev_report.get("setup_formula_version", 1) == (new_report or {}).get("setup_formula_version", 1)
    )
    count = total_setups if same_formula else total_setup_tickers
    prev_total = count(prev_report)
    new_total = count(new_report)
    if prev_total <= 0:
        return True, prev_total, new_total
    return new_total >= prev_total * (1 - DROP_GUARD_MAX_SHARE), prev_total, new_total


def write_json_atomic(path, obj):
    """allow_nan=False: a NaN/Infinity anywhere raises instead of writing invalid JSON."""
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def scan_range_of(result_scans):
    """First / last scan day over all scans (the page header's data range)."""
    firsts = [s["scan_range"]["first_date"] for s in result_scans.values() if s.get("scan_range", {}).get("first_date")]
    lasts = [s["scan_range"]["last_date"] for s in result_scans.values() if s.get("scan_range", {}).get("last_date")]
    return {"first_date": min(firsts) if firsts else None, "last_date": max(lasts) if lasts else None}


def parse_args(argv=None):
    p = argparse.ArgumentParser(description="Scan report card (forward returns + setups).")
    p.add_argument("--out", default=OUT_FILE,
                   help="output path (default: data/scans/report_card.json). Use a scratch path when testing.")
    p.add_argument("--stage-file", default=STAGE_FILE,
                   help="market_stage_transitions.json used for stage_at_entry (missing -> stage = null)")
    return p.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    out_file = args.out
    dates = sorted(
        d for d in os.listdir(HIST_DIR)
        if os.path.isdir(os.path.join(HIST_DIR, d)) and d[0].isdigit()
    )
    if not dates:
        # Never overwrite a real report card with an empty one.
        print("[report-card] ERROR: No history dates found - nothing to compute, file not written.")
        sys.exit(1)

    print(f"[report-card] History dates available: {len(dates)} ({dates[0]}..{dates[-1]})")

    weekday_dates = history_dates(HIST_DIR)

    # Pass 1: signals per scan (no prices yet) — the price window and the
    # trading calendar both need the whole ticker set up front.
    scan_inputs = {}
    for scan_key, fname in SCANNERS.items():
        # เดินเฉพาะ "วันที่สแกนตัวนี้ได้ผลออกมาจริง" (ไฟล์มีอยู่ ต่อให้ข้างในเป็น [])
        # วันที่ pipeline ขาดจะอ่านได้เป็นลิสต์ว่าง ทำให้ first_appearances เห็นหุ้น
        # ที่ถืออยู่แล้วเป็น "pick ใหม่" ในวันถัดมา -> total_picks บวมและสถิติ D+5/10/20
        # นับ position เดิมซ้ำอีกรอบจากวันที่ผิด
        vdates = valid_dates(HIST_DIR, fname, dates)
        date_sets = {}
        for d in vdates:
            date_sets[d] = tickers_of(load_json(os.path.join(HIST_DIR, d, f"{fname}.json")))

        # Setups: the scan calendar (weekday + file exists) and hits over the FULL
        # snapshot history, split by scan_setups.split_setups - the same input
        # compute_scan_days / compute_scan_history use, so DAYS, the chart's
        # setupStarts and these rows agree. Every scan uses all of its data.
        cal = scan_calendar(HIST_DIR, fname, weekday_dates)
        hits_by_ticker = {}
        for d in cal:
            for t in date_sets.get(d, ()):
                hits_by_ticker.setdefault(t, []).append(d)
        ticker_hits = sorted(hits_by_ticker.items())
        scan_inputs[scan_key] = (vdates, date_sets, ticker_hits, cal)

    extra_inputs, extra_days = {}, {}
    tv_history = load_json(os.path.join(SCANS_DIR, "tv_scans_history.json"))
    tv_today = load_json(os.path.join(SCANS_DIR, "tv_scans.json"))
    for scan_key in EXTRA_SCANS:
        try:
            days = load_extra_days(scan_key, HIST_DIR, dates, tv_history, tv_today)
            if not days:
                print(f"[report-card] WARNING: {scan_key}: no scan days found - skipped")
                continue
            extra_inputs[scan_key] = scan_input_of(days)
            extra_days[scan_key] = days
        except Exception as e:
            print(f"[report-card] WARNING: {scan_key}: cannot read scan days ({type(e).__name__}: {e}) - skipped")

    signal_dates = [d for vdates, *_ in scan_inputs.values() for d in vdates]
    first_signal = min(signal_dates) if signal_dates else dates[0]
    price_start = (date.fromisoformat(first_signal) - timedelta(days=PRICE_LOOKBACK_BUFFER_DAYS)).isoformat()
    tickers = sorted(
        {t for _, date_sets, *_ in scan_inputs.values() for d_set in date_sets.values() for t in d_set}
    )
    # สแกนใหม่เริ่มก่อน / มีหุ้นเพิ่ม: ขอ Yahoo ครั้งเดียวต่อหุ้นด้วยช่วงที่ยาวสุด แล้วสแกนเดิมใช้เฉพาะช่วงเดิม + หุ้นเดิม
    first_extra = min((c[0] for c, *_ in extra_inputs.values() if c), default=first_signal)
    fetch_start = min(price_start, (date.fromisoformat(first_extra) - timedelta(days=PRICE_LOOKBACK_BUFFER_DAYS)).isoformat())
    extra_tickers = sorted({t for *_, hits, _ in extra_inputs.values() for t, _ in hits} - set(tickers))
    print(f"[report-card] First signal {first_signal} (new scans {first_extra}) - fetching prices from {fetch_start} "
          f"for {len(tickers)} + {len(extra_tickers)} tickers")

    all_prices = {t: load_ticker_prices(t, fetch_start) for t in [*tickers, *extra_tickers]}
    raw_prices = {t: [row for row in all_prices[t] if row[0] >= price_start] for t in tickers}
    fetched_ok = sum(1 for s in raw_prices.values() if s)
    fetched_fail = len(raw_prices) - fetched_ok

    holidays = non_trading_dates({t: s for t, s in raw_prices.items() if s})
    print(f"[report-card] Non-trading dates removed ({len(holidays)}): {', '.join(sorted(holidays)) or '-'}")

    price_cache = {}
    for t, series in raw_prices.items():
        series = drop_dates(series, holidays)
        price_cache[t] = (series, build_date_index(series))

    def get_price_series(ticker):
        return price_cache.get(ticker, ([], {}))

    stage_lookup = load_stage_lookup(args.stage_file)
    confirmed_lookup = load_stage_lookup(args.stage_file, key="confirmedRuns") if stage_lookup is not None else None
    confirmed_from = load_confirmed_from(args.stage_file) if confirmed_lookup else None
    if stage_lookup is None:
        print(f"[report-card] WARNING: stage file not found/unreadable ({args.stage_file}) - stage_at_entry = null, by_stage = null.")
    else:
        print(f"[report-card] Stage history loaded for {len(stage_lookup)} tickers ({args.stage_file})"
              f" · confirmed (confirmedRuns) {len(confirmed_lookup or {})} tickers")

    set_series = drop_dates(load_set_index_series(), holidays)
    set_index = build_date_index(set_series)
    if not set_series:
        print("[report-card] WARNING: no SET Index series found in breadth.json - excess return will be null.")

    regime_file, regime = load_regime()
    if regime is None:
        print("[report-card] market_regime_history.json not found/unreadable - by_light skipped")
    all_rows = {h: [] for h in HORIZONS}
    no_light_by_scan = {}

    result_scans = {}
    total_missing_price_file = 0
    total_excluded_outliers = 0

    def run_scan(inputs, get_series, holidays, set_series, set_index):
        """ไม้ + horizons ของสแกน 1 ตัว — วิธีวัดเดียวของทุกสแกน (เดิมและใหม่)"""
        # Snapshots written on a non-trading day were scanned off Yahoo's
        # holiday bar — not a scan day: a pick that is still listed on the next
        # trading day gets that day as D (entry = its D+1 close).
        vdates, date_sets, ticker_hits, cal = inputs
        vdates = [d for d in vdates if d not in holidays]
        cal = [d for d in cal if d not in holidays]
        entries = first_appearances(vdates, date_sets)
        horizon_rows = {h: [] for h in HORIZONS}
        n_missing = n_outliers = 0

        for ticker, entry_date in entries:
            series, tdate_index = get_series(ticker)
            if not series:
                n_missing += 1
                continue
            for h in HORIZONS:
                ret, is_outlier = forward_return(series, tdate_index, entry_date, h)
                if ret is None:
                    continue
                if is_outlier:
                    n_outliers += 1
                    continue
                set_ret, _ = forward_return(set_series, set_index, entry_date, h) if set_series else (None, False)
                horizon_rows[h].append({
                    "ticker": ticker, "entry_date": entry_date,
                    "return_pct": ret, "set_return_pct": set_ret,
                })

        # Compute setup-based history for this scan
        scan_setups = []
        drop_returns = []
        for ticker, hit_dates in ticker_hits:
            if not ticker or not hit_dates:
                continue
            series, _ = get_series(ticker)
            if not series:
                continue
            t_setups = compute_setups(hit_dates, series, valid_scan_dates=cal)
            drop_returns += exit_on_drop_returns(hit_dates, series, cal)
            for st in t_setups:
                st["stage_at_entry"] = stage_on(stage_lookup, ticker, st["entry_date"])
                st["stage_at_entry_confirmed"] = stage_on_confirmed(confirmed_lookup, confirmed_from, ticker,
                                                                    st["entry_date"])
                st["exit_reason"] = exit_reason(st)
                scan_setups.append({"ticker": ticker, **st})

        scan_setups.sort(key=lambda s: (s["entry_date"], s["ticker"]))
        # outliers stay in the setup list (tagged) but are not in any number
        counted = [s for s in scan_setups if not s.get("excluded_outlier")]
        excluded = [s for s in scan_setups if s.get("excluded_outlier")]
        what_if = what_if_summary(counted, drop_returns)
        for st in scan_setups:
            st.pop("_what_if", None)

        card = {
            "total_picks": len(entries),
            "horizons": {str(h): summarize_horizon(horizon_rows[h]) for h in HORIZONS},
            "setups": scan_setups,
            "scan_range": {"first_date": cal[0] if cal else None, "last_date": cal[-1] if cal else None,
                           "n_days": len(cal)},
            "setup_summary": {
                **summarize_setups(counted),
                **setup_extras(counted, stage_available=stage_lookup is not None),
                "n_excluded_outlier": len(excluded),
                "excluded_outliers": [outlier_brief(s) for s in excluded],
            },
            "what_if": what_if,
            **closed_highlights(counted, cal[-1] if cal else None),
        }
        return card, horizon_rows, entries, cal, n_missing, n_outliers

    for scan_key, inputs in scan_inputs.items():
        result_scans[scan_key], horizon_rows, entries, _, n_missing, n_outliers = run_scan(
            inputs, get_price_series, holidays, set_series, set_index)
        total_missing_price_file += n_missing
        total_excluded_outliers += n_outliers
        if regime is not None:
            result_scans[scan_key]["by_light"], no_light_by_scan[scan_key] = by_light_of(horizon_rows, regime)
            if scan_key in LIGHT_ALL_SCANS:
                for h in HORIZONS:
                    all_rows[h] += horizon_rows[h]
        n5 = result_scans[scan_key]["horizons"]["5"]["n"]
        n_closed = result_scans[scan_key]["setup_summary"]["n_closed"]
        n_open = result_scans[scan_key]["setup_summary"]["n_open"]
        print(f"  {scan_key}: {len(entries)} unique entries, D+5 computable for {n5}, setups: {n_closed} closed, {n_open} open")

    # สแกนใหม่: ราคาเต็มช่วง · วันหยุดคิดจากหุ้นทุกตัวในช่วงนั้น · แยกจากสแกนเดิมทั้งหมด
    extra_scans = {}
    if extra_inputs:
        try:
            x_holidays = non_trading_dates({t: x for t, x in all_prices.items() if x})
            x_cache = {}
            for t, series in all_prices.items():
                series = drop_dates(series, x_holidays)
                x_cache[t] = (series, build_date_index(series))
            x_get = lambda t: x_cache.get(t, ([], {}))  # noqa: E731
            market_days = sorted({row[0] for series, _ in x_cache.values() for row in series})
            x_set = drop_dates(load_set_index_series(), x_holidays)
            x_set_index = build_date_index(x_set)
        except Exception as e:
            print(f"[report-card] WARNING: new scans skipped - price preparation failed ({type(e).__name__}: {e})")
            extra_inputs = {}
    for scan_key, inputs in extra_inputs.items():
        try:
            card, horizon_rows, entries, cal, n_missing, n_outliers = run_scan(inputs, x_get, x_holidays, x_set, x_set_index)
            card["horizons"] = with_set_counts(card["horizons"], horizon_rows)
            card["sources"] = source_ranges(extra_days[scan_key], cal)
            card["n_no_price"] = n_missing
            card["n_outliers"] = n_outliers
            if regime is not None:
                card["by_light"], card["n_no_light"] = by_light_of(horizon_rows, regime)
                rng = card["scan_range"]  # ช่วงของสแกนนี้เอง (eFin เริ่มก่อนสแกนเดิม)
                counts, n_flag = days_by_light_of(regime, rng["first_date"], rng["last_date"])
                card["days_by_light"] = {**counts, "n_flagged": n_flag, "first_date": rng["first_date"], "last_date": rng["last_date"]}
            if scan_key in NEXT_DAY_SCANS:
                card["next_day"] = next_day_summary(entries, x_get, market_days)
            json.dumps(card, allow_nan=False)  # NaN ของสแกนใหม่ต้องไม่ทำให้ทั้งไฟล์เขียนไม่ได้
            extra_scans[scan_key] = card
            x = card["setup_summary"]
            print(f"  {scan_key}: {len(entries)} unique entries over {len(cal)} scan days, "
                  f"setups: {x['n_closed']} closed, {x['n_open']} open")
        except Exception as e:
            print(f"[report-card] WARNING: {scan_key}: skipped ({type(e).__name__}: {e})")

    print(f"[report-card] Price fetch summary: {fetched_ok} succeeded, {fetched_fail} failed out of {len(raw_prices)} unique tickers")
    if total_missing_price_file:
        print(f"[report-card] {total_missing_price_file} (ticker, entry) pairs skipped - no price data fetched")
    if total_excluded_outliers:
        print(f"[report-card] {total_excluded_outliers} (ticker, horizon) pair(s) excluded as trading-halt outliers "
              f"(|return| > {OUTLIER_RETURN_THRESHOLD_PCT:.0f}% with a zero-volume day in the window)")

    now = datetime.now(timezone(timedelta(hours=7))).isoformat()
    output = {
        "generated_at": now,
        "assumptions": {
            "entry_price": "ราคาเข้าซื้อ = ราคาปิดของวันทำการถัดไปหลังวันที่ scan ขึ้นสัญญาณ (scan รันหลังตลาดปิด วันถัดไปคือวันแรกที่ซื้อได้จริง)",
            "horizons_measured_from": "นับระยะเวลาจากวันที่ scan ขึ้นสัญญาณ ไม่ใช่จากวันที่เข้าซื้อ เช่น ผลตอบแทน D+5 คือ ราคาปิด(D+5) หาร ราคาปิด(D+1) ลบ 1",
            "dedup": "หุ้นที่ติด scan ต่อเนื่องหลายวัน นับเป็น 1 ครั้งจากวันแรกที่ติดเท่านั้น ไม่นับซ้ำทุกวันที่ยังอยู่ในลิสต์",
            "excess_return": "ผลตอบแทนเฉลี่ยของ scan ลบผลตอบแทนดัชนี SET ในช่วงเวลาเดียวกัน (D+1 ถึง D+N)",
            "horizons_excluded_if_incomplete": "คู่ (หุ้น, ช่วงเวลา) จะถูกตัดออกจากสถิติของช่วงนั้น ถ้ายังไม่มีข้อมูลราคาย้อนหลังพอจะไปถึง D+N",
            "trading_days": (
                "นับ D+N เฉพาะวันทำการ: วันที่หุ้นมีปริมาณซื้อขายไม่ถึงครึ่งของหุ้นที่มีข้อมูลวันนั้น (วันหยุดที่ Yahoo ใส่แถวราคาเดิมมาให้) "
                f"ถูกตัดออกก่อนคำนวณ — ตัด {len(holidays)} วัน"
            ),
            "setups": (
                f"ไม้ = เริ่มวันแรกที่ติดสแกน จบเมื่อหลุดสแกนครบ {SETUP_GAP_DAYS} วันทำการติดกัน (นับเฉพาะวันที่สแกนมีข้อมูล) · "
                f"หลุด 1–{SETUP_GAP_DAYS - 1} วันยังถืออยู่ (days_out) · กลับมาหลังจบ = ไม้ใหม่ · "
                f"ราคาขาย = ราคาปิดวันที่หลุดสแกนครบ {SETUP_GAP_DAYS} วัน (วันแรกที่รู้ว่าไม้จบ) · "
                "exit_price_drop = ราคาปิดวันถัดจากวันสุดท้ายที่ติดสแกน (เก็บไว้อ้างอิง ต้องรู้อนาคตจึงใช้จริงไม่ได้) · "
                "MFE/MAE นับราคาสูง/ต่ำตั้งแต่วันหลังวันเข้าซื้อถึงวันขาย"
            ),
            "what_if": (
                "เทียบวิธีขายแบบอื่นกับไม้ที่ปิดแล้วชุดเดียวกัน ราคาเข้าเดียวกัน · hold_N = ราคาปิดวันที่ N หลังวันเข้าซื้อ · "
                "tp/sl = ราคาสูง/ต่ำระหว่างวันแตะระดับ ขายที่ระดับนั้น (ไม่นับวันเข้าซื้อ · แตะทั้งคู่วันเดียวถือว่าโดนคัท) "
                "ไม่แตะ = ขายตามกฎหลัก · exit_on_drop = ขายราคาปิดวันแรกที่หลุดสแกน กลับมาติด = ไม้ใหม่ (จำนวนไม้ต่างจากชุดหลัก) · "
                "ไม้ที่ยังไม่จบไม่นับ"
            ),
            "win_flat_loss": "ชนะ = ผลตอบแทน > 0 · เสมอ = ราคาออกเท่าราคาเข้า · แพ้ = ผลตอบแทน < 0 · win rate = ชนะ ÷ ทั้งหมด (นับเสมอในตัวหาร)",
            "outlier_guard": (
                f"รายการที่ผลตอบแทนเกิน ±{OUTLIER_RETURN_THRESHOLD_PCT:.0f}% และในช่วงเวลานั้นหุ้นมีวันที่ไม่มีการซื้อขายเลย "
                "(หยุดพักการซื้อขาย/ขึ้นเครื่องหมายห้ามซื้อขาย) ถูกตัดออกจากสถิติ เพราะราคาที่ใช้คำนวณไม่ใช่ราคาที่ซื้อขายได้จริง — "
                f"ตัดรายการผิดปกติ {total_excluded_outliers} รายการ"
            ),
        },
        "setup_formula_version": SETUP_FORMULA_VERSION,
        "scan_range": scan_range_of(result_scans),
        "history_range": {"first_date": dates[0], "last_date": dates[-1], "n_dates": len(dates)},
        "price_range": {"first_date": price_start, "first_signal_date": first_signal},
        "non_trading_dates": sorted(holidays),
        "scans": {**result_scans, **extra_scans},
        # ช่วงที่มี Stage ยืนยันจริง (stage_at_entry_confirmed) · ก่อน from ของแต่ละหุ้น = null (นับใน n_no_confirmed)
        "stage_confirmed_range": stage_confirmed_range_of(confirmed_from),
    }
    if regime is not None:
        rng = output["scan_range"]
        counts, n_flag = days_by_light_of(regime, rng["first_date"], rng["last_date"])
        all_light, all_missing = by_light_of(all_rows, regime)
        output["by_light"] = {
            "all": all_light,
            "all_scans": list(LIGHT_ALL_SCANS),
            "n_no_light": {"all": all_missing, **no_light_by_scan},
            "source": {"file": "market_regime_history.json", "generated_at": regime_file.get("generated_at"),
                       "as_of": regime_file.get("as_of"), "criteria": regime_file.get("criteria")},
            "note": ("ไฟของไม้ = ไฟสัญญาณตลาด (Overview n_pass 0–3) ของวันติดสแกน (D) · แถวชุดเดียวกับ horizons · "
                     "se = จับกลุ่มตามวัน D (SD ของค่าเฉลี่ยรายวัน ÷ √n_days) · n_flagged = ไม้ที่วัน D ติดธง breadth_volume_zero "
                     "(ไฟคำนวณใหม่แล้ว นับรวม) · แสดงอย่างเดียว ไม่ใช้กรองหุ้น"),
        }
        output["days_by_light"] = {**counts, "n_flagged": n_flag,
                                   "first_date": rng["first_date"], "last_date": rng["last_date"]}
        a20 = all_light
        print("[report-card] by_light all D+20: " + " · ".join(
            f"{k}: {a20[k]['d20']['avg']} (n {a20[k]['d20']['n']})" for k in LIGHT_KEYS)
            + f" · days {counts} · no light {all_missing}")

    total_computable_n = sum(
        result_scans[s]["horizons"][str(h)]["n"]
        for s in result_scans
        for h in HORIZONS
    )
    if total_computable_n == 0:
        print(
            f"[report-card] ERROR: Total computable n is 0 across all scans. "
            f"Price data missing or unreadable from Yahoo API. "
            f"Aborting without overwriting {out_file}."
        )
        sys.exit(1)

    # Drop guard: compare against the file being replaced (or the real report
    # card when writing a fresh scratch file).
    prev_path = out_file if os.path.exists(out_file) else OUT_FILE
    ok, prev_total, new_total = drop_guard_ok(core_only(output), core_only(load_json(prev_path)))
    if not ok:
        print(
            f"[report-card] ERROR: total setups dropped {prev_total} -> {new_total} "
            f"(> {DROP_GUARD_MAX_SHARE:.0%} fewer than {prev_path}). Aborting without overwriting {out_file}."
        )
        sys.exit(1)

    try:
        write_json_atomic(out_file, output)
    except ValueError as e:  # NaN / Infinity slipped into a number
        print(f"[report-card] ERROR: non-finite number in output ({e}). Aborting without overwriting {out_file}.")
        sys.exit(1)
    print(f"[report-card] Saved: {out_file} (setups {prev_total} -> {new_total})")


if __name__ == "__main__":
    main()

