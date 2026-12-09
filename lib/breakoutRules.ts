// กติกาของหน้า /breakout ที่หน้าอื่นใช้ซ้ำ (/scanner) — ที่เดียว ห้ามพิมพ์ตัวเลขซ้ำในหน้าอื่น

/** ค่าเริ่มต้นของ slider "% To Break" บนหน้า /breakout */
export const BREAKOUT_TO_BREAK_MAX_DEFAULT = 10;
/** ค่าเริ่มต้นของ slider "Box Width" บนหน้า /breakout (กรอบกว้างไม่เกิน %) */
export const BREAKOUT_BOX_WIDTH_MAX_DEFAULT = 20;

/** ป้าย BROKE: ราคาปิดถึง/เหนือขอบบนกรอบแล้ว (To_Break ≤ 0) */
export function isBreakoutBroke(toBreakPct: number | null | undefined): boolean {
  return typeof toBreakPct === 'number' && Number.isFinite(toBreakPct) && toBreakPct <= 0;
}

/** ผ่านตัวกรองเริ่มต้นของหน้า /breakout */
export function inBreakoutDefaultView(toBreakPct: number | null | undefined, boxWidthPct: number | null | undefined): boolean {
  return typeof toBreakPct === 'number' && Number.isFinite(toBreakPct) && toBreakPct <= BREAKOUT_TO_BREAK_MAX_DEFAULT
    && typeof boxWidthPct === 'number' && Number.isFinite(boxWidthPct) && boxWidthPct <= BREAKOUT_BOX_WIDTH_MAX_DEFAULT;
}
