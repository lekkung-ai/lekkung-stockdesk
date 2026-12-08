"""
pytest for save_sec_from_news.py - parsers on real (trimmed) pages in scripts/fixtures/sec_news/,
day states / corrections / name matching on a temp repo with a fake fetcher (no network).

Usage:
    python -m pytest scripts/test_save_sec_from_news.py -q
"""

import json
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import save_sec_from_news as s  # noqa: E402

FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'sec_news')


def page(name):
    with open(os.path.join(FX, name + '.html'), encoding='utf-8') as f:
        return f.read()


# ── parsers on real pages (row counts = the 2026-12-04 research) ───────────────

def test_set59_real_pages():
    rows, names, unknown = s.parse_set59(s.set_body(page('set59_1110_ASW')))
    assert len(rows) == 5 and unknown == []
    asw = next(r for r in rows if r['_ticker'] == 'ASW')
    assert asw['ชื่อบริษัท'] == 'บริษัท แอสเซทไวส์ จำกัด (มหาชน) (ASW)'
    assert (asw['ชื่อผู้บริหาร'], asw['วันที่ได้มา/จำหน่าย'], asw['จำนวน'], asw['ราคา'], asw['วิธีการได้มา/จำหน่าย']) == \
        ('นาย กรมเชษฐ์ วิพันธ์พงษ์', '09/11/2569', '3,500', '7.45', 'ซื้อ')
    assert names['SEAFCO'] == 'บริษัท ซีฟโก้ จำกัด (มหาชน)'
    rows, _, unknown = s.parse_set59(s.set_body(page('set59_1202_BGC')))
    assert len(rows) == 32 and unknown == []
    assert {r['วิธีการได้มา/จำหน่าย'] for r in rows} == {'ซื้อ', 'ขาย'}
    assert sum(r['ความสัมพันธ์ *'] != 'ผู้รายงาน' for r in rows) == 2


def test_set246_real_pages_and_pct_before():
    rows, unknown = s.parse_set246(s.set_body(page('set246_1110_FVC')))
    assert len(rows) == 1 and unknown == []
    r = rows[0]
    assert (r['ชื่อบริษัท'], r['ชื่อผู้ได้มา/จำหน่าย'], r['วิธีการ'], r['ประเภทหลักทรัพย์'], r['วันที่ได้มา/จำหน่าย']) == \
        ('บริษัท ฟิลเตอร์ วิชั่น จำกัด (มหาชน)', 'นางสาว ณัชชา เปี้ยสืบ', 'จำหน่าย', 'หุ้น', '06/11/2569')
    # same numbers the SEC page showed for this filing on 2026-11-10
    assert (r['% ก่อนได้มา/จำหน่าย'], r['%ได้มา/จำหน่าย'], r['% หลังได้มา/จำหน่าย']) == ('20.03', '0.0456', '19.9844')
    assert r['หมายเลข'] == '' and r['PDF'] == '' and r['หลักทรัพย์'] == ''
    rows, unknown = s.parse_set246(s.set_body(page('set246_1111_PROEN')))
    assert len(rows) == 3 and unknown == []
    assert rows[2]['ชื่อผู้ได้มา/จำหน่าย'] == 'กิตติพันธ์ ศรีบัวเอี่ยม'
    assert rows[2]['% ก่อนได้มา/จำหน่าย (กลุ่ม)'] == '25.8238'  # 34.4614 - 8.6376


def test_ryt9_real_pages():
    rows, probs = s.parse_ryt9_59(page('ryt9_59_1110'))
    assert len(rows) == 5 and probs == []
    assert rows[0] == {'ชื่อบริษัท': 'SEAFCO', 'ชื่อผู้บริหาร': 'นาย ณรงค์ ทัศนนิพันธ์', 'ความสัมพันธ์ *': 'ผู้รายงาน',
                       'ประเภทหลักทรัพย์': 'หุ้นสามัญ', 'วันที่ได้มา/จำหน่าย': '05/11/2569', 'จำนวน': '80,500',
                       'ราคา': '2.92', 'วิธีการได้มา/จำหน่าย': 'ซื้อ', 'หมายเหตุ': '', '_ticker': 'SEAFCO'}
    rows, probs = s.parse_ryt9_59(page('ryt9_59_1202'))
    assert len(rows) == 32 and probs == []
    assert s.parse_ryt9_59('<html>no table</html>')[1]


def test_dates():
    assert s.thai_date_iso('10 พฤศจิกายน 2569') == '2026-11-10'
    assert s.thai_date_iso('2 ธ.ค. 2569') == '2026-12-02'
    assert s.thai_date_iso('8 ตุลา 2569') is None
    assert s.thai_date_text('9 พฤศจิกายน 2569') == '09/11/2569'


# ── name -> ticker for 246-2 ───────────────────────────────────────────────────

def r246(company, person):
    r = {h: '' for h in s.R246_HEADERS}
    r.update({'ชื่อบริษัท': company, 'ชื่อผู้ได้มา/จำหน่าย': person})
    return r


def test_match_tickers_order_and_no_guessing():
    names = {s.name_key('โปรเอ็น คอร์ป จำกัด (มหาชน) บมจ.'): 'PROEN'}
    hist = {'นางสาว ปรียนันท์ พิริยะกุลเวช': {'FVC'}}
    rows = [r246('บริษัท บัตรกรุงไทย จำกัด (มหาชน)', 'นาย มงคล'), r246('บริษัท ฟิลเตอร์ วิชั่น จำกัด (มหาชน)',
            'นางสาว ปรียนันท์ พิริยะกุลเวช'), r246('บริษัท โปรเอ็น คอร์ป จำกัด (มหาชน)', 'X')]
    assert s.match_tickers(rows, {'KTC', 'FVC', 'PROEN'}, names, hist) == []
    assert [r['หลักทรัพย์'] for r in rows] == ['KTC', 'FVC', 'PROEN']  # name table, person, last one left
    rows = [r246('บริษัท เอ จำกัด (มหาชน)', 'A'), r246('บริษัท บี จำกัด (มหาชน)', 'B')]
    assert s.match_tickers(rows, {'AAA', 'BBB'}, {}, {}) == ['บริษัท เอ จำกัด (มหาชน)', 'บริษัท บี จำกัด (มหาชน)']
    assert [r['หลักทรัพย์'] for r in rows] == ['', '']


# ── run(): day states on a temp repo ───────────────────────────────────────────

class FakeFetcher:
    def __init__(self, pages, fail=()):
        self.pages, self.fail, self.count = pages, set(fail), 0

    def can(self, url):
        return True

    def get(self, url):
        self.count += 1
        if url in self.fail:
            raise s.SourceBlocked('www.ryt9.com HTTP 403')
        return self.pages[url]


RYT9_1202 = 'https://www.ryt9.com/s/iq/12861106'
SET246_1111 = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=107653811&symbol=PROEN'
NOW = datetime(2026, 12, 4, 10, 30, tzinfo=s.BKK)


def news(root, folder, items):
    d = root / 'public' / 'data' / 'history' / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / 'news.json').write_text(json.dumps(items, ensure_ascii=False), encoding='utf-8')


def item(title, link, source, hint=None, ts=1):
    it = {'title': title, 'link': link, 'source': source, 'ts': ts}
    if hint:
        it['tickerHint'] = hint
    return it


def read(root, *parts):
    p = root.joinpath(*parts)
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


def test_ok_empty_and_no_article(tmp_path):
    news(tmp_path, '2026-12-03', [
        item('ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร 2 ธ.ค. 2569', RYT9_1202, 'RYT9 (หุ้น)'),
        item('SEC News : สรุปแบบ 59 ประจำวันที่ 2 ธันวาคม 2569',
             'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=108376701&symbol=BGC', 'SET (ตลาดหลักทรัพย์)', 'BGC'),
    ])
    # every RYT9 ticker already has a name -> SET 59 is not fetched
    (tmp_path / 'data').mkdir()
    rows = s.parse_ryt9_59(page('ryt9_59_1202'))[0]
    (tmp_path / 'data' / 'sec_news_cache.json').write_text(json.dumps(
        {'docs': {}, 'names': {r['_ticker']: f'บริษัท {r["_ticker"]} จำกัด (มหาชน)' for r in rows}}, ensure_ascii=False),
        encoding='utf-8')
    f = FakeFetcher({RYT9_1202: page('ryt9_59_1202')})
    rc, summary = s.run(str(tmp_path), '2026-11-25', '2026-12-04', 10, fetcher=f, now=NOW)
    assert rc == 0 and f.count == 1
    h59 = read(tmp_path, 'data', 'history', '2026-12-02', 'r59.json')
    assert h59['status'] == 'ok' and h59['source'] == 'ryt9' and len(h59['rows']) == 32
    assert h59['rows'][0]['ชื่อบริษัท'].endswith(')') and '_ticker' not in h59['rows'][0]
    h246 = read(tmp_path, 'data', 'history', '2026-12-02', 'r246.json')
    assert h246['status'] == 'empty' and h246['rows'] == [] and h246['fetched_ok'] is True  # 59 out, no 246-2 doc
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json')['date'] == '2026-12-02'
    assert not (tmp_path / 'data' / 'history' / '2026-12-03').exists()  # no article for 3 Dec yet -> nothing
    # second run: everything cached, no request, nothing rewritten
    f2 = FakeFetcher({})
    rc, summary = s.run(str(tmp_path), '2026-11-25', '2026-12-04', 10, fetcher=f2, now=NOW)
    assert f2.count == 0 and {x[5] for x in summary} == {'unchanged'}


def test_ryt9_names_missing_fetches_set59_and_fills_full_names(tmp_path):
    set59 = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=108376701&symbol=BGC'
    news(tmp_path, '2026-12-03', [
        item('ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร 2 ธ.ค. 2569', RYT9_1202, 'RYT9 (หุ้น)'),
        item('SEC News : สรุปแบบ 59 ประจำวันที่ 2 ธันวาคม 2569', set59, 'SET (ตลาดหลักทรัพย์)', 'BGC'),
    ])
    f = FakeFetcher({RYT9_1202: page('ryt9_59_1202'), set59: page('set59_1202_BGC')})
    rc, _ = s.run(str(tmp_path), '2026-11-25', '2026-12-04', 10, fetcher=f, now=NOW)
    assert rc == 0 and f.count == 2
    rows = read(tmp_path, 'data', 'history', '2026-12-02', 'r59.json')['rows']
    assert read(tmp_path, 'data', 'history', '2026-12-02', 'r59.json')['source'] == 'ryt9'
    assert any(r['ชื่อบริษัท'] == 'บริษัท บีจี คอนเทนเนอร์ กล๊าส จำกัด (มหาชน) (BGC)' for r in rows)
    assert any(r['ราคา'] == '3.468' for r in rows)  # RYT9 precision kept (SET text rounds to 3.46)


def test_set59_fallback_when_no_ryt9(tmp_path):
    set59 = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=108376701&symbol=BGC'
    news(tmp_path, '2026-12-03', [item('SEC News : สรุปแบบ 59 ประจำวันที่ 2 ธันวาคม 2569', set59, 'SET (ตลาดหลักทรัพย์)', 'BGC')])
    f = FakeFetcher({set59: page('set59_1202_BGC')})
    s.run(str(tmp_path), '2026-11-25', '2026-12-04', 10, fetcher=f, now=NOW)
    h = read(tmp_path, 'data', 'history', '2026-12-02', 'r59.json')
    assert h['source'] == 'set' and len(h['rows']) == 32


def test_failure_writes_nothing_and_exit_1(tmp_path, capsys):
    news(tmp_path, '2026-12-03', [
        item('ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร 2 ธ.ค. 2569', RYT9_1202, 'RYT9 (หุ้น)')])
    sec = tmp_path / 'public' / 'data' / 'sec'
    sec.mkdir(parents=True)
    old = {'date': '2026-11-10', 'rows': [{'ชื่อบริษัท': 'X (SAFE)'}]}
    (sec / 'r59.json').write_text(json.dumps(old, ensure_ascii=False), encoding='utf-8')
    rc, _ = s.run(str(tmp_path), '2026-11-25', '2026-12-04', 10, fetcher=FakeFetcher({}, fail={RYT9_1202}), now=NOW)
    assert rc == 1
    assert not (tmp_path / 'data' / 'history' / '2026-12-02').exists()
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json') == old
    assert '::warning title=SEC news source blocked::' in capsys.readouterr().out


def test_246_names_and_correction_replaces_day(tmp_path):
    first = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=107548811&symbol=FVC'
    news(tmp_path, '2026-11-12', [
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569', first, 'SET (ตลาดหลักทรัพย์)', 'FVC', ts=1),
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569 (แก้ไข)', SET246_1111, 'SET (ตลาดหลักทรัพย์)', 'PROEN', ts=2),
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569 (แก้ไข)', SET246_1111, 'SET (ตลาดหลักทรัพย์)', 'KTC', ts=2),
    ])
    hist = tmp_path / 'data' / 'history' / '2026-10-01'  # SEC-era history: filer -> ticker, name table
    hist.mkdir(parents=True)
    (hist / 'r246.json').write_text(json.dumps({'rows': [{'หลักทรัพย์': 'FVC', 'ชื่อผู้ได้มา/จำหน่าย': 'นางสาว ปรียนันท์ พิริยะกุลเวช'}]},
                                               ensure_ascii=False), encoding='utf-8')
    (hist / 'r59.json').write_text(json.dumps({'rows': [{'ชื่อบริษัท': 'โปรเอ็น คอร์ป จำกัด (มหาชน) บมจ.(PROEN)'}]},
                                              ensure_ascii=False), encoding='utf-8')
    f = FakeFetcher({first: page('set246_1110_FVC'), SET246_1111: page('set246_1111_PROEN')})
    s.run(str(tmp_path), '2026-11-11', '2026-12-04', 10, fetcher=f, now=NOW)
    rows = read(tmp_path, 'data', 'history', '2026-11-11', 'r246.json')['rows']
    assert len(rows) == 3  # the correction replaced the first document, not added to it
    assert [r['หลักทรัพย์'] for r in rows] == ['KTC', 'FVC', 'PROEN']


def test_same_summary_posted_once_per_symbol_counts_once(tmp_path):
    # SET posts one day's summary under each symbol: different ids, same body (seen 11 Nov, 25 Nov, 3 Dec)
    twin = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=107653801&symbol=FVC'
    news(tmp_path, '2026-11-12', [
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569', twin, 'SET (ตลาดหลักทรัพย์)', 'FVC'),
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569', SET246_1111, 'SET (ตลาดหลักทรัพย์)', 'PROEN'),
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569', SET246_1111, 'SET (ตลาดหลักทรัพย์)', 'KTC'),
    ])
    hist = tmp_path / 'data' / 'history' / '2026-10-01'
    hist.mkdir(parents=True)
    (hist / 'r246.json').write_text(json.dumps({'rows': [{'หลักทรัพย์': 'FVC', 'ชื่อผู้ได้มา/จำหน่าย': 'นางสาว ปรียนันท์ พิริยะกุลเวช'}]},
                                               ensure_ascii=False), encoding='utf-8')
    (hist / 'r59.json').write_text(json.dumps({'rows': [{'ชื่อบริษัท': 'โปรเอ็น คอร์ป จำกัด (มหาชน) บมจ.(PROEN)'}]},
                                              ensure_ascii=False), encoding='utf-8')
    f = FakeFetcher({twin: page('set246_1111_PROEN'), SET246_1111: page('set246_1111_PROEN')})
    s.run(str(tmp_path), '2026-11-11', '2026-12-04', 10, fetcher=f, now=NOW)
    rows = read(tmp_path, 'data', 'history', '2026-11-11', 'r246.json')['rows']
    assert [r['หลักทรัพย์'] for r in rows] == ['KTC', 'FVC', 'PROEN']


def test_unmatched_company_kept_without_ticker(tmp_path):
    hist = tmp_path / 'data' / 'history' / '2026-10-01'
    hist.mkdir(parents=True)
    (hist / 'r59.json').write_text(json.dumps({'rows': [{'ชื่อบริษัท': 'โปรเอ็น คอร์ป จำกัด (มหาชน) บมจ.(PROEN)'}]},
                                              ensure_ascii=False), encoding='utf-8')
    news(tmp_path, '2026-11-12', [
        item('SEC News : สรุปแบบ 246-2 ประจำวันที่ 11 พฤศจิกายน 2569', SET246_1111, 'SET (ตลาดหลักทรัพย์)', 'PROEN')])
    s.run(str(tmp_path), '2026-11-11', '2026-12-04', 10, fetcher=FakeFetcher({SET246_1111: page('set246_1111_PROEN')}), now=NOW)
    rows = read(tmp_path, 'data', 'history', '2026-11-11', 'r246.json')['rows']
    assert [r['หลักทรัพย์'] for r in rows] == ['', '', 'PROEN']  # 2 rows left, 0 candidates left -> no guess
    assert rows[0]['ชื่อบริษัท'] == 'บริษัท บัตรกรุงไทย จำกัด (มหาชน)'


def test_sec_era_days_never_touched(tmp_path):
    news(tmp_path, '2026-11-11', [item('ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร 10 พ.ย. 2569',
                                       'https://www.ryt9.com/s/iq/12855788', 'RYT9 (หุ้น)')])
    d = tmp_path / 'data' / 'history' / '2026-11-10'
    d.mkdir(parents=True)
    sec_snap = {'date': '2026-11-10', 'rows': [{'ชื่อบริษัท': 'X (MGI)'}]}
    (d / 'r59.json').write_text(json.dumps(sec_snap, ensure_ascii=False), encoding='utf-8')
    s.run(str(tmp_path), '2026-11-11', '2026-12-04', 10,
          fetcher=FakeFetcher({'https://www.ryt9.com/s/iq/12855788': page('ryt9_59_1110')}), now=NOW)
    assert read(tmp_path, 'data', 'history', '2026-11-10', 'r59.json') == sec_snap
    assert not (d / 'r246.json').exists()
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json') is None


def test_public_file_only_moves_forward(tmp_path):
    sec = tmp_path / 'public' / 'data' / 'sec'
    sec.mkdir(parents=True)
    newer = {'date': '2026-12-03', 'source': 'ryt9', 'rows': [{'a': 1}]}
    (sec / 'r59.json').write_text(json.dumps(newer), encoding='utf-8')
    assert s.write_day(str(tmp_path), 'r59', '2026-12-02', 'ok', 'ryt9', [{'b': 2}], '2026-12-04T03:00:00+00:00') == 'written'
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json') == newer


def test_set246_chain_principle_lines():
    # real lines from the 25 Nov 2026 summary (indirect acquisition through a parent company)
    body = '\n'.join([
        '1. รายงานการได้มา Chain principle หุ้นของ บริษัท บลูเวนเจอร์ กรุ๊ป จำกัด (มหาชน) (listed)',
        'โดย บริษัท ไทยรี กรุ๊ป โฮลดิ้งส์ จำกัด (มหาชน)',
        'ซึ่งเป็นการได้มา Chain principle เมื่อวันที่ 25 พฤศจิกายน 2569',
        'จำนวนหลักทรัพย์ที่ได้มา Chain principle คิดเป็น 0% ของสิทธิออกเสียงทั้งหมดของกิจการ',
        'จำนวนหลักทรัพย์ภายหลังการได้มา Chain principle คิดเป็น 0% ของสิทธิออกเสียงทั้งหมดของกิจการ',
        'จำนวนหลักทรัพย์ที่ได้มา Chain principle ของกลุ่มคิดเป็น 65% ของสิทธิออกเสียงทั้งหมดของกิจการ',
        'จำนวนหลักทรัพย์ภายหลังการได้มา Chain principle ของกลุ่มคิดเป็น 65% ของสิทธิออกเสียงทั้งหมดของกิจการ',
    ])
    rows, unknown = s.parse_set246(body)
    assert unknown == [] and len(rows) == 1
    r = rows[0]
    assert (r['วิธีการ'], r['ประเภทหลักทรัพย์'], r['ชื่อบริษัท'], r['หมายเหตุ']) == \
        ('ได้มา', 'หุ้น', 'บริษัท บลูเวนเจอร์ กรุ๊ป จำกัด (มหาชน)', 'Chain principle')
    assert (r['วันที่ได้มา/จำหน่าย'], r['%ได้มา/จำหน่าย (กลุ่ม)'], r['% หลังได้มา/จำหน่าย (กลุ่ม)'], r['% ก่อนได้มา/จำหน่าย (กลุ่ม)']) == \
        ('25/11/2569', '65', '65', '0')


# ── SET trading days (lib/setHolidays.ts) and RYT9 articles named after a holiday ──

import set_calendar as sc  # noqa: E402

RYT9_HOLIDAY = 'https://www.ryt9.com/s/iq/12861763'  # the 4 Dec 2026 summary, titled "7 ธ.ค. 2569"
SET59_0402 = 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=108376701&symbol=BGC'


def test_set_calendar_reads_set_holidays_ts():
    cal, problem = sc.load_set_calendar()
    assert problem is None
    assert len([d for d in cal.holidays if d.startswith('2027-')]) == 18
    assert {'2026-12-07', '2026-12-10', '2026-12-31', '2026-10-16'} <= cal.holidays  # 10-16 = SPECIAL
    assert not cal.is_trading_day('2026-12-07') and not cal.is_trading_day('2026-12-05')  # holiday, Saturday
    assert cal.is_trading_day('2026-12-04') and cal.is_trading_day('2026-12-08')


def test_set_calendar_strict_or_nothing(tmp_path):
    src = open(sc.DEFAULT_PATH, encoding='utf-8').read()
    no2027 = tmp_path / 'no2027.ts'
    no2027.write_text(src.replace('2027: [', '2028: ['), encoding='utf-8')
    assert sc.load_set_calendar(str(no2027)) == (None, 'no2027.ts: no holidays for year(s) 2027')
    nospecial = tmp_path / 'nospecial.ts'
    nospecial.write_text(src.replace('const SPECIAL', 'const OTHER'), encoding='utf-8')
    assert sc.load_set_calendar(str(nospecial))[0] is None
    assert sc.load_set_calendar(str(tmp_path / 'missing.ts'))[0] is None


def holiday_article_repo(root):
    """8 Dec 2026 morning: RYT9 article for Fri 4 Dec titled "7 ธ.ค." (holiday) + SET 59 for 4 Dec."""
    news(root, '2026-12-08', [
        item('ข้อมูลแบบรายงานการเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร 7 ธ.ค. 2569', RYT9_HOLIDAY, 'RYT9 (หุ้น)'),
        item('SEC News : สรุปแบบ 59 ประจำวันที่ 4 ธันวาคม 2569', SET59_0402, 'SET (ตลาดหลักทรัพย์)', 'BGC'),
    ])


def test_ryt9_article_named_after_holiday_makes_no_day(tmp_path, capsys):
    holiday_article_repo(tmp_path)
    f = FakeFetcher({SET59_0402: page('set59_1202_BGC')})  # the RYT9 article must not be requested
    rc, summary = s.run(str(tmp_path), '2026-11-28', '2026-12-08', 10, fetcher=f,
                        now=datetime(2026, 12, 8, 10, 30, tzinfo=s.BKK))
    assert rc == 0 and f.count == 1
    assert not (tmp_path / 'data' / 'history' / '2026-12-07').exists()
    h = read(tmp_path, 'data', 'history', '2026-12-04', 'r59.json')
    assert h['source'] == 'set' and len(h['rows']) == 32
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json')['date'] == '2026-12-04'
    out = capsys.readouterr().out
    assert '::warning title=SEC RYT9 article on a non-trading day::' in out and '2026-12-07' in out


def test_cached_holiday_article_and_stale_current_file(tmp_path):
    """Next run from the old cache (RYT9 doc already cached for 7 Dec, current file on 7 Dec): no 7 Dec
    file comes back and the current file goes back to 4 Dec."""
    holiday_article_repo(tmp_path)
    (tmp_path / 'data').mkdir()
    ryt9_rows = s.parse_ryt9_59(page('ryt9_59_1202'))[0][:20]
    set_rows = s.parse_set59(s.set_body(page('set59_1202_BGC')))[0]
    (tmp_path / 'data' / 'sec_news_cache.json').write_text(json.dumps({'names': {}, 'docs': {
        f'ryt9:{RYT9_HOLIDAY}': {'kind': 'ryt9', 'day': '2026-12-07', 'status': 'ok', 'rows': ryt9_rows},
        'set:108376701': {'kind': 'set59', 'day': '2026-12-04', 'status': 'ok', 'rows': set_rows},
    }}, ensure_ascii=False), encoding='utf-8')
    sec = tmp_path / 'public' / 'data' / 'sec'
    sec.mkdir(parents=True)
    for name in ('r59', 'r246'):
        (sec / f'{name}.json').write_text(json.dumps({'date': '2026-12-07', 'source': 'ryt9', 'rows': []}), encoding='utf-8')
    rc, _ = s.run(str(tmp_path), '2026-11-28', '2026-12-08', 10, fetch=False, now=datetime(2026, 12, 8, 21, 0, tzinfo=s.BKK))
    assert rc == 0
    assert not (tmp_path / 'data' / 'history' / '2026-12-07').exists()
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json')['date'] == '2026-12-04'
    assert read(tmp_path, 'public', 'data', 'sec', 'r59.json')['source'] == 'set'
    assert read(tmp_path, 'public', 'data', 'sec', 'r246.json')['date'] == '2026-12-04'


def test_holiday_list_unreadable_keeps_old_behaviour(tmp_path, capsys):
    holiday_article_repo(tmp_path)
    f = FakeFetcher({RYT9_HOLIDAY: page('ryt9_59_1202'), SET59_0402: page('set59_1202_BGC')})
    rc, _ = s.run(str(tmp_path), '2026-11-28', '2026-12-08', 10, fetcher=f,
                  now=datetime(2026, 12, 8, 10, 30, tzinfo=s.BKK), holidays_path=str(tmp_path / 'missing.ts'))
    assert rc == 0
    assert '::warning title=SET holiday list unreadable::' in capsys.readouterr().out
    assert read(tmp_path, 'data', 'history', '2026-12-07', 'r59.json')['source'] == 'ryt9'  # nothing skipped
