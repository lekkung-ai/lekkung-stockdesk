#!/usr/bin/env node
// Build small summary files from data/history/ and public/data/history/ into data/generated/
// (gitignored), so no server function reads the history folders at request time.
//
// Why: a request-time read like path.join(cwd, 'data', 'history', date, file) makes Turbopack
// trace the WHOLE folder into the function. On 2026-12-01 that put /stock/[ticker] at 250.96 MB
// (Vercel limit 250 MB) and every deploy failed. outputFileTracingExcludes with '!(…)' never
// matched under Turbopack, so excludes could not save it.
//
// Runs as `prebuild` / `predev` (npm runs it before `next build` / `next dev`, also on Vercel).
// Every reader (lib/historySummary/) treats a missing or malformed file as "no history", so a
// build without this script still succeeds - it just shows no archived rows.
//
// Output (one file per reader, so each function traces only its own file):
//   listing_status_inputs.json  universe_changes snapshot of every date + SET news of every date
//                               (lib/listingStatusData.ts: /stock/[ticker], /api/listing-status)
//   news_recent.json            news.json of the last NEWS_DAYS days (all sources) and SET-source
//                               items of the last SET_NEWS_DAYS days (/api/news/[ticker])
//   research_recent.json        research.json of the last RESEARCH_DAYS days (/api/research/[ticker])
//   sec_r59.json, sec_r246.json every dated snapshot + the list of date folders (/api/sec/r59, r246)
//   history_index.json          copy of data/history/index.json (/api/history)
//   sepa_tickers.json           SEPA tickers of every dated snapshot (lib/newSepaTickers.ts, home page)
//   scan_hits.json              days + close of every VCP / RS-7 / PPBP hit (lib/historySummary/scanHits.ts, /scanner + /scan-desk)
//   stock_strategy_inputs.json  per-ticker rows of 8 scan files (lib/stockStrategyPlanData.ts, /stock/[ticker])
// + public/generated/rs-line/<TICKER>.json (gitignored · static asset, not in any function)
//   แยก data/scans/rs_line.json (data_engine build_rs_line.py · format 2 จำนวนเต็ม × 10^-e หรือแบบเดิม) ทีละหุ้น (scripts/rs-line-split.mjs) → components/RsLineChart โหลดเฉพาะตัวที่เปิด
//   ไม่มีไฟล์ / อ่านไม่ได้ → ไม่มีไฟล์ต่อหุ้น → กราฟแสดง "ยังไม่มีข้อมูล RS line" · ทบทวนตอน refactor: RS line
//   rs_line_tickers.json   รายชื่อหุ้นที่มีไฟล์ข้างบน (lib/rsLineManifest.ts, /stock/[ticker] → กราฟไม่ขอไฟล์ที่ไม่มี)
import fs from 'node:fs';
import path from 'node:path';
import { splitRsLine } from './rs-line-split.mjs';

const ROOT = process.cwd();
const DATA_HISTORY = path.join(ROOT, 'data', 'history');
const PUBLIC_HISTORY = path.join(ROOT, 'public', 'data', 'history');
const OUT = path.join(ROOT, 'data', 'generated');

// Must cover the request-time windows in the routes (news 7 / SET 60 / research 7 days back from
// "now"). Requests always happen after the build, so dates >= build day - N cover them; +1 day margin.
const NEWS_DAYS = 7 + 1;
const SET_NEWS_DAYS = 60 + 1;
const RESEARCH_DAYS = 7 + 1;
const SET_SOURCE = 'SET (ตลาดหลักทรัพย์)';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return undefined; // missing or corrupt - callers treat both as "no file"
  }
}

function dateDirs(dir) {
  try {
    return fs.readdirSync(dir).filter(d => DATE_RE.test(d)).sort();
  } catch {
    return [];
  }
}

function bangkokDate(ms) {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}

const now = Date.now();
const cutoff = days => bangkokDate(now - days * 86400000);
const dataDirs = dateDirs(DATA_HISTORY);
const publicDirs = dateDirs(PUBLIC_HISTORY);
const generatedAt = new Date(now).toISOString();
const sizes = [];

function write(name, value) {
  const body = JSON.stringify(value);
  fs.writeFileSync(path.join(OUT, name), body);
  sizes.push(`${name} ${(body.length / 1048576).toFixed(2)} MB`);
}

fs.mkdirSync(OUT, { recursive: true });

// ── listing status: same fields lib/listingStatusData.ts used to read ──
{
  const snapshots = [];
  for (const d of dataDirs) {
    const r = readJson(path.join(DATA_HISTORY, d, 'universe_changes.json'));
    if (!r || typeof r !== 'object') continue;
    snapshots.push({
      dir: d,
      generated_at: typeof r.generated_at === 'string' ? r.generated_at : null,
      delisted: Array.isArray(r.delisted) ? r.delisted : null,
      new: Array.isArray(r.new) ? r.new : null,
      renamed: Array.isArray(r.renamed) ? r.renamed : null,
    });
  }
  const setNews = [];
  for (const d of publicDirs) {
    const raw = readJson(path.join(PUBLIC_HISTORY, d, 'news.json'));
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    for (const it of rows) {
      if (it && String(it.source ?? '').startsWith('SET')) {
        setNews.push({ title: it.title, source: it.source, tickerHint: it.tickerHint, ts: it.ts, pubDate: it.pubDate });
      }
    }
  }
  write('listing_status_inputs.json', { generated_at: generatedAt, snapshots, setNews });
}

// ── news: full days for the 7-day window, SET-only days for the 60-day window ──
{
  const full = {};
  const set = {};
  const fullFrom = cutoff(NEWS_DAYS);
  const setFrom = cutoff(SET_NEWS_DAYS);
  for (const d of publicDirs) {
    if (d < setFrom) continue;
    const raw = readJson(path.join(PUBLIC_HISTORY, d, 'news.json'));
    if (!Array.isArray(raw)) continue;
    if (d >= fullFrom) full[d] = raw;
    set[d] = raw.filter(it => it && it.source === SET_SOURCE);
  }
  write('news_recent.json', { generated_at: generatedAt, full, set });
}

// ── research ──
{
  const days = {};
  const from = cutoff(RESEARCH_DAYS);
  for (const d of publicDirs) {
    if (d < from) continue;
    const raw = readJson(path.join(PUBLIC_HISTORY, d, 'research.json'));
    if (Array.isArray(raw)) days[d] = raw;
  }
  write('research_recent.json', { generated_at: generatedAt, days });
}

// ── SEC r59 / r246: every snapshot (a request can ask for any date range) ──
for (const fname of ['r59.json', 'r246.json']) {
  const days = {};
  for (const d of dataDirs) {
    const raw = readJson(path.join(DATA_HISTORY, d, fname));
    if (raw !== undefined && raw !== null) days[d] = raw;
  }
  write(`sec_${fname}`, { generated_at: generatedAt, dirs: dataDirs, days });
}

// ── history index ──
{
  const idx = readJson(path.join(DATA_HISTORY, 'index.json'));
  write('history_index.json', Array.isArray(idx) ? idx : []);
}

// ── SEPA tickers per snapshot (home page NEW badge) ──
{
  const days = {};
  for (const d of dataDirs) {
    const raw = readJson(path.join(DATA_HISTORY, d, 'sepa.json'));
    if (!Array.isArray(raw)) continue;
    days[d] = raw
      .map(r => (r && typeof r === 'object' ? r.Ticker : null))
      .filter(t => typeof t === 'string' && t !== '');
  }
  write('sepa_tickers.json', { generated_at: generatedAt, days });
}

// ── วันที่ติด VCP / RS-7 / PPBP ต่อหุ้น (สแกนที่ไม่มี *_history.json) — เก็บวันดิบอย่างเดียว แบ่งรอบที่ lib/firstSeen (splitSetups) ──
// { scans: { vcp: { dates: [...], hits: { <ticker>: [[ลำดับวันใน dates, ราคาปิดในไฟล์สแกน], ...] } }, rs7, ppbp } }
{
  // สูตรฐาน VCP เปลี่ยน 2026-12-11 (F1') · ก่อนหน้านั้นเทียบกันไม่ได้
  const VCP_FROM = '2026-12-11';
  const price = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const list = raw => (Array.isArray(raw) ? raw.filter(r => r && typeof r === 'object') : null);
  // เงื่อนไข VCP = isVcpRow ใน lib/strategyPage.ts (มีเทสต์เทียบกัน)
  const readers = {
    vcp: ['sepa.json', raw => list(raw)?.filter(r => typeof r.VCP_T === 'number' && r.VCP_T >= 2 && r.VCP_Contracting === true).map(r => [r.Ticker, price(r.Price)])],
    ppbp: ['ppbp.json', raw => list(raw)?.map(r => [r.Ticker, price(r.Price)])],
    rs7: ['rs7_hits.json', raw => {
      if (!Array.isArray(raw?.fields) || !Array.isArray(raw.rows)) return null;
      const t = raw.fields.indexOf('ticker'), c = raw.fields.indexOf('close');
      return t < 0 ? null : raw.rows.filter(Array.isArray).map(r => [r[t], price(r[c])]);
    }],
  };
  const scans = {};
  for (const [id, [file, read]] of Object.entries(readers)) {
    const dates = [], hits = {};
    for (const d of dataDirs) {
      if (id === 'vcp' && d < VCP_FROM) continue;
      const day = read(readJson(path.join(DATA_HISTORY, d, file)));
      if (!day) continue; // ไม่มีไฟล์ = สแกนไม่ได้รัน ไม่ใช่ "หลุด" ([] = รันแล้วไม่มีหุ้น ยังนับเป็นวัน)
      dates.push(d);
      for (const [t, p] of day) if (typeof t === 'string' && t) (hits[t] ??= []).push([dates.length - 1, p]);
    }
    if (dates.length) scans[id] = { dates, hits };
  }
  write('scan_hits.json', { generated_at: generatedAt, scans });
}

// ── /stock "แผนตามกลยุทธ์": แถวของแต่ละหุ้นจากไฟล์สแกน 8 ไฟล์ (เลือกฟิลด์อย่างเดียว ไม่มีกฎ) ──
// lib/stockStrategyPlanData.ts อ่านแค่ tickers[ticker] แล้วส่งเข้า lib/quantScannerInputs + lib/quantScanner
// (กฎชุดเดียวกับ /scanner) · ทำให้ function /stock ไม่ต้อง trace ไฟล์สแกนเต็ม ๆ เพิ่ม
{
  const SCANS = path.join(ROOT, 'data', 'scans');
  const rows = x => (Array.isArray(x) ? x : x && Array.isArray(x.data) ? x.data : []).filter(r => r && typeof r === 'object');
  const pick = (r, keys) => Object.fromEntries(keys.filter(k => k in r).map(k => [k, r[k]]));
  const byTicker = (x, key, keys) => {
    const m = new Map();
    for (const r of rows(x)) if (typeof r[key] === 'string') m.set(r[key], pick(r, keys));
    return m;
  };
  const scan = name => readJson(path.join(SCANS, `${name}.json`));
  const combined = byTicker(scan('combined'), 'ticker', ['ticker', 'price', 'stage', 'rs_score', 'Is_Fund']);
  const marketStage = byTicker(scan('market_stage'), 'Ticker', ['Ticker', 'ADTV(MB)', 'Stage_Confirmed']); // Stage_Confirmed → Stage ที่ /stock กรอง / แสดง (แบบ D)
  const sepa = byTicker(scan('sepa'), 'Ticker', [
    'Ticker', 'VCP_Pivot', 'VCP_ToPivot', 'VCP_T', 'VCP_Contracting', 'VCP_Stop', 'RS_Rating', '%_From_High',
    // ช่องฐาน VCP ใต้แถว SEPA ในหน้า /stock
    'VCP_Footprint', 'VCP_Weeks', 'VCP_MaxDepth', 'VCP_FinalDepth', 'VCP_VolRatio',
  ]);
  const kell = byTicker(scan('oliver_kell'), 'Ticker', ['Ticker', 'Signal', 'EMA10', 'Dist_EMA10_%']);
  const rs7Raw = scan('rs7');
  const rs7 = byTicker(rs7Raw && Array.isArray(rs7Raw.stocks) ? rs7Raw.stocks : [], 'ticker', ['ticker', 'patterns', 'pivot', 'to_pivot']);
  const breakout = byTicker(scan('breakout'), 'Ticker', ['Ticker', 'Box_High(Break)', 'To_Break', 'Box_Width']);
  const lekkung = byTicker(scan('lekkung'), 'Ticker', ['Ticker']);
  const ppbp = byTicker(scan('ppbp'), 'Ticker', ['Ticker']);
  const tickers = {};
  for (const [t, c] of combined) {
    const one = (m, k) => (m.has(t) ? { [k]: m.get(t) } : {});
    tickers[t] = {
      combined: c, ...one(marketStage, 'marketStage'), ...one(sepa, 'sepa'), ...one(kell, 'kell'),
      ...one(rs7, 'rs7'), ...one(breakout, 'breakout'), ...one(lekkung, 'lekkung'), ...one(ppbp, 'ppbp'),
    };
  }
  const gen = scan('generated_at');
  write('stock_strategy_inputs.json', {
    generated_at: generatedAt,
    scan_generated_at: gen && typeof gen === 'object' && typeof gen.sepa === 'string' ? gen.sepa : null,
    tickers,
  });
}

// ── RS line ต่อหุ้น (public/generated/rs-line/<T>.json) ───────────────────────────────────────
{
  const dir = path.join(ROOT, 'public', 'generated', 'rs-line');
  fs.rmSync(dir, { recursive: true, force: true });
  const files = splitRsLine(readJson(path.join(ROOT, 'data', 'scans', 'rs_line.json')));
  if (files.size) fs.mkdirSync(dir, { recursive: true });
  for (const [t, body] of files) fs.writeFileSync(path.join(dir, `${t}.json`), JSON.stringify(body));
  const n = files.size;
  sizes.push(`rs-line ${n} files`);
  // รายชื่อหุ้นที่มีไฟล์ (lib/rsLineManifest.ts → หน้า /stock ไม่ยิงขอไฟล์ของหุ้นที่ไม่มี) · เขียนทุกครั้งที่สคริปต์รัน (ว่าง = ไม่มีไฟล์ใดเลย)
  write('rs_line_tickers.json', { tickers: [...files.keys()].sort() });
}

console.log(`history summary → data/generated (${dataDirs.length} data dates, ${publicDirs.length} public dates): ${sizes.join(' · ')}`);
