// รายชื่อหุ้นในดัชนีจาก TradingView — ใช้เมื่อ Settrade ไม่ให้ดึงเท่านั้น (30 ธ.ค. 2026: SET100 ตรงกับ Settrade ครบ 100 ตัว)
import { TRADINGVIEW_HEADERS } from './tradingview';

const COLUMNS = ['name', 'close', 'change_abs', 'change', 'market_cap_basic', 'price_earnings_ttm', 'price_book_ratio', 'dividends_yield_current'];
const SIZE: Record<string, number> = { SET50: 50, SET100: 100 };
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** จำนวนตัวไม่ครบดัชนี = null (ไม่แสดงรายชื่อที่ขาด) */
export function parseTvConstituents(index: string, json: unknown) {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data) || data.length !== SIZE[index]) return null;
  return data.map((row: { d: unknown[] }) => {
    const [name, last, change, pct, mcap, pe, pb, dy] = row.d;
    return {
      symbol: String(name), last: num(last), change: num(change), percentChange: num(pct),
      marketCap: num(mcap), pe: num(pe), pb: num(pb), divYield: num(dy), sectorCode: '', nameTH: '',
    };
  });
}

export async function fetchTvConstituents(index: string) {
  try {
    const res = await fetch('https://scanner.tradingview.com/thailand/scan', {
      method: 'POST',
      headers: TRADINGVIEW_HEADERS,
      body: JSON.stringify({ symbols: { symbolset: [`SYML:SET;${index}`] }, columns: COLUMNS, range: [0, 150] }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? parseTvConstituents(index, await res.json()) : null;
  } catch {
    return null;
  }
}
