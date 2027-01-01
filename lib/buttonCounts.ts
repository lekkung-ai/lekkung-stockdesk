// เลขบนการ์ดของหน้า Overview = เลขบนปุ่มของสูตรนั้นตอนเปิดหน้าที่การ์ดลิงก์ไป (ตัวกรองเริ่มต้น) · server เท่านั้น
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import { loadQsInputs } from './quantScannerFiles';
import { formulaBook, isListable } from './scanPages';

const counted = (tickers: string[], adtv: Record<string, number>) => tickers.filter(t => inMinAdtv(adtv[t] ?? null, DEFAULT_MIN_ADTV_MB)).length;

export function breakoutButtonCount(): number {
  const inputs = loadQsInputs();
  return counted([...formulaBook(inputs, null).hits.get('breakout')!], inputs.adtv);
}

/** หุ้นที่อยู่บนปุ่ม SEPA ตอนเปิดหน้า · การ์ด Overview นับทั้งจำนวนและ "ใหม่" จากชุดนี้ */
export function sepaButtonTickers(): Set<string> {
  const inputs = loadQsInputs(), base = new Map(inputs.base.map(b => [b.ticker, b]));
  return new Set(inputs.sepa.map(r => r.Ticker).filter(t => isListable(base.get(t)) && inMinAdtv(inputs.adtv[t] ?? null, DEFAULT_MIN_ADTV_MB)));
}

/** ติดทั้ง SEPA และ Kell (ชุดเดียวกับปุ่มทั้งสอง) */
export function dualButtonCount(): number {
  const sepa = sepaButtonTickers();
  return new Set(loadQsInputs().kell.map(r => r.Ticker).filter(t => sepa.has(t))).size;
}

export function kellButtonCount(): number {
  const inputs = loadQsInputs(), base = new Map(inputs.base.map(b => [b.ticker, b]));
  return counted([...new Set(inputs.kell.map(r => r.Ticker))].filter(t => isListable(base.get(t))), inputs.adtv);
}
