import type { ScanHistoryTicker } from '@/lib/scanHistory';

// "จากวันแรก": how far a stock has moved since the close of the day the CURRENT
// setup (ไม้) started. The start date comes from the same rule as the DAYS column
// (scripts/scan_setups.py split_setups -> setupStarts in *_history.json), and the
// price is the close on that day from the same file. The web never re-derives
// setups. Pure functions, no JSON import: the page passes in the history record
// it already bundles (so no extra data reaches the client).
//
// Used by /lekkung; sepa / kell / breakout / oneil can reuse it later (same
// ScanHistoryTicker shape, same setupStarts).

export interface FirstDay {
  date: string; // ISO date the current setup started
  price: number; // close on that day
}

type HistoryRec = Pick<ScanHistoryTicker, 'setupStarts' | 'closeByDate'>;

/**
 * Start date + close of the setup that is running now (the LAST setupStarts entry:
 * setups are ascending and a ticker shown today is always in its newest one).
 * null when there is no record, or the setup started before the history window
 * (no close stored for that date) - never falls back to the window's first hit.
 */
export function firstDayOfCurrentSetup(rec: HistoryRec | null | undefined): FirstDay | null {
  const starts = rec?.setupStarts;
  if (!rec || !starts || starts.length === 0) return null;
  const date = starts[starts.length - 1];
  const price = rec.closeByDate?.[date];
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;
  return { date, price };
}

/** (current / first − 1) × 100, null when either side is missing. */
export function pctFromFirstDay(current: number | null | undefined, first: FirstDay | null): number | null {
  if (first == null || current == null || !Number.isFinite(current)) return null;
  return (current / first.price - 1) * 100;
}

/**
 * The price a table row shows (same choice as LivePriceCell): live when the live
 * fetch finished and has this ticker, otherwise the scan's own close.
 */
export function displayedPrice(
  jsonPrice: number | null | undefined,
  livePrice: number | null | undefined,
  fetchDone: boolean,
): number | null {
  if (fetchDone && livePrice != null) return livePrice;
  return jsonPrice ?? null;
}

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** "2026-09-17" -> "17 ก.ย." */
export function shortThaiDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS_TH[Number(m[2]) - 1] ?? ''}`.trim();
}

/** Comparator for the column: rows without a % always go last, whichever way it sorts. */
export function compareFirstDayPct(a: number | null, b: number | null, dir: 'asc' | 'desc'): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return dir === 'asc' ? a - b : b - a;
}
