// Which day /top-movers/r59 and /r246 open on: the newest data/history/<date>/<file> snapshot that
// holds at least one real filing (the pipeline writes a single "ไม่พบข้อมูล" row on days with none).
// Snapshots land after ~18:00 Bangkok, so before that today has no snapshot yet.
//
// Snapshots come from the build-time summary (lib/historySummary/sec.ts), never from
// data/history/ at request time - that traced the whole folder into the function.
import { isSetTradingDay } from './setHolidays';

export interface SecLatestDay {
  /** newest snapshot date (YYYY-MM-DD) with real rows, null if none in the last `maxDays` snapshots */
  latest: string | null;
  /** today's snapshot exists (with or without rows) */
  todaySnapshot: boolean;
  /** newest snapshot date the pipeline fetched successfully, with or without filings (a day with no
   *  file = SEC fetch failed - scripts/save_sec_reports.py writes rows [] + fetched_ok on quiet days) */
  latestFetch: string | null;
}

interface SnapshotFile {
  rows?: Record<string, string>[];
}

/** data/history date folders + the parsed snapshot of one file per date (missing/corrupt = absent) */
export interface SecSnapshotSet {
  dirs: string[];
  days: Record<string, unknown>;
}

/** true if the snapshot has at least one row whose `emptyCol` isn't the "ไม่พบข้อมูล" placeholder. */
export function hasRealRows(snap: SnapshotFile | null | undefined, emptyCol: string): boolean {
  return Array.isArray(snap?.rows) && snap.rows.some(r => r && r[emptyCol] !== 'ไม่พบข้อมูล');
}

/** Scan dated folders newest → oldest (today and earlier only), stop at the first one with real rows. */
export function findLatestSecDay(
  snaps: SecSnapshotSet,
  emptyCol: string,
  todayISO: string,
  maxDays = 60,
): SecLatestDay {
  const dates = snaps.dirs
    .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayISO)
    .sort()
    .reverse()
    .slice(0, maxDays);
  const readSnap = (d: string): SnapshotFile | null => {
    const v = Object.prototype.hasOwnProperty.call(snaps.days, d) ? snaps.days[d] : null;
    return v == null ? null : (v as SnapshotFile);
  };
  const todaySnapshot = dates[0] === todayISO && readSnap(todayISO) != null;
  const latestFetch = dates.find(d => Array.isArray(readSnap(d)?.rows)) ?? null;
  for (const d of dates) {
    if (hasRealRows(readSnap(d), emptyCol)) return { latest: d, todaySnapshot, latestFetch };
  }
  return { latest: null, todaySnapshot, latestFetch };
}

/** Over this many SET trading days without a new filing → the page shows a warning bar
 *  (same threshold as data_engine health_check H15). */
export const SEC_STALE_TRADING_DAYS = 3;

function nextDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** SET trading days in (fromISO, toISO] - 0 when fromISO >= toISO */
export function tradingDaysAfter(fromISO: string, toISO: string): number {
  let n = 0;
  for (let d = nextDay(fromISO), i = 0; d <= toISO && i < 400; d = nextDay(d), i++) if (isSetTradingDay(d)) n++;
  return n;
}

function nextTradingDay(iso: string): string {
  let d = nextDay(iso);
  for (let i = 0; i < 20 && !isSetTradingDay(d); i++) d = nextDay(d);
  return d;
}

export interface SecFreshness {
  /** trading days after `latest` up to the day whose snapshot should already exist; null = no latest */
  staleTradingDays: number | null;
  stale: boolean;
  /** first trading day without a successful fetch (only when the fetches themselves stopped) */
  fetchFailingSince: string | null;
}

/** dueISO = newest day whose snapshot should exist by now (lib/staleScan expectedScanDate) */
export function secFreshness(r: Pick<SecLatestDay, 'latest' | 'latestFetch'>, dueISO: string): SecFreshness {
  const staleTradingDays = r.latest ? tradingDaysAfter(r.latest, dueISO) : null;
  const stale = staleTradingDays === null || staleTradingDays > SEC_STALE_TRADING_DAYS;
  const fetchGap = r.latestFetch ? tradingDaysAfter(r.latestFetch, dueISO) : null;
  const fetchFailingSince = stale && r.latestFetch && fetchGap !== null && fetchGap > 0 ? nextTradingDay(r.latestFetch) : null;
  return { staleTradingDays, stale, fetchFailingSince };
}
