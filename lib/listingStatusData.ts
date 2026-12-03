// ตัวโหลดข้อมูลสถานะการจดทะเบียน (server เท่านั้น)
// ประวัติ universe_changes + ข่าว SET ทุกวัน อ่านจากไฟล์สรุป data/generated/listing_status_inputs.json
// (scripts/build-history-summary.mjs สร้างตอน prebuild) — ห้ามอ่าน data/history/ ตรง ๆ ตอน request:
// Turbopack จะลากทั้งโฟลเดอร์ (~250 MB) เข้า function แล้ว Vercel deploy ล้ม (2026-12-01)
import fs from 'fs';
import path from 'path';
import rawSectorMap from '@/data/scans/sector_map.json';
import rawCombined from '@/data/scans/combined.json';
import rawManual from '@/data/manual_listing_changes.json';
import { TRADINGVIEW_HEADERS } from '@/lib/tradingview';
import { readListingStatusInputs } from '@/lib/historySummary/listing';
import {
  buildListingIndex,
  getListingStatus,
  inactiveStatuses,
  tradingOnLatestSession,
  type ListingIndex,
  type ListingStatus,
  type ManualListingChanges,
  type NewsItemLike,
  type UniverseSnapshot,
} from '@/lib/listingStatus';

const LATEST_SNAPSHOT = path.join(process.cwd(), 'data', 'scans', 'universe_changes.json');

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

function loadSnapshots(): UniverseSnapshot[] {
  const out: UniverseSnapshot[] = [];
  const push = (generatedAt: unknown, fallbackDate: string | null, delisted: unknown, added: unknown, renamed: unknown) => {
    const gen = typeof generatedAt === 'string' ? generatedAt.slice(0, 10) : null;
    const date = gen ?? fallbackDate;
    if (!date) return;
    out.push({
      date,
      delisted: Array.isArray(delisted) ? delisted : null,
      new: Array.isArray(added) ? added : null,
      renamed: Array.isArray(renamed) ? renamed : null,
    });
  };
  // ทุกวันใน data/history/<date>/universe_changes.json (เรียงตามโฟลเดอร์) แล้วตามด้วยไฟล์ล่าสุดใน data/scans
  for (const s of readListingStatusInputs().snapshots) push(s.generated_at, s.dir, s.delisted, s.new, s.renamed);
  const latest = readJson(LATEST_SNAPSHOT);
  if (latest && typeof latest === 'object') {
    const r = latest as Record<string, unknown>;
    push(r.generated_at, null, r.delisted, r.new, r.renamed);
  }
  return out;
}

function loadNews(): NewsItemLike[] {
  // ข่าวที่ source ขึ้นต้นด้วย SET ของทุกวันใน public/data/history/<date>/news.json (ตัดเหลือ 5 ฟิลด์แล้ว)
  return readListingStatusInputs().setNews.map(it => ({
    title: it.title,
    source: it.source,
    tickerHint: it.tickerHint,
    ts: it.ts,
    pubDate: it.pubDate,
  })) as NewsItemLike[];
}

function listedTickers(): string[] {
  const sm = (rawSectorMap as { ticker_to_sector?: Record<string, unknown> }).ticker_to_sector ?? {};
  const c = rawCombined as unknown as { ticker?: string }[] | { data?: { ticker?: string }[] };
  const rows = Array.isArray(c) ? c : c.data ?? [];
  return [...Object.keys(sm), ...rows.map(r => r?.ticker).filter((t): t is string => !!t)];
}

// ไฟล์เปลี่ยนเฉพาะตอน deploy → สร้าง index ครั้งเดียวต่อ instance
let cached: ListingIndex | null = null;

export function loadListingIndex(): ListingIndex {
  if (!cached) {
    cached = buildListingIndex({
      snapshots: loadSnapshots(),
      news: loadNews(),
      manual: rawManual as ManualListingChanges,
      listed: listedTickers(),
    });
  }
  return cached;
}

export function listingStatusFor(ticker: string): ListingStatus {
  return getListingStatus(ticker, loadListingIndex());
}

export function allInactiveStatuses(): Record<string, ListingStatus> {
  return inactiveStatuses(loadListingIndex());
}

// ── ยังเปิดซื้อขายชั่วคราวไหม (TradingView) — ใช้แค่เติม stillTrading ให้หุ้นที่ delisted แล้ว ไม่ใช้ตัดสินสถานะ ──
const TV_REFERENCE = 'PTT'; // หุ้นอ้างอิงที่ซื้อขายปกติ → บอกว่าวันทำการล่าสุดคือวันไหน

async function stillTrading(tickers: string[]): Promise<Set<string>> {
  if (tickers.length === 0) return new Set();
  try {
    const names = [...new Set([...tickers, TV_REFERENCE])];
    const res = await fetch('https://scanner.tradingview.com/thailand/scan', {
      method: 'POST',
      headers: TRADINGVIEW_HEADERS,
      body: JSON.stringify({
        filter: [{ left: 'name', operation: 'in_range', right: names }],
        markets: ['thailand'],
        columns: ['name', 'volume', 'time'],
        range: [0, names.length],
      }),
      // Data Cache, not no-store: a no-store fetch would opt /stock/[ticker] out of static
      // regeneration for every delisted ticker. 5 min matches that page's revalidate.
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return new Set();
    const json = await res.json();
    const rows: { d?: unknown[] }[] = Array.isArray(json?.data) ? json.data : [];
    const live = tradingOnLatestSession(rows.map(r => ({
      name: typeof r.d?.[0] === 'string' ? r.d[0] : null,
      volume: typeof r.d?.[1] === 'number' ? r.d[1] : null,
      time: typeof r.d?.[2] === 'number' ? r.d[2] : null,
    })));
    live.delete(TV_REFERENCE);
    return live;
  } catch {
    return new Set();
  }
}

async function withTrading(statuses: ListingStatus[], tickers: string[]): Promise<ListingStatus[]> {
  const delisted = tickers.filter((_, i) => statuses[i].status === 'delisted');
  const live = await stillTrading(delisted);
  return statuses.map((s, i) => (s.status === 'delisted' && live.has(tickers[i]) ? { ...s, stillTrading: true } : s));
}

/** สถานะ + stillTrading (ถามราคาเฉพาะหุ้นที่ delisted) */
export async function listingStatusWithTrading(ticker: string): Promise<ListingStatus> {
  const t = ticker.trim().toUpperCase();
  const [s] = await withTrading([listingStatusFor(t)], [t]);
  return s;
}

export async function allInactiveStatusesWithTrading(): Promise<Record<string, ListingStatus>> {
  const all = allInactiveStatuses();
  const tickers = Object.keys(all);
  const withLive = await withTrading(tickers.map(t => all[t]), tickers);
  return Object.fromEntries(tickers.map((t, i) => [t, withLive[i]]));
}
