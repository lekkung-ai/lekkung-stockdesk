// data/generated/research_recent.json - public/data/history/<date>/research.json of the last 7 days
// (app/api/research/[ticker]).
import path from 'path';
import { arrayDays, asObject, bangkokDayKey, objectField, readJsonFile } from './shared';

let cache: Record<string, unknown[]> | null = null;

/** Archived items of the day `daysAgo` before `now` (Bangkok date), [] when none. */
export function archivedResearchDay<T>(daysAgo: number, now: number): T[] {
  if (!cache) {
    const o = asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'research_recent.json')));
    cache = arrayDays(objectField(o, 'days'));
  }
  return (cache[bangkokDayKey(daysAgo, now)] ?? []) as T[];
}
