// กรอบ Breakout ที่ใช้ "แสดง" — ราคาจริงบนกราฟ (Box_*_Real จากสแกน) ไม่ใช่ราคาปรับปันผล
// Box_Low / Box_High(Break) / To_Break ของไฟล์คิดจากราคาปรับปันผล: ใช้คัดหุ้นเท่านั้น (เกณฑ์เดิมใน lib/breakoutRules)
// ไฟล์ไม่มีราคาจริง (รอบเก่า / ดึงไม่ได้) → ใช้ค่าปรับปันผลแทน + approx = true ให้หน้าเว็บขึ้น ≈ และบอกให้ดูกราฟ
import { toNum } from './sepaTier';

export interface ShownBox { low: number | null; high: number | null; /** อีก % ถึงขอบบน */ away: number | null; approx: boolean }
const pos = (v: unknown): number | null => { const n = toNum(v); return n != null && n > 0 ? n : null; };

export function shownBox(r: Record<string, unknown>): ShownBox {
  const high = pos(r.Box_High_Real), close = pos(r.Price);
  if (high != null && close != null) return { low: pos(r.Box_Low_Real), high, away: Math.round(((high - close) / high) * 1e4) / 100, approx: false };
  return { low: pos(r.Box_Low), high: pos(r['Box_High(Break)']), away: toNum(r.To_Break), approx: true };
}

export const APPROX_TIP = '≈ คิดจากราคาปรับปันผล อาจต่ำกว่าขอบบนบนกราฟ · ดูกราฟก่อนตั้งราคา';
