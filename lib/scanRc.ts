// ผลย้อนหลังบนการ์ดกลยุทธ์ / กล่อง "ติดเพราะอะไร": ตามไฟตลาดปัจจุบัน (D+10) + ผลรวมทุกสภาวะ
import { fmt } from './scanDesk';
import { fmtShortDate } from './reportCard';
import type { QsReportCard, RcExtra } from './quantScannerInputs';
import { isSmallCell } from './reportCardMeta';
import { LIGHT_KEYS, signedPctText, type LightKey, type LightTable } from './reportCardLight';

export const RC_NONE = 'ยังไม่มีผลย้อนหลัง';
export const RC_NO_LIGHT = 'ยังไม่มีผลแยกตามไฟ';
export const BADGE_SMALL = 'ตัวอย่างน้อย';
export const BADGE_FLAG = 'ข้อมูลไฟช่วงนั้นคลาดได้';

export interface RcView { main: string; sub: string | null; badges: string[] }

export function rcView(rc: QsReportCard | null, table: LightTable | null, light: LightKey | null, extra?: RcExtra | null): RcView {
  // สแกนเล่นสั้น: ผลวันถัดไปคือผลหลัก (ถือ 5–20 วันอยู่ในหน้า Report Card)
  const nd = extra?.nextDay;
  if (nd) return { main: `เปิด→ปิดวันถัดไป: ชนะ ${fmt(nd.winPct, 0)}% · ${signedPctText(nd.avgPct)} · ${nd.n.toLocaleString('en-US')} ครั้ง`, sub: null, badges: isSmallCell(nd.n, nd.nDays) ? [BADGE_SMALL] : [] };
  if (!rc) return { main: extra?.since ? `เก็บผลตั้งแต่ ${fmtShortDate(extra.since.from)} (${extra.since.days} วัน)` : RC_NONE, sub: null, badges: [] };
  const total = `ชนะ ${fmt(rc.winPct, 0)}% · ${signedPctText(rc.avgPct)}`;
  if (light == null || !LIGHT_KEYS.includes(light)) return { main: `10 วัน ${total}`, sub: null, badges: [] };
  const cell = table?.[light]?.d10, sub = `รวม: ${total}`;
  if (!cell || cell.n <= 0) return { main: RC_NO_LIGHT, sub, badges: [] };
  return {
    main: `ไฟวันนี้ ${light}/3: ชนะ ${fmt(cell.winPct, 0)}% · ${signedPctText(cell.avg)} · ${cell.n.toLocaleString('en-US')} ครั้ง`,
    sub,
    badges: [...(isSmallCell(cell.n, cell.nDays) ? [BADGE_SMALL] : []), ...(cell.nFlagged * 2 > cell.n ? [BADGE_FLAG] : [])],
  };
}
