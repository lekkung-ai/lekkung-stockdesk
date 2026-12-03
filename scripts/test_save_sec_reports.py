"""
pytest for save_sec_reports.py day states (fake fetchers, tmp dir - no network, no repo files).

Usage:
    python -m pytest scripts/test_save_sec_reports.py -q
"""

import json
import os
import sys
import urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import save_sec_reports as ssr  # noqa: E402

DAY = "2026-12-03"
H = ["ชื่อบริษัท", "ชื่อผู้บริหาร"]
REAL = [{"ชื่อบริษัท": "PTT", "ชื่อผู้บริหาร": "A"}, {"ชื่อบริษัท": "AOT", "ชื่อผู้บริหาร": "B"}]


def ok(_f, _t):
    return H, list(REAL)


def quiet(_f, _t):
    return H, [{"ชื่อบริษัท": "ไม่พบข้อมูล"}]


def blocked(_f, _t):
    raise urllib.error.HTTPError("https://market.sec.or.th/x", 403, "Forbidden", None, None)


def no_table(_f, _t):
    return [], []


def run(tmp_path, fetcher, name="r59"):
    return ssr.main([DAY, "--out-root", str(tmp_path)], jobs=[(name, fetcher, "basis")])


def read(tmp_path, *parts):
    p = tmp_path.joinpath(*parts)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def test_ok_writes_snapshot_and_history(tmp_path):
    assert run(tmp_path, ok) == 0
    hist = read(tmp_path, "data", "history", DAY, "r59.json")
    snap = read(tmp_path, "public", "data", "sec", "r59.json")
    assert hist["status"] == "ok" and hist["fetched_ok"] is True and len(hist["rows"]) == 2
    assert snap["date"] == DAY and len(snap["rows"]) == 2


def test_empty_day_writes_rows_empty_with_fetched_ok(tmp_path):
    assert run(tmp_path, quiet) == 0
    hist = read(tmp_path, "data", "history", DAY, "r59.json")
    assert hist["rows"] == [] and hist["fetched_ok"] is True and hist["status"] == "empty"


def test_failure_writes_nothing_and_keeps_old_files(tmp_path, capsys):
    snap_dir = tmp_path / "public" / "data" / "sec"
    snap_dir.mkdir(parents=True)
    old = {"date": "2026-11-10", "rows": REAL}
    (snap_dir / "r59.json").write_text(json.dumps(old, ensure_ascii=False), encoding="utf-8")
    assert run(tmp_path, blocked) == 1
    assert read(tmp_path, "public", "data", "sec", "r59.json") == old
    assert not (tmp_path / "data" / "history" / DAY).exists()
    out = capsys.readouterr().out
    assert "::warning title=SEC r59 fetch failed::" in out and "403" in out


def test_missing_result_table_is_a_failure_not_an_empty_day(tmp_path):
    assert run(tmp_path, no_table) == 1
    assert not (tmp_path / "data" / "history" / DAY).exists()
    assert not (tmp_path / "public" / "data" / "sec" / "r59.json").exists()


def test_empty_rerun_never_replaces_same_day_rows(tmp_path):
    assert run(tmp_path, ok) == 0
    assert run(tmp_path, quiet) == 0
    assert len(read(tmp_path, "data", "history", DAY, "r59.json")["rows"]) == 2
    assert len(read(tmp_path, "public", "data", "sec", "r59.json")["rows"]) == 2


def test_one_report_failing_does_not_stop_the_other(tmp_path):
    rc = ssr.main([DAY, "--out-root", str(tmp_path)], jobs=[("r59", blocked, "b"), ("r246", ok, "b")])
    assert rc == 1
    assert read(tmp_path, "data", "history", DAY, "r59.json") is None
    assert len(read(tmp_path, "data", "history", DAY, "r246.json")["rows"]) == 2
