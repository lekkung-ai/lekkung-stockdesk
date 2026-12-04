import type { NextRequest } from 'next/server';
import {
  enumerateDaysISO,
  isoToBELabel,
  thaiDateToISO,
  businessDaysBetween,
  todayISOBangkok,
} from '@/lib/secScrape';
import { findLatestSecDay, secDueDate, secFreshness } from '@/lib/secLatest';
import { readSecSnapshots } from '@/lib/historySummary/sec';
import { dedupeSecRows } from '@/lib/secRows';

export const maxDuration = 60;

const TX_COL = 'วันที่ได้มา/จำหน่าย'; // transaction date - the only date column SEC's own table exposes
const PUBLISH_COL = 'วันที่เผยแพร่'; // disclosure date - the field we actually filter by (rblDateType=2), reconstructed per-day since SEC never returns it as a column

interface StaticDayPayload {
  headers?: string[];
  rows?: Record<string, string>[];
  date?: string;
  dateBasis?: string;
}

// Dated snapshot (data/history/<date>/r246.json) from the build-time summary
// data/generated/sec_r246.json - never data/history/ itself at request time (that traced the whole
// ~250 MB folder into this function).
function readStaticDay(date: string): StaticDayPayload | null {
  const d = readSecSnapshots('r246').days[date] as StaticDayPayload | undefined;
  return d && Array.isArray(d.rows) ? d : null;
}

function daysAgoISO(days: number): string {
  const d = new Date(Date.now() + 7 * 60 * 60 * 1000);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// 59-2 / 246-2 may be at most 5 min behind: 30 s browser + 60 s fresh + 180 s stale-while-revalidate.
const CACHE_OK = 'public, max-age=30, s-maxage=60, stale-while-revalidate=180';

// Rows for [fromISO, toISO] from the dated snapshots only (build-time summary of data/history). market.sec.or.th
// answers 403 since 2026-11-11, so a day without a snapshot is simply not there yet / no source - no live scrape.
// Shared by the ?date= / ?from= path and by ?latest=1&include=day.
async function buildPayload(fromISO: string, toISO: string) {
  const { days, truncated } = enumerateDaysISO(fromISO, toISO);
  const allRows: Record<string, string>[] = [];

  for (const dayISO of days) {
    const staticDay = readStaticDay(dayISO);
    if (!staticDay) continue;
    const dayRows: Record<string, string>[] = staticDay.rows ?? [];

    const beLabel = isoToBELabel(dayISO);
    for (const rawRow of dayRows) {
      if (rawRow['หลักทรัพย์'] === 'ไม่พบข้อมูล') continue;
      const row = { ...rawRow };
      const txISO = thaiDateToISO(row[TX_COL]);
      row[PUBLISH_COL] = beLabel;
      row['__publishISO'] = dayISO;
      row['__txISO'] = txISO ?? '';
      row['__retroactive'] = txISO && businessDaysBetween(txISO, dayISO) > 2 ? '1' : '';
      allRows.push(row);
    }
  }

  // Dedupe: ticker (or company name when unmatched) + filer + transaction date + % change + % after + ordinal
  // (lib/secRows) - the SEC report number the old key used is not in the SET summaries.
  const rows = dedupeSecRows(allRows, r => [r['หลักทรัพย์'] || r['ชื่อบริษัท'], r['ชื่อผู้ได้มา/จำหน่าย'], r[TX_COL], r['%ได้มา/จำหน่าย'], r['% หลังได้มา/จำหน่าย']])
    .sort((a, b) => b['__publishISO'].localeCompare(a['__publishISO']));

  const headers = rows.length > 0
    ? Object.keys(rows[0]).filter(h => !h.startsWith('__'))
    : ['หลักทรัพย์', 'ชื่อผู้ได้มา/จำหน่าย', 'วิธีการ', PUBLISH_COL, TX_COL];

  const fetchDate = new Date().toISOString().slice(0, 10);
  return {
    headers,
    rows,
    fetchDate,
    dateBasis: PUBLISH_COL,
    from: fromISO,
    to: toISO,
    truncated,
  };
}

export async function GET(req: NextRequest) {
  // ?latest=1 → the day the page should open on: newest snapshot with real filings (+ today, and whether
  // today's snapshot exists yet - day D lands the next trading-day morning). Snapshot-only.
  // &include=day also returns that day's rows as `day` (the body ?date=<latest> would give), so the
  // page opens on one request instead of two. No snapshot-with-filings → no `day`; the page then
  // falls back to its normal ?date= request for today.
  if (req.nextUrl.searchParams.get('latest') === '1') {
    const today = todayISOBangkok();
    const r = findLatestSecDay(readSecSnapshots('r246'), 'หลักทรัพย์', today);
    let day: Awaited<ReturnType<typeof buildPayload>> | null = null;
    if (r.latest && req.nextUrl.searchParams.get('include') === 'day') {
      try { day = await buildPayload(r.latest, r.latest); } catch { day = null; }
    }
    // freshness: "ข้อมูลล่าสุด …" + warning bar when no new filing for > 3 trading days
    return Response.json({ ...r, ...secFreshness(r, secDueDate(Date.now())), today, ...(day ? { day } : {}) }, { headers: { 'Cache-Control': CACHE_OK } });
  }
  const fromParam = req.nextUrl.searchParams.get('from');
  const toParam = req.nextUrl.searchParams.get('to');
  const dateParam = req.nextUrl.searchParams.get('date');
  const toISO = dateParam || toParam || todayISOBangkok();
  const fromISO = dateParam || fromParam || daysAgoISO(6); // default: last 7 days (inclusive) by publish date

  try {
    const payload = await buildPayload(fromISO, toISO);
    // a day whose live scrape failed (partial) is not cached
    return Response.json(payload, { headers: { 'Cache-Control': 'partial' in payload ? 'no-store' : CACHE_OK } });
  } catch {
    return Response.json({ headers: [], rows: [], error: 'fetch_failed' }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
