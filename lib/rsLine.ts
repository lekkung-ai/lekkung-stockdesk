// RS line ของหน้าหุ้น — อ่านไฟล์ต่อหุ้น public/generated/rs-line/<T>.json (scripts/build-history-summary.mjs แยกจาก
// data/scans/rs_line.json ของ data_engine build_rs_line.py) · สูตรอยู่ที่ pipeline (tools/core/rs_line.py) เว็บอ่านไปวาดอย่างเดียว
// RS = ราคาปิดหุ้น ÷ SET วันเดียวกัน · ma = ค่าเฉลี่ย RS 30 วัน · ไม่มี Blue Dot · ทบทวนตอน refactor: RS line

export interface RsLinePoint { time: string; rs: number; ma: number | null }
export interface RsLineData { asOf: string | null; maWindow: number | null; points: RsLinePoint[] }

/** เว็บแสดง RS line × 100 (ตามอินดิเคเตอร์ Pine) · ไฟล์ข้อมูล / pipeline เก็บอัตราส่วนดิบ ไม่แตะ */
export const RS_LINE_DISPLAY_SCALE = 100;
export const RS_LINE_FORMULA = 'ราคาปิด ÷ SET × 100';
/** ค่า RS (ดิบ) → ค่าแสดง: × 100 · ตัดเศษทศนิยมลอย (0.1727 × 100 = 17.27 ไม่ใช่ 17.270000000000003) */
export const rsLineShown = (v: number): number => Number((v * RS_LINE_DISPLAY_SCALE).toPrecision(8));
/** ทศนิยมที่ใช้แสดงค่า RS (× 100 แล้ว) — ปรับตามขนาดให้เห็นอย่างน้อย 3 หลักที่มีความหมาย:
 *  ≥ 10 → 2 ตำแหน่ง (17.27) · 1–10 → 3 ตำแหน่ง (1.234) · < 1 → 3 หลักนัยสำคัญ (0.0832) · สูงสุด 8 ตำแหน่ง */
export function rsLineDecimals(v: number): number {
  const a = Math.abs(v);
  if (!Number.isFinite(a) || a === 0) return 2;
  if (a >= 10) return 2;
  if (a >= 1) return 3;
  return Math.min(8, 2 - Math.floor(Math.log10(a)));
}
/** ตัวเลขบนแกน / ป้ายราคา / crosshair — ฟังก์ชันจัดรูปแบบที่เดียว */
export const fmtRsLine = (v: number): string => (Number.isFinite(v) ? v.toFixed(rsLineDecimals(v)) : '—');
/** ก้าวเล็กสุดของแกน = ตำแหน่งทศนิยมของค่าที่เล็กที่สุดในกราฟ (กันแกนหยาบเมื่อ RS ต่ำกว่า 1) */
export const rsLineMinMove = (values: number[]): number => {
  const small = values.filter(v => Number.isFinite(v) && v !== 0).map(Math.abs);
  return 10 ** -(small.length ? rsLineDecimals(Math.min(...small)) : 2);
};

export const RS_LINE_URL = (ticker: string) => `/generated/rs-line/${encodeURIComponent(ticker.toUpperCase())}.json`;
export const RS_LINE_EMPTY = 'ยังไม่มีข้อมูล RS line';

const fin = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** ไฟล์ต่อหุ้น → จุดของกราฟ · รูปแบบผิด / ไม่มีจุด = null (หน้าแสดง RS_LINE_EMPTY) */
export function parseRsLine(raw: unknown): RsLineData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.points)) return null;
  const points: RsLinePoint[] = [];
  for (const p of o.points) {
    if (!Array.isArray(p) || typeof p[0] !== 'string' || !DATE.test(p[0])) continue;
    const rs = fin(p[1]);
    if (rs == null || rs <= 0) continue;
    points.push({ time: p[0], rs, ma: fin(p[2]) });
  }
  if (!points.length) return null;
  points.sort((a, b) => a.time.localeCompare(b.time));
  return { asOf: typeof o.as_of === 'string' ? o.as_of : null, maWindow: fin(o.ma_window), points };
}
