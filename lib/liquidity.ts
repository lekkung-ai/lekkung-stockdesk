// ตัวกรองสภาพคล่องตาม ADTV(MB) (ลบ./วัน) — ใช้ร่วมกันที่ /scanner /sepa /kell /breakout · ผูกกับ ?adtv= ใน URL
// ตัวเลือก: ทั้งหมด (0) / ≥2 / ≥5 / ≥10 · ค่าเริ่มต้น = DEFAULT_MIN_ADTV_MB ตัวเดียวกันทุกหน้า (ห้ามสร้างค่าใหม่)
// ADTV ของแต่ละตัวแสดงเป็นตัวเลขใต้ชื่อ (AdtvCaption) · หุ้นที่ไม่มีค่า ADTV อยู่ในตัวเลือก "ทั้งหมด" เท่านั้น
/** ADTV ขั้นต่ำเริ่มต้น (ลบ./วัน) ของทุกหน้าที่ใช้ตัวเลือก ADTV — ค่าคงที่ที่เดียว ผู้ใช้ปรับในหน้าได้ */
export const DEFAULT_MIN_ADTV_MB = 5;
/** ค่าที่ ?adtv= รับ (0 = ทั้งหมด) · ตรงกับปุ่มในหน้า */
export const ADTV_URL_VALUES = [0, 2, 5, 10] as const;

export function adtvLabel(min: number): string {
  return min === 0 ? 'ทั้งหมด' : `≥${min} ลบ.`;
}

/** ผ่านตัวเลือก ADTV ขั้นต่ำหรือไม่ · min=0 → ทุกตัว (รวมที่ไม่มีค่า) · ไม่มีค่า ADTV → ไม่ผ่านทุกค่าที่ > 0 */
export function inMinAdtv(adtv: number | null | undefined, min: number): boolean {
  if (min <= 0) return true;
  return adtv != null && adtv >= min;
}

/** adtv=0|2|5|10 ที่ตรงกับปุ่มในหน้า · อย่างอื่น → ค่าเริ่มต้น */
export function parseAdtv(raw: string | null | undefined, fallback: number, options: readonly number[] = ADTV_URL_VALUES): number {
  if (raw == null || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return options.includes(n) ? n : fallback;
}

/** นับจำนวนแถวของแต่ละตัวเลือก ADTV (ใช้เป็นเลขบนปุ่ม) */
export function adtvCounts(adtvs: ReadonlyArray<number | null | undefined>): Record<number, number> {
  const c: Record<number, number> = {};
  for (const m of ADTV_URL_VALUES) c[m] = adtvs.filter(a => inMinAdtv(a, m)).length;
  return c;
}
