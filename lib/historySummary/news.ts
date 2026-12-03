// data/generated/news_recent.json - public/data/history/<date>/news.json of the last 7 days (all
// sources) and the SET-disclosure items of the last 60 days (app/api/news/[ticker]).
import path from 'path';
import { arrayDays, asObject, bangkokDayKey, objectField, readJsonFile } from './shared';

let cache: { full: Record<string, unknown[]>; set: Record<string, unknown[]> } | null = null;

/** Archived items of the day `daysAgo` before `now` (Bangkok date), [] when none. `setOnly` = SET items only. */
export function archivedNewsDay<T>(daysAgo: number, now: number, setOnly = false): T[] {
  if (!cache) {
    const o = asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'news_recent.json')));
    cache = { full: arrayDays(objectField(o, 'full')), set: arrayDays(objectField(o, 'set')) };
  }
  return ((setOnly ? cache.set : cache.full)[bangkokDayKey(daysAgo, now)] ?? []) as T[];
}
