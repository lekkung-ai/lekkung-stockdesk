// Shared helpers for the data/generated/*.json readers in this folder (server only).
//
// Summaries of data/history/ and public/data/history/, built by scripts/build-history-summary.mjs
// (run by `npm run build` / `npm run dev`). No server code may read the history folders at request
// time: a dynamic path.join(cwd, 'data', 'history', date, file) makes Turbopack trace the whole
// folder (~250 MB) into the function, and Vercel rejects functions over 250 MB (every deploy failed
// from 2026-12-01).
//
// One module per summary file, each naming its file as a literal path.join(process.cwd(), ...):
// Turbopack traces that expression, so a function carries only the summary it imports. Never build
// the path from a shared directory constant here - that traces the whole data/generated folder.
//
// Every reader checks each field and falls back to "no history" when the file is missing or
// malformed (e.g. `next build` run without the summary step), never throws.
import fs from 'fs';

export type Json = Record<string, unknown>;

export function readJsonFile(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return undefined;
  }
}

export function asObject(v: unknown): Json | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null;
}

export function objectField(o: Json | null, key: string): Json {
  return asObject(o?.[key]) ?? {};
}

/** keep only the entries whose value is an array */
export function arrayDays(o: Json): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  for (const [d, v] of Object.entries(o)) if (Array.isArray(v)) out[d] = v;
  return out;
}

/** Bangkok calendar date of `now - daysAgo` days - the key the snapshot folders use. */
export function bangkokDayKey(daysAgo: number, now: number): string {
  return new Date(now - daysAgo * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
}
