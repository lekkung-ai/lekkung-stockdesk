// เลขบนการ์ดของหน้า Overview = เลขบนปุ่มของสูตรนั้นตอนเปิดหน้าที่การ์ดลิงก์ไป (ตัวกรองเริ่มต้น) · server เท่านั้น
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import { loadQsInputs } from './quantScannerFiles';
import { formulaBook, isListable } from './scanPages';

const counted = (tickers: string[], adtv: Record<string, number>) => tickers.filter(t => inMinAdtv(adtv[t] ?? null, DEFAULT_MIN_ADTV_MB)).length;

export function breakoutButtonCount(): number {
  const inputs = loadQsInputs();
  return counted([...formulaBook(inputs, null).hits.get('breakout')!], inputs.adtv);
}

export function kellButtonCount(): number {
  const inputs = loadQsInputs(), base = new Map(inputs.base.map(b => [b.ticker, b]));
  return counted([...new Set(inputs.kell.map(r => r.Ticker))].filter(t => isListable(base.get(t))), inputs.adtv);
}
