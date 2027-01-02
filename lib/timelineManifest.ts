// รายชื่อหุ้นที่มีไฟล์ไทม์ไลน์ (public/generated/timeline/<T>.json) — server เท่านั้น
// แบบเดียวกับ lib/rsLineManifest.ts: หุ้นที่ไม่มีไฟล์ → ไม่ขึ้นส่วนนี้ ไม่ยิงขอไฟล์ · อยู่ใน outputFileTracingIncludes ของ /stock/*
import path from 'path';
import { asObject, readJsonFile } from './historySummary/shared';

let cache: Set<string> | null = null;

export function hasTimelineFile(ticker: string): boolean {
  if (!cache) {
    const list = asObject(readJsonFile(path.join(process.cwd(), 'data', 'generated', 'timeline_tickers.json')))?.tickers;
    cache = new Set(Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string') : []);
  }
  return cache.has(ticker.toUpperCase());
}
