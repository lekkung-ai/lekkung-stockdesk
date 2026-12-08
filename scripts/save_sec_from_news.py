"""
save_sec_from_news.py - SEC form 59-2 / 246-2 rows from news summaries instead of market.sec.or.th.

market.sec.or.th answers 403 to automated requests since 2026-11-11 (we do not try to get around that).
The SEC's own daily summaries are republished the next morning, and save_news.py already stores their
headlines in public/data/history/<date>/news.json:

  59-2  : RYT9 / InfoQuest "ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร <d มม. yyyy>"
          -> an HTML <table> with the same 8 columns as the SEC page (company = ticker)       [primary]
          SET "SEC News : สรุปแบบ 59 ประจำวันที่ <date>" -> text, one news id covers every company that
          day (1-2 ids per day)                         [fallback when RYT9 has no article + full names]
  246-2 : SET "SEC News : สรุปแบบ 246-2 ประจำวันที่ <date>" -> text, Thai company name only (no ticker),
          % before = % after -/+ % change, report number / PDF stay empty                     [only source]

Writes, for every report day D it has a source for (D = "ประจำวันที่", the day SEC received the forms):
  data/history/D/r59.json, r246.json   (same payload as scripts/archive/save_sec_reports.py + "source")
  public/data/sec/r59.json, r246.json  (only when D is newer than the file's own date, or the same day
                                        from these sources - never an older day, never over SEC-era data)
  data/sec_news_cache.json             (rows per fetched document, so a document is fetched only once)

Day states (as before): rows -> "ok" · source says nothing that day -> rows [] + fetched_ok ("empty") ·
no article for D yet -> nothing written (that is not "no filings") · fetch failed -> nothing written +
::warning:: + exit 1. 246-2 is "empty" for D only when a 59 summary for D exists (SET publishes both
summaries together around 07:00) - a later 246-2 document replaces the empty day.
History days written by save_sec_reports.py (no "source" field, up to 2026-11-10) are never touched.
A RYT9 article whose title day is not a SET trading day (lib/setHolidays.ts via set_calendar.py) is skipped
with ::warning:: (RYT9 titled the 4 Dec 2026 summary "7 ธ.ค." - a holiday); that list unreadable ->
::warning:: and no article is skipped.

Usage:
    python -X utf8 scripts/save_sec_from_news.py                          # news-fetch.yml (<= 10 requests)
    python -X utf8 scripts/save_sec_from_news.py --since 2026-11-11 --max-requests 80   # one-off backfill
    python -X utf8 scripts/save_sec_from_news.py --no-fetch               # cache only, no network
    python -X utf8 scripts/save_sec_from_news.py --out-root <tmp>         # write under <tmp> (testing)
"""

import argparse
import glob
import html
import http.cookiejar
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from set_calendar import DEFAULT_PATH as SET_HOLIDAYS_TS, load_set_calendar  # noqa: E402

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT =os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/120.0.0.0 Safari/537.36')
REQUEST_GAP = 2.6
MAX_REQUESTS = 10
NEWS_DAYS = 10          # news.json folders read per run (by folder date)
CACHE_DAYS = 90         # cached documents older than this (by report day) are dropped
ALLOWED_HOSTS = ('www.set.or.th', 'www.ryt9.com')
BKK = timezone(timedelta(hours=7))
FIRST_NEWS_DAY = '2026-11-11'  # up to 2026-11-10 data/history holds market.sec.or.th snapshots

R59_HEADERS = ['ชื่อบริษัท', 'ชื่อผู้บริหาร', 'ความสัมพันธ์ *', 'ประเภทหลักทรัพย์', 'วันที่ได้มา/จำหน่าย',
               'จำนวน', 'ราคา', 'วิธีการได้มา/จำหน่าย', 'หมายเหตุ']
R246_HEADERS = ['หลักทรัพย์', 'ชื่อผู้ได้มา/จำหน่าย', 'วิธีการ', 'ประเภทหลักทรัพย์', '% ก่อนได้มา/จำหน่าย',
                '%ได้มา/จำหน่าย', '% หลังได้มา/จำหน่าย', 'วันที่ได้มา/จำหน่าย', '% ก่อนได้มา/จำหน่าย (กลุ่ม)',
                '%ได้มา/จำหน่าย (กลุ่ม)', '% หลังได้มา/จำหน่าย (กลุ่ม)', 'หมายเหตุ', 'PDF', 'หมายเลข', 'ชื่อบริษัท']
BASIS = {'r59': 'วันที่ สนง.รับเอกสาร', 'r246': 'วันที่เผยแพร่'}

TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม',
             'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
TH_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
MONTH_NO = {m: i + 1 for i, m in enumerate(TH_MONTHS)} | {m: i + 1 for i, m in enumerate(TH_SHORT)}

SET59_TITLE = re.compile(r'สรุปแบบ\s*59\s+ประจำวันที่\s+(.+?)\s*$')
SET246_TITLE = re.compile(r'สรุปแบบ\s*246-2\s+ประจำวันที่\s+(.+?)\s*$')
RYT9_TITLE = re.compile(r'ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร\s+(.+?)\s*$')
CORRECTION = re.compile(r'แก้ไข|\(revised\)', re.I)
BODY_RE = re.compile(r'<div class="raw-html">(.*?)</div></pre>', re.S)
SKIP_LINE = re.compile(r'^(SEC News|สำนักงานคณะกรรมการ|ได้รับแบบรายงาน|ท่านสามารถ|https?://|-{5,}|_{5,})')


class SourceBlocked(Exception):
    """403 / 429 / empty page: stop using that host for the rest of the run."""


# ── dates ──────────────────────────────────────────────────────────────────────

def thai_date_iso(s):
    """'10 พฤศจิกายน 2569' / '10 พ.ย. 2569' -> '2026-11-10' (None when not a date)."""
    m = re.search(r'(\d{1,2})\s+(\S+?)\s+(\d{4})', s or '')
    if not m or m.group(2) not in MONTH_NO:
        return None
    try:
        return date(int(m.group(3)) - 543, MONTH_NO[m.group(2)], int(m.group(1))).isoformat()
    except ValueError:
        return None


def thai_date_text(s):
    """'9 พฤศจิกายน 2569' -> '09/11/2569' (the text format SEC rows use)."""
    iso = thai_date_iso(s)
    if not iso:
        return ''
    y, mo, d = iso.split('-')
    return f'{d}/{mo}/{int(y) + 543}'


# ── parsers (pure) ─────────────────────────────────────────────────────────────

def set_body(page):
    m = BODY_RE.search(page or '')
    return html.unescape(m.group(1)) if m else None


def norm_space(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def parse_set59(body):
    """-> (rows in R59 schema minus names, {ticker: company name}, unparsed lines)."""
    rows, names, unknown = [], {}, []
    company = ticker = person = None
    cur = None
    for raw in (body or '').splitlines():
        ln = raw.strip()
        if not ln:
            continue
        if m := re.match(r'^\d+\.\s+(บริษัท\s.+?)\s*\(([A-Z0-9&.\-]+)\)\s*$', ln):
            company, ticker = norm_space(m.group(1)), m.group(2)
            names[ticker] = company
        elif m := re.match(r'^\(\d+\)\s+(.+?)\s+ตำแหน่ง\s+(.+)$', ln):
            person = norm_space(m.group(1))
        elif m := re.match(r'^-รายงานการ(ได้มา|จำหน่าย|โอน\S*|รับโอน\S*)(.*)$', ln):
            cur = {'ชื่อบริษัท': f'{company} ({ticker})', 'ชื่อผู้บริหาร': person, 'ความสัมพันธ์ *': 'ผู้รายงาน',
                   'ประเภทหลักทรัพย์': norm_space(m.group(2)), 'วันที่ได้มา/จำหน่าย': '', 'จำนวน': '', 'ราคา': '',
                   'วิธีการได้มา/จำหน่าย': m.group(1), 'หมายเหตุ': '', '_ticker': ticker}
            rows.append(cur)
        elif cur is not None and (m := re.match(r'^ชื่อผู้ทำรายการ\s+(.+)$', ln)):
            actor = norm_space(m.group(1))
            if actor != person:
                cur['ความสัมพันธ์ *'] = f'ผู้เกี่ยวข้อง ({actor})'
        elif cur is not None and (m := re.match(r'^วิธีทำรายการ\s+\S+\s+เมื่อวันที่\s+(.+)$', ln)):
            cur['วันที่ได้มา/จำหน่าย'] = thai_date_text(m.group(1))
        elif cur is not None and ln.startswith('ทำรายการ'):
            pass  # channel / broker - not a SEC column
        elif cur is not None and (m := re.match(r'^จำนวนหลักทรัพย์ที่(\S+)\s+([\d,]+)\s+\S+(?:\s+ราคาเฉลี่ย\s+([\d,.]+))?', ln)):
            cur['วิธีการได้มา/จำหน่าย'] = m.group(1)  # ซื้อ / ขาย / ...
            cur['จำนวน'] = m.group(2)
            cur['ราคา'] = m.group(3) or ''
        elif cur is not None and ln.startswith('จำนวนหลักทรัพย์ภายหลัง'):
            pass
        elif SKIP_LINE.match(ln):
            pass
        else:
            unknown.append(ln)
    return rows, names, unknown


def parse_set246(body):
    """-> (rows in R246 schema, 'หลักทรัพย์' still empty, company name in 'ชื่อบริษัท'), unparsed lines."""
    rows, unknown, cur = [], [], None
    for raw in (body or '').splitlines():
        ln = raw.strip()
        if not ln:
            continue
        if m := re.match(r'^\d+\.\s+รายงานการ(ได้มา|จำหน่าย)\s+(Chain principle\s+)?(\S+?)ของ\s+(.+?)\s*\((?:listed|unlisted)\)\s*$', ln):
            cur = {h: '' for h in R246_HEADERS}
            cur.update({'วิธีการ': m.group(1), 'ประเภทหลักทรัพย์': m.group(3), 'ชื่อบริษัท': norm_space(m.group(4)),
                        'หมายเหตุ': 'Chain principle' if m.group(2) else ''})
            rows.append(cur)
        elif cur is not None and (m := re.match(r'^โดย\s+(.+)$', ln)):
            cur['ชื่อผู้ได้มา/จำหน่าย'] = norm_space(m.group(1))
        elif cur is not None and (m := re.match(r'^ซึ่งเป็นการ\S+(?:\s+Chain principle)?\s+เมื่อวันที่\s+(.+)$', ln)):
            cur['วันที่ได้มา/จำหน่าย'] = thai_date_text(m.group(1))
        elif cur is not None and (m := re.match(
                r'^จำนวนหลักทรัพย์(ที่|ภายหลังการ)(?:ได้มา|จำหน่าย)\s*(?:Chain principle\s*)?(ของกลุ่ม)?\s*คิดเป็น\s+([\d.]+)\s*%', ln)):
            g = ' (กลุ่ม)' if m.group(2) else ''
            cur[('%ได้มา/จำหน่าย' if m.group(1) == 'ที่' else '% หลังได้มา/จำหน่าย') + g] = m.group(3)
        elif SKIP_LINE.match(ln):
            pass
        else:
            unknown.append(ln)
    for r in rows:
        for g in ('', ' (กลุ่ม)'):
            try:
                after, chg = float(r[f'% หลังได้มา/จำหน่าย{g}']), float(r[f'%ได้มา/จำหน่าย{g}'])
            except ValueError:
                continue
            before = after - chg if r['วิธีการ'] == 'ได้มา' else after + chg
            r[f'% ก่อนได้มา/จำหน่าย{g}'] = f'{before:.4f}'.rstrip('0').rstrip('.')
    return rows, unknown


def parse_ryt9_59(page):
    """-> (rows in R59 schema, company = ticker), problems. Table not found -> problems (= a failure)."""
    m = re.search(r'<table[^>]*>(.*?)</table>', page or '', re.S)
    if not m:
        return [], ['no <table> in article']
    t = m.group(1)

    def strip(s):
        return norm_space(html.unescape(re.sub(r'<[^>]+>', '', s)))

    heads = [strip(h) for h in re.findall(r'<th[^>]*>(.*?)</th>', t, re.S)]
    if heads != R59_HEADERS[:8]:
        return [], [f'unexpected headers {heads}']
    rows = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
        cells = [strip(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
        if len(cells) == 8:
            row = dict(zip(heads, cells))
            row['หมายเหตุ'] = ''
            row['_ticker'] = row['ชื่อบริษัท']
            rows.append(row)
    return rows, []


# ── company name -> ticker for 246-2 ───────────────────────────────────────────

def name_key(s):
    """'บริษัท ฟิลเตอร์ วิชั่น จำกัด (มหาชน)' / 'ฟิลเตอร์ วิชั่น จำกัด (มหาชน) บมจ.' -> 'ฟิลเตอร์วิชั่น'"""
    s = re.sub(r'^บริษัท', '', (s or '').strip())
    s = re.sub(r'จำกัด\s*\(มหาชน\)|บมจ\.?|\(ประเทศไทย\)', '', s)
    return re.sub(r'\s+', '', s)


def match_tickers(rows, candidates, names, person_hist):
    """Fill 'หลักทรัพย์' in 246-2 rows. names: {name_key: ticker}; person_hist: {person: {tickers}};
    candidates: symbols of the day's 246-2 news items. Order: name table, then a person who filed for
    exactly one candidate before, then one row left with one candidate left. Never a guess."""
    left = set(candidates)
    for r in rows:
        t = names.get(name_key(r['ชื่อบริษัท']))
        if t:
            r['หลักทรัพย์'] = t
            left.discard(t)
    for r in rows:
        if r['หลักทรัพย์']:
            continue
        hits = (person_hist.get(norm_space(r['ชื่อผู้ได้มา/จำหน่าย'])) or set()) & left
        if len(hits) == 1:
            r['หลักทรัพย์'] = hits.pop()
            left.discard(r['หลักทรัพย์'])
    rest = [r for r in rows if not r['หลักทรัพย์']]
    if len(rest) == 1 and len(left) == 1:
        rest[0]['หลักทรัพย์'] = left.pop()
    return [r['ชื่อบริษัท'] for r in rows if not r['หลักทรัพย์']]


def load_name_tables(root, cache):
    """Name table + person history from files the pipeline already has: data/history/*/r59.json from the
    SEC era (company 'X จำกัด (มหาชน) บมจ.(TICKER)'), names harvested from SET 59 documents (cache), and
    data/history/*/r246.json from the SEC era (filer -> tickers)."""
    names, person_hist, by_ticker = {}, {}, {}
    for f in sorted(glob.glob(os.path.join(root, 'data', 'history', '*', 'r59.json'))):
        snap = read_json(f) or {}
        if snap.get('source'):
            continue
        for r in snap.get('rows') or []:
            m = re.match(r'^(.*?)\s*\(([A-Z0-9&.\-]+)\)\s*$', r.get('ชื่อบริษัท', '') if isinstance(r, dict) else '')
            if m and name_key(m.group(1)):
                names[name_key(m.group(1))] = m.group(2)
                by_ticker[m.group(2)] = norm_space(m.group(1))
    for f in sorted(glob.glob(os.path.join(root, 'data', 'history', '*', 'r246.json'))):
        snap = read_json(f) or {}
        if snap.get('source'):
            continue
        for r in snap.get('rows') or []:
            if isinstance(r, dict) and r.get('หลักทรัพย์') and r.get('ชื่อผู้ได้มา/จำหน่าย'):
                person_hist.setdefault(norm_space(r['ชื่อผู้ได้มา/จำหน่าย']), set()).add(r['หลักทรัพย์'])
    for t, n in (cache.get('names') or {}).items():
        names[name_key(n)] = t
        by_ticker[t] = n
    return names, person_hist, by_ticker


# ── news headlines ─────────────────────────────────────────────────────────────

def read_json(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return None


def news_docs(root, since, until):
    """Summary documents found in news.json folders [since, until] -> {key: doc}.
    doc = {kind: set59|set246|ryt9, day, url, ts, title, symbols:set, correction:bool}."""
    docs = {}
    for path in sorted(glob.glob(os.path.join(root, 'public', 'data', 'history', '*', 'news.json'))):
        folder = os.path.basename(os.path.dirname(path))
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', folder) or not (since <= folder <= until):
            continue
        items = read_json(path)
        items = items if isinstance(items, list) else (items or {}).get('items', [])
        for it in items:
            title, link, src = norm_space(it.get('title')), it.get('link') or '', str(it.get('source', ''))
            kind = day = key = None
            if src.startswith('SET') and (m := SET59_TITLE.search(title) or SET246_TITLE.search(title)):
                kind = 'set59' if SET59_TITLE.search(title) else 'set246'
                day = thai_date_iso(m.group(1))
                nid = re.search(r'[?&]id=(\d+)', link)
                key = f'set:{nid.group(1)}' if nid else None
                url = link if nid and 'www.set.or.th/' in link else None
            elif src.startswith('RYT9') and (m := RYT9_TITLE.search(title)) and 'www.ryt9.com/' in link:
                kind, day, key, url = 'ryt9', thai_date_iso(m.group(1)), f'ryt9:{link}', link
            if not (kind and day and key and url):
                continue
            d = docs.setdefault(key, {'kind': kind, 'day': day, 'url': url, 'ts': it.get('ts') or 0, 'title': title,
                                      'symbols': set(), 'correction': bool(CORRECTION.search(title))})
            if it.get('tickerHint'):
                d['symbols'].add(str(it['tickerHint']).strip().upper())
    return docs


def drop_non_trading_ryt9(docs, cal):
    """RYT9 sometimes names an article after the day it went out, not the SEC day (the 4 Dec 2026 summary
    came out 8 Dec titled "7 ธ.ค. 2569", a SET holiday) -> a RYT9 article whose title day is not a SET
    trading day is dropped with a ::warning::, so it never makes a day of its own and its real day still
    goes to the SET 59 summary. cal None (lib/setHolidays.ts unreadable) -> nothing dropped (old behaviour)."""
    if cal is None:
        return docs
    out = {}
    for key, d in docs.items():
        if d['kind'] == 'ryt9' and not cal.is_trading_day(d['day']):
            print(f'::warning title=SEC RYT9 article on a non-trading day::"{d["title"]}" ({d["day"]} is not a SET '
                  f'trading day) - skipped, no file for that day; days without a RYT9 article use the SET 59 summary')
            continue
        out[key] = d
    return out


# ── fetching ───────────────────────────────────────────────────────────────────

class Fetcher:
    def __init__(self, max_requests):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.last, self.count, self.max = 0.0, 0, max_requests
        self.blocked = set()

    def can(self, url):
        return self.count < self.max and host_of(url) not in self.blocked

    def get(self, url):
        host = host_of(url)
        if host not in ALLOWED_HOSTS:
            raise ValueError(f'host not allowed: {host}')
        wait = REQUEST_GAP - (time.monotonic() - self.last)
        if self.last and wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html',
                                                   'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8'})
        try:
            with self.op.open(req, timeout=25) as r:
                body = r.read().decode('utf-8', errors='replace')
        except urllib.error.HTTPError as e:
            if e.code in (403, 429):
                self.blocked.add(host)
                raise SourceBlocked(f'{host} HTTP {e.code}') from e
            raise
        finally:
            self.last = time.monotonic()
            self.count += 1
        if len(body.strip()) < 500:
            self.blocked.add(host)
            raise SourceBlocked(f'{host} empty page ({len(body)} bytes)')
        return body


def host_of(url):
    m = re.match(r'https?://([^/]+)/', url or '')
    return m.group(1) if m else ''


def parse_doc(kind, page):
    """-> (rows, names, problems). problems non-empty with no rows = could not read the document."""
    if kind == 'ryt9':
        rows, probs = parse_ryt9_59(page)
        return rows, {}, probs
    body = set_body(page)
    if body is None:
        return [], {}, ['no announcement box (div.raw-html)']
    if kind == 'set59':
        rows, names, unknown = parse_set59(body)
        return rows, names, ([] if rows or 'สรุปแบบ' in body else ['no rows']) + [f'unparsed: {u}' for u in unknown]
    rows, unknown = parse_set246(body)
    return rows, {}, ([] if rows or 'สรุปแบบ' in body else ['no rows']) + [f'unparsed: {u}' for u in unknown]


# ── building days ──────────────────────────────────────────────────────────────

def pick_docs(day_docs):
    """Docs of one kind for one day: a correction replaces the whole day (newest correction and later)."""
    day_docs = sorted(day_docs, key=lambda d: d['ts'])
    fixes = [i for i, d in enumerate(day_docs) if d['correction']]
    return day_docs[fixes[-1]:] if fixes else day_docs


def row_names(rows, names_by_ticker):
    for r in rows:
        t = r.get('_ticker')
        if t and r['ชื่อบริษัท'] == t and names_by_ticker.get(t):
            r['ชื่อบริษัท'] = f'{names_by_ticker[t]} ({t})'
    return rows


def merge_rows(day_docs):
    """Rows of several documents of one day. SET posts the same summary once per symbol (different ids,
    same body), so a row counts as many times as the document holding it most often, not the sum."""
    best, order = {}, []
    for d in day_docs:
        seen = {}
        for r in d['rows']:
            k = json.dumps(r, ensure_ascii=False, sort_keys=True)
            seen[k] = seen.get(k, 0) + 1
            if seen[k] > best.get(k, 0):
                best[k] = seen[k]
                order.append(r)
    return [dict(r) for r in order]


def clean(rows, headers):
    return [{h: r.get(h, '') for h in headers} for r in rows]


def build_days(docs, cache, names, person_hist, names_by_ticker):
    """-> {(name, day): (status, source, rows, unmatched)} from cached documents only."""
    by = {}
    for key, d in docs.items():
        c = (cache.get('docs') or {}).get(key)
        if c and c.get('status') == 'ok':
            by.setdefault((d['kind'], d['day']), []).append(d | {'rows': c.get('rows') or [], 'key': key})
    out = {}
    days = sorted({day for (_, day) in by})
    for day in days:
        ryt9, set59, set246 = (pick_docs(by.get((k, day), [])) for k in ('ryt9', 'set59', 'set246'))
        if ryt9:
            rows = [dict(r) for r in ryt9[-1]['rows']]  # newest article wins the whole day
            out[('r59', day)] = ('ok' if rows else 'empty', 'ryt9', clean(row_names(rows, names_by_ticker), R59_HEADERS), [])
        elif set59:
            rows = merge_rows(set59)
            out[('r59', day)] = ('ok' if rows else 'empty', 'set', clean(rows, R59_HEADERS), [])
        if set246:
            rows = merge_rows(set246)
            # every symbol SET attached to a 246-2 summary of this day (superseded documents too)
            cands = set().union(*(d['symbols'] for d in docs.values() if d['kind'] == 'set246' and d['day'] == day))
            unmatched = match_tickers(rows, cands, names, person_hist)
            out[('r246', day)] = ('ok' if rows else 'empty', 'set', clean(rows, R246_HEADERS), unmatched)
        elif ryt9 or set59:
            out[('r246', day)] = ('empty', 'set', [], [])
    return out


def write_day(root, name, day, status, source, rows, now_iso, replace_current=False):
    """History D/<name>.json (not over SEC-era files, not when unchanged) + current file when D is new enough
    (replace_current: the current file holds a day that is no longer valid -> any day replaces it).
    -> 'written' | 'unchanged' | 'sec-era'."""
    payload = {'generatedAt': now_iso, 'date': day, 'from': day, 'to': day, 'dateBasis': BASIS[name],
               'fetchDate': now_iso[:10], 'fetched_ok': True, 'status': status, 'source': source,
               'headers': R59_HEADERS if name == 'r59' else R246_HEADERS, 'rows': rows}
    hist = os.path.join(root, 'data', 'history', day, f'{name}.json')
    prev = read_json(hist)
    if isinstance(prev, dict) and not prev.get('source'):
        return 'sec-era'
    if isinstance(prev, dict) and prev.get('rows') == rows and prev.get('status') == status:
        result = 'unchanged'
    else:
        os.makedirs(os.path.dirname(hist), exist_ok=True)
        with open(hist, 'w', encoding='utf-8') as f:
            json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
        result = 'written'
    cur_file = os.path.join(root, 'public', 'data', 'sec', f'{name}.json')
    cur = read_json(cur_file) or {}
    cur_day = cur.get('date') or ''
    if replace_current or day > cur_day or (day == cur_day and cur.get('source') and cur.get('rows') != rows):
        os.makedirs(os.path.dirname(cur_file), exist_ok=True)
        with open(cur_file, 'w', encoding='utf-8') as f:
            json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
    return result


# ── main ───────────────────────────────────────────────────────────────────────

def plan_fetches(docs, cache, names_by_ticker):
    """Which uncached documents to fetch, newest day first: every RYT9 article and SET 246-2 document;
    a SET 59 document only when the day has no RYT9 article, or its RYT9 rows name a ticker we have no
    full company name for."""
    cached = cache.get('docs') or {}
    ryt9_days = {d['day'] for d in docs.values() if d['kind'] == 'ryt9'}
    need_names = set()
    for key, d in docs.items():
        if d['kind'] == 'ryt9' and cached.get(key, {}).get('status') == 'ok':
            if any(r.get('_ticker') not in names_by_ticker for r in cached[key].get('rows') or []):
                need_names.add(d['day'])
    out = []
    for key, d in sorted(docs.items(), key=lambda kv: (kv[1]['day'], kv[1]['kind'] != 'ryt9', kv[1]['ts']), reverse=True):
        if cached.get(key, {}).get('status') == 'ok' or d['day'] < FIRST_NEWS_DAY:
            continue
        if d['kind'] == 'set59' and d['day'] in ryt9_days and d['day'] not in need_names:
            continue
        out.append(key)
    # RYT9 first within a day (its rows decide whether SET 59 is still needed)
    out.sort(key=lambda k: (docs[k]['day'], {'ryt9': 2, 'set246': 1, 'set59': 0}[docs[k]['kind']]), reverse=True)
    return out


def run(root, since, until, max_requests, fetch=True, fetcher=None, now=None, holidays_path=SET_HOLIDAYS_TS):
    now = now or datetime.now(BKK)
    now_iso = now.astimezone(timezone.utc).isoformat(timespec='seconds')
    cache_path = os.path.join(root, 'data', 'sec_news_cache.json')
    cache = read_json(cache_path) or {}
    cache.setdefault('docs', {})
    cache.setdefault('names', {})
    cal, cal_problem = load_set_calendar(holidays_path)
    if cal is None:
        print(f'::warning title=SET holiday list unreadable::{cal_problem} - RYT9 articles are not checked '
              f'against SET trading days this run')
    docs = drop_non_trading_ryt9(news_docs(root, since, until), cal)
    failed = []
    if fetch:
        fetcher = fetcher or Fetcher(max_requests)
        by_ticker = load_name_tables(root, cache)[2]
        pending = plan_fetches(docs, cache, by_ticker)
        while pending:
            key = pending.pop(0)
            d = docs[key]
            if not fetcher.can(d['url']):
                continue
            try:
                page = fetcher.get(d['url'])
            except SourceBlocked as e:
                print(f'::warning title=SEC news source blocked::{e} - stopped using it this run')
                failed.append(key)
                continue
            except Exception as e:  # noqa: BLE001
                print(f'::warning title=SEC news fetch failed::{d["url"]}: {e.__class__.__name__}: {e}')
                failed.append(key)
                continue
            rows, names, probs = parse_doc(d['kind'], page)
            if probs and not rows:
                print(f'::warning title=SEC news parse failed::{d["url"]}: {"; ".join(probs)[:300]}')
                failed.append(key)
                continue
            for p in probs:
                print(f'  WARN {d["kind"]} {d["day"]}: {p}')
            cache['names'].update(names)
            cache['docs'][key] = {'kind': d['kind'], 'day': d['day'], 'status': 'ok', 'rows': rows,
                                  'fetched_at': now_iso}
            print(f'  {d["kind"]} {d["day"]}: {len(rows)} rows <- {d["url"]}')
            if d['kind'] == 'ryt9':  # a RYT9 article may now need the SET 59 names
                by_ticker.update(cache['names'])
                pending = [k for k in plan_fetches(docs, cache, by_ticker) if k not in failed]
        print(f'requests: {fetcher.count}/{max_requests}')
    names, person_hist, by_ticker = load_name_tables(root, cache)
    built = build_days(docs, cache, names, person_hist, by_ticker)
    # a current file left on a non-trading day by an older run (RYT9 "7 ธ.ค." article) -> the newest valid
    # day replaces it (days are written oldest first, so the last one written wins)
    stale_current = set()
    for name in ('r59', 'r246'):
        cur = read_json(os.path.join(root, 'public', 'data', 'sec', f'{name}.json')) or {}
        cd = str(cur.get('date') or '')
        if (cal and cur.get('source') and re.fullmatch(r'\d{4}-\d{2}-\d{2}', cd) and cd >= FIRST_NEWS_DAY
                and not cal.is_trading_day(cd) and any(n == name and d >= FIRST_NEWS_DAY for n, d in built)):
            print(f'  {name}: current file is on {cd} (not a SET trading day) - replaced by the newest trading day')
            stale_current.add(name)
    summary = []
    for (name, day), (status, source, rows, unmatched) in sorted(built.items()):
        if day < FIRST_NEWS_DAY:  # SEC-era days (market.sec.or.th snapshots) are never rewritten
            continue
        res = write_day(root, name, day, status, source, rows, now_iso, replace_current=name in stale_current)
        summary.append((name, day, status, source, len(rows), res))
        if unmatched:
            print(f'  {name} {day}: company name without ticker (kept as name): {", ".join(unmatched)}')
    for s in summary:
        print('  {} {} {} via {} rows={} -> {}'.format(*s))
    cutoff = (now.date() - timedelta(days=CACHE_DAYS)).isoformat()
    cache['docs'] = {k: v for k, v in cache['docs'].items() if v.get('day', '') >= cutoff}
    cache['generated_at'] = now_iso
    os.makedirs(os.path.dirname(cache_path), exist_ok=True)
    with open(cache_path, 'w', encoding='utf-8') as f:
        json.dump(cache, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    return (1 if failed else 0), summary


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--since', help='first news.json folder to read (default: today - 10 days)')
    ap.add_argument('--until', help='last news.json folder to read (default: today)')
    ap.add_argument('--max-requests', type=int, default=MAX_REQUESTS)
    ap.add_argument('--no-fetch', action='store_true')
    ap.add_argument('--out-root', default=None, help='read + write under this dir instead of the repo (testing)')
    args = ap.parse_args(argv)
    today = datetime.now(BKK).date()
    since = args.since or (today - timedelta(days=NEWS_DAYS)).isoformat()
    until = args.until or today.isoformat()
    rc, _ = run(args.out_root or ROOT, since, until, args.max_requests, fetch=not args.no_fetch)
    if rc:
        print('some SEC summary documents could not be fetched (exit 1 - the workflow step is continue-on-error)')
    return rc


if __name__ == '__main__':
    sys.exit(main())
