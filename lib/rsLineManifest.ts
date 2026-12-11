// รายชื่อหุ้นที่มีไฟล์ RS line (public/generated/rs-line/<T>.json) — server เท่านั้น
// scripts/build-history-summary.mjs เขียน data/generated/rs_line_tickers.json ตอน build พร้อมไฟล์ต่อหุ้น
// หน้า /stock อ่านที่นี่ แล้วบอก RsLineChart ว่ามีไฟล์ไหม → หุ้นที่ไม่มี (กองทุน / REIT / ใหม่) ไม่ยิงขอไฟล์ = ไม่มี 404 ใน console
// ไม่มีไฟล์รายชื่อ / อ่านไม่ได้ → null (ไม่รู้ → กราฟขอไฟล์เหมือนเดิม) · อยู่ใน outputFileTracingIncludes ของ /stock/*
import fs from 'fs';
import path from 'path';

const FILE = path.join(process.cwd(), 'data', 'generated', 'rs_line_tickers.json');

let cache: { mtimeMs: number; tickers: Set<string> } | null = null;

/** รายชื่อ → Set (ฟังก์ชันล้วน · ใช้ในเทสต์) · รูปผิด = null */
export function parseRsLineTickers(raw: unknown): Set<string> | null {
  const list = raw && typeof raw === 'object' ? (raw as { tickers?: unknown }).tickers : null;
  if (!Array.isArray(list)) return null;
  return new Set(list.filter((t): t is string => typeof t === 'string').map(t => t.toUpperCase()));
}

function load(): Set<string> | null {
  try {
    const { mtimeMs } = fs.statSync(FILE);
    if (cache && cache.mtimeMs === mtimeMs) return cache.tickers;
    const tickers = parseRsLineTickers(JSON.parse(fs.readFileSync(FILE, 'utf-8')) as unknown);
    if (!tickers) return null;
    cache = { mtimeMs, tickers };
    return tickers;
  } catch {
    return null;
  }
}

/** true / false = รู้แน่ว่ามี / ไม่มีไฟล์ RS line ของหุ้นนี้ · null = ไม่มีไฟล์รายชื่อ (ไม่รู้) */
export function hasRsLineFile(ticker: string): boolean | null {
  const tickers = load();
  return tickers ? tickers.has(ticker.toUpperCase()) : null;
}
