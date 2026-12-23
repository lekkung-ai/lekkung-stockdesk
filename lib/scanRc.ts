// ผลย้อนหลังบนการ์ดกลยุทธ์ / กล่อง "ติดเพราะอะไร": ตามไฟตลาดปัจจุบัน (D+10) + ผลรวมทุกสภาวะ
import { fmt } from './scanDesk';
import type { QsReportCard } from './quantScannerInputs';
import { isSmallCell } from './reportCardMeta';
import { LIGHT_KEYS, signedPctText, type LightKey, type LightTable } from './reportCardLight';

export const RC_NONE = 'ยังไม่มีผลย้อนหลัง';
export const RC_NO_LIGHT = 'ยังไม่มีผลแยกตามไฟ';
export const BADGE_SMALL = 'ตัวอย่างน้อย';
export const BADGE_FLAG = 'ข้อมูลไฟช่วงนั้นคลาดได้';

export interface RcView { main: string; sub: string | null; badges: string[] }

export function rcView(rc: QsReportCard | null, table: LightTable | null, light: LightKey | null): RcView {
  if (!rc) return { main: RC_NONE, sub: null, badges: [] };
  const total = `ชนะ ${fmt(rc.winPct, 0)}% · ${signedPctText(rc.avgPct)}`;
  if (light == null || !LIGHT_KEYS.includes(light)) return { main: `10 วัน ${total}`, sub: null, badges: [] };
  const cell = table?.[light]?.d10, sub = `ทุกสภาวะ: ${total}`;
  if (!cell || cell.n <= 0) return { main: RC_NO_LIGHT, sub, badges: [] };
  return {
    main: `ตลาดแบบนี้ (ไฟ ${light}/3): ชนะ ${fmt(cell.winPct, 0)}% · ${signedPctText(cell.avg)} · ${cell.n.toLocaleString('en-US')} ครั้ง`,
    sub,
    badges: [...(isSmallCell(cell.n, cell.nDays) ? [BADGE_SMALL] : []), ...(cell.nFlagged * 2 > cell.n ? [BADGE_FLAG] : [])],
  };
}
