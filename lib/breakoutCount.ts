// เลขบนการ์ด Breakout ของหน้า Overview = เลขบนปุ่ม Breakout ใน /scan-desk ตอนเปิดหน้า (ตัวกรองเริ่มต้น) · server เท่านั้น
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import { loadQsInputs } from './quantScannerFiles';
import { formulaBook } from './scanPages';

export function breakoutButtonCount(): number {
  const inputs = loadQsInputs();
  return [...formulaBook(inputs, null).hits.get('breakout')!].filter(t => inMinAdtv(inputs.adtv[t] ?? null, DEFAULT_MIN_ADTV_MB)).length;
}
