// กติกา Breakout ที่ใช้ร่วมกัน (/scan-desk, /stock) — ที่เดียว ห้ามพิมพ์ตัวเลขซ้ำในหน้าอื่น

/** ขึ้นปุ่มเมื่อ % To Break ไม่เกินค่านี้ */
export const BREAKOUT_TO_BREAK_MAX_DEFAULT = 10;
/** ขึ้นปุ่มเมื่อกรอบกว้างไม่เกิน % */
export const BREAKOUT_BOX_WIDTH_MAX_DEFAULT = 20;

/** ป้าย BROKE: ราคาปิดถึง/เหนือขอบบนกรอบแล้ว (To_Break ≤ 0) */
export function isBreakoutBroke(toBreakPct: number | null | undefined): boolean {
  return typeof toBreakPct === 'number' && Number.isFinite(toBreakPct) && toBreakPct <= 0;
}

/** ผ่านเกณฑ์ขึ้นปุ่ม Breakout */
export function inBreakoutDefaultView(toBreakPct: number | null | undefined, boxWidthPct: number | null | undefined): boolean {
  return typeof toBreakPct === 'number' && Number.isFinite(toBreakPct) && toBreakPct <= BREAKOUT_TO_BREAK_MAX_DEFAULT
    && typeof boxWidthPct === 'number' && Number.isFinite(boxWidthPct) && boxWidthPct <= BREAKOUT_BOX_WIDTH_MAX_DEFAULT;
}
