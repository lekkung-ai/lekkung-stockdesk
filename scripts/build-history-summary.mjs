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
import fs from 'node:fs';
import path from 'node:path';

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

console.log(`history summary → data/generated (${dataDirs.length} data dates, ${publicDirs.length} public dates): ${sizes.join(' · ')}`);
