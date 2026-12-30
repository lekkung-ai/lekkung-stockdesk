// ข้อความและการจัดกลุ่มของรายชื่อ / กล่องแผนใน /scanner และ /scan-desk — ฟังก์ชันล้วน ไม่เปลี่ยนเกณฑ์หรือลำดับหุ้น
import type { QsTab } from './quantScanner';
import type { PageId, ScanStock } from './scanPages';
import { stageWarning } from './scanNotes';
import { MULTI, ANY, stateOf } from './scannerView';
import { hasEntry, isPlanKey, livePassed, PLAN_LABEL, PLAN_ORDER, planChip, rs7LimitOf, type PlanChip, type PlanKey } from './strategyPage';

export const STATE_LABEL: Record<QsTab, string> = { today: 'เข้าได้วันนี้', near: 'ใกล้จุดเข้า', watch: 'เฝ้าดู' };
export const STATE_GROUPS: QsTab[] = ['today', 'near', 'watch'];

export const px = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));

/** wait = อยู่ระยะใกล้จุดเข้าแล้ว แต่ Stage ที่ยืนยันยังไม่ใช่ขาขึ้น (เกณฑ์เดียวกับคำเตือน ⚠ ในรายละเอียดหุ้น) */
export type GroupKey = QsTab | 'wait';
export interface Group { key: GroupKey; rows: ScanStock[] }
/** กลุ่มของรายชื่อหน้า scanner · ลำดับหุ้นในกลุ่ม = ลำดับเดิม · state ไม่ใช่ all (ลิงก์ ?tab=) = กลุ่มเดียว */
export function groupsOf(list: ScanStock[], sel: string, state: QsTab | 'all'): Group[] {
  return STATE_GROUPS.filter(k => state === 'all' || state === k).flatMap((key): Group[] => {
    const rows = list.filter(r => stateOf(r, sel) === key);
    if (key !== 'near') return [{ key, rows }];
    const waiting = (r: ScanStock) => stageWarning('near', r.stage, r.pending) != null, wait = rows.filter(waiting);
    return [{ key, rows: rows.filter(r => !waiting(r)) }, ...(wait.length ? [{ key: 'wait' as const, rows: wait }] : [])];
  });
}
/** ลำดับที่เห็นจริง (ใช้กับ ก่อนหน้า / ตัวถัดไป และทุกมุมมอง) */
export const orderOf = (page: PageId, list: ScanStock[], sel: string, state: QsTab | 'all'): ScanStock[] =>
  (page === 'scanner' ? groupsOf(list, sel, state).flatMap(g => g.rows) : list);

/** เลือกกลยุทธ์ที่ยังไม่มีจุดเข้าของตัวเอง (SEPA / Kell / CAN SLIM) */
export const noOwnEntry = (sel: string): sel is PlanKey => isPlanKey(sel) && !hasEntry(sel);

const dist = (c: PlanChip) => (c.toEntryPct == null ? Infinity : Math.abs(c.toEntryPct));
/** ชิปของกลยุทธ์ที่มีจุดเข้า ใช้บอกสถานะเมื่อไม่มีจุดเข้าให้ทำตอนนี้ */
const statusChip = (chips: PlanChip[], sel: string): PlanChip | null =>
  chips.filter(c => (isPlanKey(sel) && hasEntry(sel) ? c.key === sel : hasEntry(c.key))).sort((a, b) => dist(a) - dist(b))[0] ?? null;

export function away(pct: number): string {
  const n = Math.abs(pct).toFixed(1);
  return pct > 0 ? `อีก ${n}% ถึงจุดเข้า` : pct < 0 ? `สูงกว่าจุดเข้า ${n}%` : 'ถึงจุดเข้าแล้ว';
}

export interface Second { text: string; passed: boolean; /** กลยุทธ์เจ้าของระยะ / "สดผ่าน" ที่แสดง · ข้อความสถานะ = null */ from: PlanKey | null }
/** บรรทัดรองของรายชื่อหน้า scanner · time = เวลาของราคาสด "14:02" */
export function secondOf(chips: PlanChip[], sel: string, scanClose: number | null, live: number | null, time: string): Second {
  const passed = livePassed(chips, sel, scanClose, live);
  if (passed) {
    const cut = passed.lastIndexOf(' '), label = passed.slice(0, cut);
    return { text: `${label} สดผ่าน ${passed.slice(cut + 1)} · ${time}`, passed: true, from: PLAN_ORDER.find(k => PLAN_LABEL[k] === label) ?? null };
  }
  const c = planChip(chips, sel);
  if (c?.toEntryPct != null) {
    const name = sel !== ANY && sel !== c.key ? `${PLAN_LABEL[c.key]} ` : '';
    return { text: `${name}${away(c.toEntryPct)}`, passed: false, from: c.key };
  }
  const g = c ?? statusChip(chips, sel);
  return { text: g ? `${PLAN_LABEL[g.key]} · ${g.short}` : 'ไม่มีจุดเข้า', passed: false, from: null };
}

/** หัวรายชื่อเมื่อเลือกกลยุทธ์ที่ไม่มีจุดเข้า · ท่อนหลังเฉพาะกลยุทธ์ที่มีระยะโชว์จริง */
export function noEntryHeader(sel: PlanKey, seconds: Second[]): string {
  const from = PLAN_ORDER.filter(k => seconds.some(s => s.from === k));
  return `${PLAN_LABEL[sel]} ไม่มีจุดเข้าของตัวเอง${from.length ? ` · ระยะที่เห็นเป็นของ ${from.map(k => PLAN_LABEL[k]).join(' / ')}` : ''}`;
}

export type PlanBox =
  | { kind: 'plan'; key: PlanKey; green: boolean; test: boolean; entry: number; stop: number | null; risk: number | null; distance: string | null; limit: number | null }
  | { kind: 'status'; key: PlanKey | null; text: string; next: string | null };

/** กล่องบนหัวรายละเอียด (หน้า scanner) · ราคาสดผ่านจุดเข้าของกลยุทธ์เดียวกันแล้ว = ไม่เขียนระยะ */
export function planBoxOf(chips: PlanChip[], sel: string, passed: string | null): PlanBox {
  const c = planChip(chips, sel);
  if (c?.entry != null) {
    return {
      kind: 'plan', key: c.key, green: c.color === 'green', test: c.color === 'green' && c.short.includes('ไม้ทดลอง'), entry: c.entry, stop: c.stop,
      risk: c.stop != null ? ((c.entry - c.stop) / c.entry) * 100 : null, limit: rs7LimitOf(c),
      distance: c.toEntryPct == null || passed?.startsWith(`${PLAN_LABEL[c.key]} `) ? null : away(c.toEntryPct),
    };
  }
  const g = c ?? statusChip(chips, sel);
  return g
    ? { kind: 'status', key: g.key, text: g.short, next: g.next && !g.short.includes(g.next) ? g.next : null }
    : { kind: 'status', key: null, text: 'ผ่านเกณฑ์ แต่กลยุทธ์ที่ผ่านยังไม่มีจุดเข้า', next: null };
}

export interface PickItem { key: string; label: string; ok: boolean }
/** ลำดับปุ่มในแถวเลือก · desk = "ติด 2 สูตรขึ้นไป" ต่อจาก "ทั้งหมด" · มือถือ scanner = VCP, RS-7 ก่อน ที่เหลือเข้าเมนู */
export function pickOrder(page: PageId, picks: PickItem[], phone: boolean): { items: PickItem[]; fixed: number | null } {
  const all: PickItem = { key: ANY, label: 'ทั้งหมด', ok: true };
  if (page === 'desk') return { items: [all, { key: MULTI, label: 'ติด 2 สูตรขึ้นไป', ok: true }, ...picks], fixed: null };
  if (!phone) return { items: [all, ...picks], fixed: null };
  const first = ['vcp', 'rs7'];
  return { items: [all, ...first.flatMap(k => picks.filter(p => p.key === k)), ...picks.filter(p => !first.includes(p.key))], fixed: 3 };
}

/** ปุ่มที่ใส่พอในแถว: ทั้งหมดพอ = ทุกปุ่ม · ไม่พอ = เหลือที่ให้ปุ่มเมนู (อย่างน้อย 2 ปุ่ม) */
export function fitCount(widths: number[], room: number, menu: (rest: number) => number, gap: number): number {
  const sum = (n: number) => widths.slice(0, n).reduce((a, w) => a + w, 0) + gap * Math.max(0, n - 1);
  if (sum(widths.length) <= room) return widths.length;
  let n = widths.length - 1;
  while (n > 2 && sum(n) + gap + menu(n) > room) n--;
  return n;
}

/** ความสูงกล่องรายชื่อบนจอใหญ่: พื้นที่จอ − ตำแหน่งบนของ grid ในเนื้อหา − 12 (ขั้นต่ำ 320)
 *  gridTop / scrollerTop = ค่าจาก getBoundingClientRect · บวก scrollTop กลับ → ได้ค่าเดิมไม่ว่าเลื่อนไปไหน (ไม่งั้นกล่องสูงขึ้นตามการเลื่อนไม่จบ) */
export function listHeight(clientHeight: number, gridTop: number, scrollerTop: number, scrollTop: number): number {
  return Math.max(320, clientHeight - (gridTop - scrollerTop + scrollTop) - 12);
}
