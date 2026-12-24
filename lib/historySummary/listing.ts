// data/generated/listing_status_inputs.json - universe_changes snapshot of every data/history date
// (folder order) + SET-source news of every public/data/history date (lib/listingStatusData.ts).
import path from 'path';
import { asObject, readJsonFile, type Json } from './shared';

export interface ListingSnapshotRow {
  dir: string;
  generated_at: string | null;
  delisted: unknown[] | null;
  new: unknown[] | null;
  renamed: unknown[] | null;
}

export interface ListingNewsRow {
  title?: unknown;
  source?: unknown;
  tickerHint?: unknown;
  ts?: unknown;
  pubDate?: unknown;
}

/** แถวข่าว [title, tickerHint|null, ts, pubDate, source?] → object · ไม่มี source = ค่าเริ่มต้นของไฟล์ (setNewsSource) */
export function parseSetNews(rows: unknown, defaultSource: unknown): ListingNewsRow[] {
  return (Array.isArray(rows) ? (rows as unknown[]) : [])
    .filter((r): r is unknown[] => Array.isArray(r))
    .map(([title, hint, ts, pubDate, source]) => ({ title, source: source ?? defaultSource, tickerHint: hint ?? undefined, ts, pubDate }));
}

let cache: { snapshots: ListingSnapshotRow[]; setNews: ListingNewsRow[] } | null = null;

export function readListingStatusInputs(): { snapshots: ListingSnapshotRow[]; setNews: ListingNewsRow[] } {
  if (cache) return cache;
  const o = asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'listing_status_inputs.json')));
  const arr = (v: unknown) => (Array.isArray(v) ? v : null);
  const snapshots: ListingSnapshotRow[] = [];
  for (const r of Array.isArray(o?.snapshots) ? (o.snapshots as unknown[]) : []) {
    const s = asObject(r) as Json | null;
    if (!s || typeof s.dir !== 'string') continue;
    snapshots.push({
      dir: s.dir,
      generated_at: typeof s.generated_at === 'string' ? s.generated_at : null,
      delisted: arr(s.delisted),
      new: arr(s.new),
      renamed: arr(s.renamed),
    });
  }
  const setNews = parseSetNews(o?.setNews, o?.setNewsSource);
  cache = { snapshots, setNews };
  return cache;
}
