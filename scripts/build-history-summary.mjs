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
//   stock_strategy_inputs.json  per-ticker rows of the scan files + formula lists (lib/stockStrategyPlanData.ts, /stock/[ticker])
//   setup_adtv.json             liquidity on the first scan day of every closed Report Card setup (lib/historySummary/setupAdtv.ts, /report-card)
// + public/generated/rs-line/<TICKER>.json (gitignored · static asset, not in any function)
//   แยก data/scans/rs_line.json (data_engine build_rs_line.py · format 2 จำนวนเต็ม × 10^-e หรือแบบเดิม) ทีละหุ้น (scripts/rs-line-split.mjs) → components/RsLineChart โหลดเฉพาะตัวที่เปิด
//   ไม่มีไฟล์ / อ่านไม่ได้ → ไม่มีไฟล์ต่อหุ้น → กราฟแสดง "ยังไม่มีข้อมูล RS line" · ทบทวนตอน refactor: RS line
// + public/generated/timeline/<TICKER>.json (gitignored · static asset) ไทม์ไลน์รายหุ้นจากข้อมูลที่เก็บไว้แล้ว (scripts/stock-timeline.mjs → components/StockTimeline)
//   timeline_tickers.json  รายชื่อหุ้นที่มีไฟล์ไทม์ไลน์ (lib/timelineManifest.ts, /stock/[ticker])
//   rs_line_tickers.json   รายชื่อหุ้นที่มีไฟล์ข้างบน (lib/rsLineManifest.ts, /stock/[ticker] → กราฟไม่ขอไฟล์ที่ไม่มี)
import fs from 'node:fs';
import path from 'node:path';
import { buildStockInputs } from './stock-strategy-inputs.mjs';
import { splitRsLine } from './rs-line-split.mjs';
import { setupAdtv } from './setup-adtv.mjs';
import { buildTimelines } from './stock-timeline.mjs';
import { buildNewsIndex } from './news-index.mjs';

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
        // แถวแบบ array (ไม่เขียนชื่อฟิลด์ + source เดิมซ้ำ ~19,000 แถว) · อ่านกลับที่ lib/historySummary/listing.ts
        const row = [it.title, it.tickerHint ?? null, it.ts, it.pubDate];
        if (it.source !== SET_SOURCE) row.push(it.source);
        setNews.push(row);
      }
    }
  }
  write('listing_status_inputs.json', { generated_at: generatedAt, snapshots, setNewsSource: SET_SOURCE, setNews });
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

// ── /stock "แผนตามกลยุทธ์": แถวของแต่ละหุ้นจากไฟล์สแกน (scripts/stock-strategy-inputs.mjs) ──
// lib/stockStrategyPlanData.ts อ่านแค่ tickers[ticker] แล้วใช้กฎชุดเดียวกับ /scanner · function /stock ไม่ต้อง trace ไฟล์สแกนเต็ม ๆ
write('stock_strategy_inputs.json', {
  generated_at: generatedAt,
  ...buildStockInputs(name => readJson(path.join(ROOT, 'data', 'scans', `${name}.json`))),
});

// ── Report Card: สภาพคล่องของแต่ละไม้ ณ วันแรกที่ติดสแกน (scripts/setup-adtv.mjs) ──
{
  const days = [];
  for (const d of dataDirs) {
    const raw = readJson(path.join(DATA_HISTORY, d, 'market_stage.json'));
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : null;
    if (rows) days.push([d, new Map(rows.filter(r => r && typeof r['ADTV(MB)'] === 'number').map(r => [r.Ticker, r['ADTV(MB)']]))]);
  }
  write('setup_adtv.json', { generated_at: generatedAt, scans: setupAdtv(readJson(path.join(ROOT, 'data', 'scans', 'report_card.json')), days) });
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

// ── ไทม์ไลน์ต่อหุ้น (public/generated/timeline/<T>.json) ─────────────────────────────────────
{
  const dir = path.join(ROOT, 'public', 'generated', 'timeline');
  fs.rmSync(dir, { recursive: true, force: true });
  let files = new Map();
  try {
    files = buildTimelines({
      dataDirs, publicDirs,
      read: (d, f) => readJson(path.join(DATA_HISTORY, d, f)),
      readPublic: (d, f) => readJson(path.join(PUBLIC_HISTORY, d, f)),
      transitions: readJson(path.join(ROOT, 'data', 'scans', 'market_stage_transitions.json')),
      capital: readJson(path.join(ROOT, 'public', 'data', 'capital_events.json')),
      earnings: readJson(path.join(ROOT, 'public', 'data', 'earnings', 'earnings_feed.json')),
    });
  } catch (e) {
    console.warn(`timeline: ข้าม (${e.message})`); // ส่วนเสริม — พังแล้วส่วนไทม์ไลน์หายไปเฉย ๆ ไม่ทำให้ build ล้ม
  }
  if (files.size) fs.mkdirSync(dir, { recursive: true });
  for (const [t, body] of files) fs.writeFileSync(path.join(dir, `${t}.json`), JSON.stringify(body));
  sizes.push(`timeline ${files.size} files`);
  write('timeline_tickers.json', { tickers: [...files.keys()].sort() });
}

// ── คลังหัวข้อข่าวสำหรับค้นย้อนหลัง (public/generated/news-index/<YYYY-MM>.json) ──
{
  const dir = path.join(ROOT, 'public', 'generated', 'news-index');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const months = buildNewsIndex(publicDirs.map(d => [d, readJson(path.join(PUBLIC_HISTORY, d, 'news.json'))]));
  for (const [m, body] of months) fs.writeFileSync(path.join(dir, `${m}.json`), JSON.stringify(body));
  // ก่อน เม.ย. 2026 เก็บไว้เดือนละไม่กี่ข่าว → ไม่แสดงเป็นเดือนที่ค้นได้
  const list = [...months].filter(([m]) => m >= '2026-04').map(([m]) => m).sort().reverse();
  fs.writeFileSync(path.join(dir, 'months.json'), JSON.stringify({ months: list }));
  sizes.push(`news-index ${months.size} months`);
}

console.log(`history summary → data/generated (${dataDirs.length} data dates, ${publicDirs.length} public dates): ${sizes.join(' · ')}`);
