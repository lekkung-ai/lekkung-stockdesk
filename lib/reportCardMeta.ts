// "ช่วงที่วัด" + n ของตัวเลข Report Card — ใช้ร่วมกันทุกที่ที่แสดงตัวเลข (ฟังก์ชันล้วน ไม่มี fs)
// ค่าทั้งหมดมาจากไฟล์ Report Card จริง: report_card.json scans[k].scan_range / horizons[h].n,
// report_card_events.json sources.rs7 / rs7.buy.all.d10.n · ห้ามพิมพ์ตัวเลขตายตัวในหน้า
// ไม่เปลี่ยนวิธีคำนวณ Report Card — แค่บอกว่าวัดช่วงไหน กี่ตัวอย่าง

/** n ต่ำกว่านี้ = "ตัวอย่างน้อย" (ค่าเดียวกับ small_sample_n ใน report_card_events.json และ STAT_MIN_N) */
export const RC_SMALL_N = 30;

export const isSmallN = (n: number | null | undefined): boolean => n != null && n > 0 && n < RC_SMALL_N;

/** จำนวนวัน (วันที่ติดสแกน) ต่ำกว่านี้ = "ตัวอย่างน้อย" แม้ n เยอะ — หุ้นวันเดียวกันขึ้นลงพร้อมกัน (ตาราง Report Card แยกตามไฟ) */
export const RC_SMALL_DAYS = 10;

/** ตัวอย่างน้อย = n < RC_SMALL_N หรือ จำนวนวัน < RC_SMALL_DAYS · เกณฑ์ชุดเดียวของทุกตารางแยกตามไฟ */
export const isSmallCell = (n: number | null | undefined, nDays: number | null | undefined): boolean =>
  isSmallN(n) || (n != null && n > 0 && nDays != null && nDays < RC_SMALL_DAYS);

const SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-06-24" → "24 มิ.ย. 69" (ปี พ.ศ. 2 หลัก) · รูปแบบอื่น → null */
function shortBe(iso: string | null | undefined): { d: number; m: string; y: string } | null {
  const mt = iso ? ISO.exec(iso) : null;
  if (!mt) return null;
  const month = SHORT_MONTHS[parseInt(mt[2], 10) - 1];
  if (!month) return null;
  return { d: parseInt(mt[3], 10), m: month, y: String((parseInt(mt[1], 10) + 543) % 100).padStart(2, '0') };
}

/** ช่วงวันที่ → "24 มิ.ย.–8 ธ.ค. 69" (ปีเดียวกัน) · "1 ต.ค. 67 – 8 ธ.ค. 69" (ข้ามปี) · ข้อมูลไม่ครบ → null */
export function fmtRcRange(from: string | null | undefined, to: string | null | undefined): string | null {
  const a = shortBe(from), b = shortBe(to);
  if (!a || !b) return null;
  return a.y === b.y ? `${a.d} ${a.m}–${b.d} ${b.m} ${b.y}` : `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
}

/** ข้อความกำกับตัวเลข: "D+10 · 24 มิ.ย.–8 ธ.ค. 69 · n=1,077" (ไม่มีช่วง → ตัดส่วนนั้น) */
export function rcMetaText(opts: { horizon: string; from?: string | null; to?: string | null; n: number }): string {
  const range = fmtRcRange(opts.from, opts.to);
  return [opts.horizon, range, `n=${opts.n.toLocaleString('en-US')}`].filter(Boolean).join(' · ');
}

/** วิธีวัดของ RS-7 ต่างจากกลยุทธ์อื่น (เหตุการณ์ ไม่ใช่นับจากวันแรกที่ติดสแกน) */
export const RS7_MEASURE_NOTE = 'นับเฉพาะวัน ⭐ (วัดคนละแบบกับกลยุทธ์อื่น)';
/** วิธีวัดของตารางสถิติในหน้าหุ้น (setup_summary ของ calculate_report_card.py · เฉพาะไม้ที่ปิดแล้ว) */
export const SETUP_MEASURE_NOTE = 'วัดจากวันเข้า (ซื้อราคาปิดวันถัดจากติดสแกน) ถึงวันหลุดสแกน (ขายราคาปิดวันที่หลุดครบ 5 วันทำการ) · นับเฉพาะไม้ที่ปิดแล้ว';
export const SCAN_MEASURE_NOTE = 'นับจากวันแรกที่ติดสแกน (ติดต่อเนื่องนับครั้งเดียว)';

/** report_card_events.json sources.rs7 / sources.luk → วันแรก (backfill.from) – วันสุดท้าย (live.to หรือ backfill.to) · ไม่มี → null */
export function sourcesSpan(s: { backfill?: { from?: string | null; to?: string | null } | null; live?: { from?: string | null; to?: string | null } | null } | null | undefined): { from: string; to: string } | null {
  const from = s?.backfill?.from ?? s?.live?.from ?? null;
  const to = s?.live?.to ?? s?.backfill?.to ?? null;
  return from && to ? { from, to } : null;
}

/**
 * ช่วงที่วัดจริง = วันแรก–วันสุดท้ายของเหตุการณ์ (จุดซื้อ) ที่นับใน n นั้น — จาก events ในไฟล์ ไม่ใช่สูตรใหม่
 * has = เหตุการณ์นี้ถูกนับในตัวเลขที่แสดงไหม (เช่น มีผล D+20 แล้ว)
 * expectedN = n ที่ไฟล์สถิติบอก · ถ้าจำนวนที่นับจาก events ไม่เท่า (ไฟล์ไม่ตรงกัน) → null (หน้าแสดง "—" ดีกว่าแสดงช่วงผิด)
 */
export function measuredSpan<T extends { date: string }>(
  events: readonly T[] | null | undefined,
  has: (e: T) => boolean,
  expectedN: number | null | undefined,
): { from: string; to: string; n: number } | null {
  if (!events?.length || expectedN == null) return null;
  let from: string | null = null, to: string | null = null, n = 0;
  for (const e of events) {
    if (!has(e) || !ISO.test(e.date)) continue;
    n++;
    if (from == null || e.date < from) from = e.date;
    if (to == null || e.date > to) to = e.date;
  }
  return from && to && n === expectedN ? { from, to, n } : null;
}
